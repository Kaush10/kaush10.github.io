import { useEffect, useReducer } from "react";
import { artifacts } from "./plaques";

const endpoint = process.env.NEXT_PUBLIC_SPOTIFY_API_URL;
/** Whether this build has a feed. Without one, nothing may claim to follow Spotify. */
export const hasFeed = Boolean(endpoint);
const POLL_INTERVAL_MS = 30_000;
const REQUEST_TIMEOUT_MS = 12_000;
const RETRY_DELAY_MS = 5_000;
const MAX_RETRY_AFTER_MS = 300_000;
const MAX_STALE_FAILURES = 2;

export const sleeve = "/world/dusk.svg";

export type MusicTrack = {
  /** `recent` also covers a track the feed can no longer confirm. */
  state: "playing" | "recent" | "idle";
  title: string;
  artist: string;
  album: string;
  art: string;
  url: string;
};

const idle: MusicTrack = {
  state: "idle",
  title: artifacts.music.states.fallbackTitle,
  artist: hasFeed ? artifacts.music.states.fallbackArtist : "",
  album: "",
  art: sleeve,
  url: "",
};

export type Deck = { track: MusicTrack; spinning: boolean };
export const restingDeck: Deck = { track: idle, spinning: false };

export function nextDeck(_: Deck, track: MusicTrack): Deck {
  return { track, spinning: track.state === "playing" };
}

export class PollError extends Error {
  retryAfterMs: number | null;
  constructor(message: string, retryAfterMs: number | null = null) {
    super(message);
    this.retryAfterMs = retryAfterMs;
  }
}

export function parseRetryAfterMs(header: string | null, now = Date.now()) {
  if (!header) return null;
  const trimmed = header.trim();
  if (!trimmed) return null;
  const seconds = Number(trimmed);
  if (Number.isFinite(seconds)) {
    if (seconds < 0) return null;
    return Math.min(MAX_RETRY_AFTER_MS, Math.max(1_000, Math.ceil(seconds * 1_000)));
  }
  const timestamp = Date.parse(trimmed);
  if (!Number.isNaN(timestamp)) {
    return Math.min(MAX_RETRY_AFTER_MS, Math.max(1_000, timestamp - now));
  }
  return null;
}

function hasAllowedOrigin(value: unknown, origin: string): value is string {
  if (typeof value !== "string" || !value.startsWith(`${origin}/`)) return false;
  try {
    return new URL(value).origin === origin;
  } catch {
    return false;
  }
}

export function parseTrackPayload(track: unknown): MusicTrack | null {
  if (!track || typeof track !== "object") {
    throw new PollError("Invalid track");
  }
  const data = track as Record<string, unknown>;
  if (data.source === "idle" && data.isPlaying === false) {
    return null;
  }
  if (
    typeof data.isPlaying !== "boolean" ||
    typeof data.title !== "string" ||
    !data.title.trim() ||
    typeof data.artist !== "string" ||
    !data.artist.trim() ||
    typeof data.album !== "string" ||
    !hasAllowedOrigin(data.trackUrl, "https://open.spotify.com") ||
    !/^\/track\/[a-zA-Z0-9]+\/?$/.test(new URL(data.trackUrl).pathname)
  ) {
    throw new PollError("Invalid track");
  }
  return {
    state: data.isPlaying ? "playing" : "recent",
    title: data.title,
    artist: data.artist,
    album: data.album,
    url: data.trackUrl,
    art: hasAllowedOrigin(data.albumArtUrl, "https://i.scdn.co") ? data.albumArtUrl : sleeve,
  };
}

