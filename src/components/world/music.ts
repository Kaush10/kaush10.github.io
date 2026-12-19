import { useEffect, useState } from "react";

const endpoint = process.env.NEXT_PUBLIC_SPOTIFY_API_URL;
const POLL_INTERVAL_MS = 30_000;
const RETRY_DELAY_MS = 5_000;
const MAX_RETRY_AFTER_MS = 300_000;
const MAX_STALE_FAILURES = 2;

export const sleeve = "/world/dusk.svg";
const preview = {
  status: "Preview",
  title: "Afterglow",
  artist: "Courtyard sessions",
  album: "",
  art: sleeve,
  url: "",
};

type MusicTrack = typeof preview;

class PollError extends Error {
  retryAfterMs: number | null;
  constructor(message: string, retryAfterMs: number | null = null) {
    super(message);
    this.retryAfterMs = retryAfterMs;
  }
}

function parseRetryAfterMs(header: string | null) {
  if (!header) return null;
  const trimmed = header.trim();
  if (!trimmed) return null;
  const seconds = Number(trimmed);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.min(MAX_RETRY_AFTER_MS, Math.max(1_000, Math.ceil(seconds * 1_000)));
  }
  const timestamp = Date.parse(trimmed);
  if (!Number.isNaN(timestamp)) {
    return Math.min(MAX_RETRY_AFTER_MS, Math.max(1_000, timestamp - Date.now()));
  }
  return null;
}

async function readTrack(url: string, signal: AbortSignal): Promise<MusicTrack | null> {
  const response = await fetch(url, { signal });
  if (!response.ok) {
    const retryAfterMs = response.status === 429 ? parseRetryAfterMs(response.headers.get("Retry-After")) : null;
    throw new PollError("Playback unavailable", retryAfterMs);
  }
  const track = await response.json();
  if (track?.source === "idle" && track.isPlaying === false) {
    return null;
  }
  if (
    typeof track?.isPlaying !== "boolean" ||
    ![track.title, track.artist, track.album].every((s) => typeof s === "string" && s) ||
    typeof track.trackUrl !== "string" ||
    !track.trackUrl.startsWith("https://open.spotify.com/")
  ) {
    throw new PollError("Invalid track");
  }
  return {
    status: track.isPlaying ? "Live" : "Last played",
    title: String(track.title),
    artist: String(track.artist),
    album: String(track.album),
    url: String(track.trackUrl),
    art:
      typeof track.albumArtUrl === "string" && track.albumArtUrl.startsWith("https://i.scdn.co/")
        ? String(track.albumArtUrl)
        : sleeve,
  };
}

export function useMusic() {
  const [music, setMusic] = useState(preview);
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
      const signal = AbortSignal.any([request.signal, AbortSignal.timeout(12_000)]);
      let nextDelay = POLL_INTERVAL_MS;
      try {
        const track = await readTrack(url, signal);
        if (disposed || request.signal.aborted) return;
        failures = 0;
        retryAfterUntil = 0;
        if (track) {
          lastLive = track;
          setMusic(track);
        } else {
          lastLive = null;
          setMusic(preview);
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
          setMusic({ ...lastLive, status: "Offline · Last synced" });
        } else {
          lastLive = null;
          setMusic({ ...preview, status: "Offline · Preview" });
        }
      } finally {
        if (inFlight === request) inFlight = null;
      }
      schedule(nextDelay);
    }

    function onVisibilityChange() {
      if (document.hidden) {
        clearTimer();
        inFlight?.abort();
        inFlight = null;
        return;
      }
      const remaining = retryAfterUntil - Date.now();
      if (remaining > 0) schedule(remaining);
      else void poll();
    }

    document.addEventListener("visibilitychange", onVisibilityChange);
    if (!document.hidden) void poll();

    return () => {
      disposed = true;
      clearTimer();
      inFlight?.abort();
      inFlight = null;
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);
  return music;
}
