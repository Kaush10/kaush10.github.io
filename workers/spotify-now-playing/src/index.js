const origins = new Set(["https://kaushrajesh.com", "http://localhost:3000"]);
const TOKEN_REFRESH_BUFFER_MS = 60_000;
const DEFAULT_TOKEN_TTL_SECONDS = 3600;
const EDGE_CACHE_SECONDS = 15;
const PLAYER_BASE = "https://api.spotify.com/v1/me/player/";

let cachedToken = null;
let pendingToken = null;

class SpotifyError extends Error {
  constructor(message, { status = 502, retryAfter = null } = {}) {
    super(message);
    this.status = status;
    this.retryAfter = retryAfter;
  }
}

export function resetTokenCache() {
  cachedToken = null;
  pendingToken = null;
}

function credentialKey(env) {
  const { SPOTIFY_CLIENT_ID: id, SPOTIFY_CLIENT_SECRET: secret, SPOTIFY_REFRESH_TOKEN: refresh } = env ?? {};
  if (!id || !secret || !refresh) throw new SpotifyError("Missing configuration");
  return { id, secret, refresh, key: `${id}\0${secret}\0${refresh}` };
}

function hasValidToken(entry, key, now = Date.now()) {
  return Boolean(entry && entry.key === key && now < entry.expiresAt - TOKEN_REFRESH_BUFFER_MS);
}

async function spotify(url, init) {
  const response = await fetch(url, { ...init, signal: AbortSignal.timeout(6000) });
  if (response.status === 429) {
    throw new SpotifyError("Rate limited", {
      status: 429,
      retryAfter: response.headers.get("Retry-After")?.trim() || null,
    });
  }
  if (!response.ok) {
    throw new SpotifyError("Spotify unavailable", { status: response.status });
  }
  return response.status === 204 ? null : response.json();
}

async function getAccessToken(env, { forceRefresh = false } = {}) {
  const { id, secret, refresh, key } = credentialKey(env);
  if (!forceRefresh && hasValidToken(cachedToken, key)) {
    return cachedToken.token;
  }
  if (!forceRefresh && pendingToken?.key === key) {
    return pendingToken.promise;
  }
  if (forceRefresh && cachedToken?.key === key) {
    cachedToken = null;
  }
  const promise = (async () => {
    const auth = await spotify("https://accounts.spotify.com/api/token", {
      method: "POST",
      headers: { Authorization: "Basic " + btoa(id + ":" + secret) },
      body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: refresh }),
    });
    if (!auth?.access_token) throw new SpotifyError("No access token");
    const ttlSeconds =
      typeof auth.expires_in === "number" && Number.isFinite(auth.expires_in) && auth.expires_in > 0
        ? auth.expires_in
        : DEFAULT_TOKEN_TTL_SECONDS;
    const expiresAt = Date.now() + ttlSeconds * 1000;
    const entry = { key, token: auth.access_token, expiresAt };
    if (hasValidToken(entry, key)) {
      cachedToken = entry;
    } else if (cachedToken?.key === key) {
      cachedToken = null;
    }
    return auth.access_token;
  })();
  const tracked = { key, promise };
  pendingToken = tracked;
  try {
    return await promise;
  } finally {
    if (pendingToken === tracked) pendingToken = null;
  }
}

function formatTrack(item, progressMs, source) {
  if (!item || item.is_local) return null;
  if (item.type && item.type !== "track") return null;
  const artist = Array.isArray(item.artists) ? item.artists.map((a) => a?.name).filter(Boolean).join(", ") : "";
  if (!item.name || !artist || !item.album?.name || !item.external_urls?.spotify) {
    return null;
  }
  return {
    isPlaying: source === "current",
    title: item.name,
    artist,
    album: item.album.name,
    albumArtUrl: item.album.images?.[0]?.url ?? null,
    trackUrl: item.external_urls.spotify,
    progressMs: progressMs ?? 0,
    durationMs: item.duration_ms ?? 0,
    source,
  };
}

function idleResponse() {
  return {
    isPlaying: false,
    title: null,
    artist: null,
    album: null,
    albumArtUrl: null,
    trackUrl: null,
    progressMs: 0,
    durationMs: 0,
    source: "idle",
  };
}