export function createTimeoutSignal(parent: AbortSignal | null | undefined, ms: number) {
  const controller = new AbortController();
  if (parent?.aborted) {
    controller.abort(parent.reason);
    return { signal: controller.signal, cleanup() {} };
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  let cleaned = false;

  function cleanup() {
    if (cleaned) return;
    cleaned = true;
    if (timer !== undefined) {
      clearTimeout(timer);
      timer = undefined;
    }
    parent?.removeEventListener("abort", onParentAbort);
  }

  function onParentAbort() {
    cleanup();
    controller.abort(parent?.reason);
  }

  parent?.addEventListener("abort", onParentAbort, { once: true });
  timer = setTimeout(() => {
    timer = undefined;
    cleanup();
    const reason =
      typeof DOMException === "function"
        ? new DOMException("The operation timed out.", "TimeoutError")
        : new Error("The operation timed out.");
    controller.abort(reason);
  }, Math.max(0, ms));

  return { signal: controller.signal, cleanup };
}

async function readTrack(url: string, signal: AbortSignal): Promise<MusicTrack | null> {
  const response = await fetch(url, { signal });
  if (!response.ok) {
    void response.body?.cancel().catch(() => {});
    const retryAfterMs = response.status === 429 ? parseRetryAfterMs(response.headers.get("Retry-After")) : null;
    throw new PollError("Playback unavailable", retryAfterMs);
  }
  const track = await response.json();
  return parseTrackPayload(track);
}

export function useMusic() {
  const [deck, dispatch] = useReducer(nextDeck, restingDeck);
  useEffect(() => {
    if (!endpoint) return;
    const url = endpoint;
    let disposed = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let inFlight: AbortController | null = null;
    let lastLive: MusicTrack | null = null;
    let failures = 0;
    let retryAfterUntil = 0;

    function clearTimer() {
      if (timer !== undefined) {
        clearTimeout(timer);
        timer = undefined;
      }
    }

    function schedule(delayMs: number) {
      clearTimer();
      if (disposed || document.hidden) return;
      timer = setTimeout(() => {
        timer = undefined;
        void poll();
      }, delayMs);
    }

    async function poll() {
      if (disposed || document.hidden || inFlight) return;
      clearTimer();
      const request = new AbortController();
      inFlight = request;
      let nextDelay = POLL_INTERVAL_MS;
      let cleanupTimeout: (() => void) | undefined;
      try {
        const { signal, cleanup } = createTimeoutSignal(request.signal, REQUEST_TIMEOUT_MS);
        cleanupTimeout = cleanup;
        const track = await readTrack(url, signal);
        if (disposed || request.signal.aborted) return;
        failures = 0;
        retryAfterUntil = 0;
        if (track) {
          lastLive = track;
          dispatch(track);
        } else {
          lastLive = null;
          dispatch(idle);
        }
      } catch (error) {
        if (disposed || request.signal.aborted) return;
        failures += 1;
        const retryAfterMs = error instanceof PollError ? error.retryAfterMs : null;
        if (retryAfterMs !== null) {
          retryAfterUntil = Date.now() + retryAfterMs;
          nextDelay = retryAfterMs;
        } else if (failures === 1) {
          nextDelay = RETRY_DELAY_MS;
        }
        if (lastLive && failures <= MAX_STALE_FAILURES) {
          dispatch({ ...lastLive, state: "recent" });
        } else {
          lastLive = null;
          dispatch(idle);
        }
      } finally {
        cleanupTimeout?.();
        if (inFlight === request) inFlight = null;
      }
      schedule(nextDelay);
    }

    function pause() {
      clearTimer();
      inFlight?.abort();
      inFlight = null;
    }

    function onVisibilityChange() {
      if (document.hidden) return pause();
      const remaining = retryAfterUntil - Date.now();
      if (remaining > 0) schedule(remaining);
      else void poll();
    }

    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("pagehide", pause);
    const restored = (event: PageTransitionEvent) => { if (event.persisted) onVisibilityChange(); };
    window.addEventListener("pageshow", restored);
    if (!document.hidden) void poll();

    return () => {
      disposed = true;
      pause();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("pagehide", pause);
      window.removeEventListener("pageshow", restored);
    };
  }, []);
  return deck;
}