async function playback(env) {
  const { key } = credentialKey(env);
  let token = await getAccessToken(env);
  let refreshed = false;

  async function playerGet(path) {
    try {
      return await spotify(PLAYER_BASE + path, { headers: { Authorization: "Bearer " + token } });
    } catch (error) {
      if (error instanceof SpotifyError && error.status === 401) {
        if (cachedToken?.key === key) cachedToken = null;
        if (!refreshed) {
          refreshed = true;
          token = await getAccessToken(env, { forceRefresh: true });
          try {
            return await spotify(PLAYER_BASE + path, { headers: { Authorization: "Bearer " + token } });
          } catch (retryError) {
            if (retryError instanceof SpotifyError && retryError.status === 401 && cachedToken?.key === key) {
              cachedToken = null;
            }
            throw retryError;
          }
        }
      }
      throw error;
    }
  }

  const current = await playerGet("currently-playing");
  if (current?.is_playing && current.item?.type === "track") {
    const liveTrack = formatTrack(current.item, current.progress_ms, "current");
    if (liveTrack) return liveTrack;
  }
  const recent = await playerGet("recently-played?limit=1");
  return formatTrack(recent?.items?.[0]?.track, 0, "recent") ?? idleResponse();
}

function getEdgeCache() {
  return typeof caches !== "undefined" && caches?.default ? caches.default : null;
}

function edgeCacheKey(request, origin) {
  const url = new URL(request.url);
  url.search = "";
  url.searchParams.set("__origin", origin ?? "none");
  return new Request(url.toString(), { method: "GET" });
}

const worker = {
  async fetch(request, env, ctx) {
    const origin = request.headers.get("Origin");
    const headers = new Headers({ Vary: "Origin" });
    if (origin && !origins.has(origin)) return new Response(null, { status: 403, headers });
    if (origin) headers.set("Access-Control-Allow-Origin", origin);
    if (new URL(request.url).pathname !== "/") return new Response(null, { status: 404, headers });
    if (request.method === "OPTIONS") {
      headers.set("Access-Control-Allow-Methods", "GET");
      return new Response(null, { status: 204, headers });
    }
    if (request.method !== "GET") return new Response(null, { status: 405, headers });

    const cache = getEdgeCache();
    const cacheKey = cache ? edgeCacheKey(request, origin) : null;
    if (cache && cacheKey) {
      try {
        const cached = await cache.match(cacheKey);
        if (cached) {
          const cachedHeaders = new Headers(cached.headers);
          cachedHeaders.set("Vary", "Origin");
          if (origin) cachedHeaders.set("Access-Control-Allow-Origin", origin);
          else cachedHeaders.delete("Access-Control-Allow-Origin");
          return new Response(cached.body, {
            status: cached.status,
            statusText: cached.statusText,
            headers: cachedHeaders,
          });
        }
      } catch {
        // Fall through to live Spotify lookup if edge cache read fails.
      }
    }

    try {
      const data = await playback(env);
      const body = JSON.stringify(data);
      headers.set("Content-Type", "application/json");
      headers.set("Cache-Control", `public, max-age=${EDGE_CACHE_SECONDS}`);
      const response = new Response(body, { status: 200, headers });
      if (cache && cacheKey) {
        const cacheHeaders = new Headers(headers);
        cacheHeaders.delete("Vary");
        const put = Promise.resolve()
          .then(() => cache.put(cacheKey, new Response(body, { status: 200, headers: cacheHeaders })))
          .catch(() => {});
        if (typeof ctx?.waitUntil === "function") ctx.waitUntil(put);
        else await put;
      }
      return response;
    } catch (error) {
      if (error instanceof SpotifyError && error.status === 429) {
        if (error.retryAfter) {
          headers.set("Retry-After", error.retryAfter);
          if (origin) headers.set("Access-Control-Expose-Headers", "Retry-After");
        }
        headers.set("Cache-Control", "no-store");
        return Response.json({ error: "Rate limited" }, { status: 429, headers });
      }
      return Response.json({ error: "Playback unavailable" }, { status: 502, headers });
    }
  },
};

export default worker;
