const origins = new Set([
  "https://kaushrajesh.com",
  "https://admin.kaushrajesh.com",
  "http://localhost:3000",
]);
const TOKEN_REFRESH_BUFFER_MS = 60_000;
const DEFAULT_TOKEN_TTL_SECONDS = 3600;
const EDGE_CACHE_SECONDS = 15;
const API = "https://api.spotify.com/v1/";

let cachedToken = null;
let pendingToken = null;
let cachedOwner = null;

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
  cachedOwner = null;
}

function credentialKey(env) {
  const { SPOTIFY_CLIENT_ID: id, SPOTIFY_CLIENT_SECRET: secret, SPOTIFY_REFRESH_TOKEN: refresh } = env ?? {};
  if (!id || !secret || !refresh) throw new SpotifyError("Missing configuration");
  return { id, secret, refresh, key: `${id}\0${secret}\0${refresh}` };
}

function hasValidToken(entry, key, now = Date.now()) {
  return Boolean(entry && entry.key === key && now < entry.expiresAt - TOKEN_REFRESH_BUFFER_MS);
}

function encodeBasicAuth(id, secret) {
  const bytes = new TextEncoder().encode(`${id}:${secret}`);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return `Basic ${btoa(binary)}`;
}

async function cancelBody(response) {
  try {
    await response?.body?.cancel?.();
  } catch {
    // Ignore stream cancellation errors on already-closed or locked bodies.
  }
}

async function spotify(url, init) {
  const response = await fetch(url, { ...init, redirect: "error", signal: AbortSignal.timeout(6000) });
  if (response.status === 429) {
    const retryAfter = response.headers.get("Retry-After")?.trim() || null;
    await cancelBody(response);
    throw new SpotifyError("Rate limited", {
      status: 429,
      retryAfter: /^\d+$/.test(retryAfter) || (retryAfter?.endsWith(" GMT") && new Date(retryAfter).toUTCString() === retryAfter) ? retryAfter : null,
    });
  }
  if (!response.ok) {
    await cancelBody(response);
    throw new SpotifyError("Spotify unavailable", { status: response.status });
  }
  if (response.status === 204) {
    await cancelBody(response);
    return null;
  }
  const data = await response.json().catch(() => null);
  if (!data || typeof data !== "object" || Array.isArray(data)) throw new SpotifyError("Invalid Spotify response");
  return data;
}

async function getAccessToken(env) {
  const { id, secret, refresh, key } = credentialKey(env);
  if (hasValidToken(cachedToken, key)) {
    return cachedToken;
  }
  if (pendingToken?.key === key) {
    return pendingToken.promise;
  }
  const promise = (async () => {
    const auth = await spotify("https://accounts.spotify.com/api/token", {
      method: "POST",
      headers: { Authorization: encodeBasicAuth(id, secret) },
      body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: refresh }),
    });
    if (typeof auth?.access_token !== "string" || !/^\S+$/.test(auth.access_token)) throw new SpotifyError("No access token");
    const ttlSeconds =
      typeof auth.expires_in === "number" && Number.isFinite(auth.expires_in) && auth.expires_in > 0
        ? auth.expires_in
        : DEFAULT_TOKEN_TTL_SECONDS;
    const expiresAt = Date.now() + ttlSeconds * 1000;
    const entry = { key, token: auth.access_token, expiresAt };
    if (pendingToken?.promise === promise) {
      if (hasValidToken(entry, key)) {
        cachedToken = entry;
      } else if (cachedToken?.key === key) {
        cachedToken = null;
      }
    }
    return entry;
  })();
  const tracked = { key, promise };
  pendingToken = tracked;
  try {
    return await promise;
  } finally {
    if (pendingToken === tracked) pendingToken = null;
  }
}

function sanitizeMs(value) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : 0;
}

function parseHttpsUrl(value) {
  if (typeof value !== "string" || !value) return null;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" ? value : null;
  } catch {
    return null;
  }
}

function formatTrack(item, progressMs, source) {
  if (!item || item.is_local) return null;
  if (item.type && item.type !== "track") return null;
  const title = typeof item.name === "string" && item.name.trim() ? item.name : "";
  const artist = Array.isArray(item.artists)
    ? item.artists.map((a) => (typeof a?.name === "string" ? a.name.trim() : "")).filter(Boolean).join(", ")
    : "";
  const trackUrl = parseHttpsUrl(item.external_urls?.spotify);
  if (!title || !artist || !trackUrl) {
    return null;
  }
  const album = typeof item.album?.name === "string" ? item.album.name : "";
  const albumArtUrl = parseHttpsUrl(item.album?.images?.[0]?.url);
  return {
    isPlaying: source === "current",
    title,
    artist,
    album,
    albumArtUrl,
    trackUrl,
    progressMs: sanitizeMs(progressMs),
    durationMs: sanitizeMs(item.duration_ms),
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

async function lookup(env, path, playlistId) {
  let entry = await getAccessToken(env);
  let refreshed = false;

  async function get(path) {
    try {
      return await spotify(API + path, { headers: { Authorization: "Bearer " + entry.token } });
    } catch (error) {
      if (!(error instanceof SpotifyError) || error.status !== 401) throw error;
      // Only the first rejection of this entry can invalidate it. Later ones join its replacement.
      if (cachedToken === entry) cachedToken = null;
      if (refreshed) throw error;
      refreshed = true;
      entry = await getAccessToken(env);
      return get(path);
    }
  }

  if (path !== "/") return playlists(get, env.SPOTIFY_USER_ID, entry.key, playlistId);
  const current = await get("me/player/currently-playing");
  if (current !== null && typeof current.is_playing !== "boolean") throw new SpotifyError("Invalid playback");
  if (current?.is_playing === true && current.item?.type === "track") {
    const liveTrack = formatTrack(current.item, current.progress_ms, "current");
    if (liveTrack) return liveTrack;
  }
  const recent = await get("me/player/recently-played?limit=20");
  if (recent === null) return idleResponse();
  for (const entry of pageItems(recent)) {
    const track = formatTrack(entry?.track, 0, "recent");
    if (track) return track;
  }
  return idleResponse();
}

function pageItems(page) {
  if (!Array.isArray(page?.items)) throw new SpotifyError("Invalid Spotify page");
  return page.items;
}

async function resolveOwner(get, userId, credKey) {
  if (userId) return userId;
  if (cachedOwner?.key === credKey) return cachedOwner.id;
  const id = (await get("me"))?.id;
  if (typeof id !== "string" || !id.trim()) throw new SpotifyError("Missing profile");
  cachedOwner = { key: credKey, id };
  return id;
}

async function playlists(get, userId, credKey, id) {
  if (id) {
    const [owner, info] = await Promise.all([
      resolveOwner(get, userId, credKey),
      get("playlists/" + id + "?fields=public,owner(id)"),
    ]);
    if (info?.public !== true || info.owner?.id !== owner) {
      throw new SpotifyError("Playlist not found", { status: 404 });
    }
    const page = await get("playlists/" + id + "/items?limit=20");
    const tracks = [];
    for (const entry of pageItems(page)) {
      const item = entry?.item ?? entry?.track;
      const track = formatTrack(item, 0, "playlist");
      if (track) tracks.push({
        title: track.title, artist: track.artist, coverUrl: track.albumArtUrl,
        spotifyUrl: track.trackUrl, previewUrl: parseHttpsUrl(item.preview_url),
      });
    }
    return { tracks };
  }

  const owner = await resolveOwner(get, userId, credKey);
  const visible = (p) => p?.public === true && p.owner?.id === owner;

  const result = [];
  const links = new Set();
  for (let offset = 0; offset < 10000; offset += 50) {
    const page = await get("me/playlists?limit=50&offset=" + offset);
    for (const p of pageItems(page)) {
      if (!visible(p)) continue;
      const trackCount = p.items?.total ?? p.tracks?.total ?? 0;
      if (typeof p.id !== "string" || !/^[a-zA-Z0-9]+$/.test(p.id) ||
          typeof p.name !== "string" || !p.name.trim() || typeof (p.description ?? "") !== "string" ||
          !Number.isSafeInteger(trackCount) || trackCount < 0) throw new SpotifyError("Invalid playlist");
      result.push({
        id: p.id, name: p.name, description: p.description ?? "",
        trackCount,
        coverUrl: parseHttpsUrl(p.images?.[0]?.url),
        spotifyUrl: "https://open.spotify.com/playlist/" + p.id,
      });
    }
    if (page.next == null) return { playlists: result };
    if (typeof page.next !== "string" || !page.next || links.has(page.next)) break;
    links.add(page.next);
  }
  throw new SpotifyError("Invalid pagination");
}

function getEdgeCache() {
  return typeof caches !== "undefined" && caches?.default ? caches.default : null;
}

function edgeCacheKey(requestUrl, origin) {
  const url = new URL(requestUrl.href);
  url.search = "";
  url.searchParams.set("__origin", origin ?? "none");
  return new Request(url.toString(), { method: "GET" });
}

async function strongEtag(body) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(body));
  let hex = "";
  for (const byte of new Uint8Array(digest).subarray(0, 16)) {
    hex += byte.toString(16).padStart(2, "0");
  }
  return `"${hex}"`;
}

function matchesEtag(header, etag) {
  if (!header || !etag) return false;
  const tags = header.split(",").map((tag) => tag.trim().replace(/^W\//, ""));
  return tags.includes("*") || tags.includes(etag);
}

function errorResponse(payload, status, headers, head) {
  const body = JSON.stringify(payload);
  headers.set("Content-Type", "application/json");
  headers.set("Content-Length", String(new TextEncoder().encode(body).byteLength));
  return new Response(head ? null : body, { status, headers });
}

const worker = {
  async fetch(request, env, ctx) {
    const origin = request.headers.get("Origin");
    const headers = new Headers({
      Vary: "Origin",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
    });
    if (origin !== null && !origins.has(origin)) return new Response(null, { status: 403, headers });
    if (origin) headers.set("Access-Control-Allow-Origin", origin);
    let requestUrl;
    try {
      requestUrl = new URL(request.url);
    } catch {
      return new Response(null, { status: 400, headers });
    }
    const path = requestUrl.pathname;
    const tracks = /^\/playlists\/([a-zA-Z0-9]{1,64})\/tracks$/.exec(path);
    if (path !== "/" && path !== "/playlists" && !tracks) return new Response(null, { status: 404, headers });
    if (request.method === "OPTIONS") {
      headers.set("Access-Control-Allow-Methods", "GET");
      headers.set("Access-Control-Allow-Headers", "If-None-Match");
      headers.set("Access-Control-Max-Age", "86400");
      return new Response(null, { status: 204, headers });
    }
    if (request.method !== "GET" && request.method !== "HEAD") {
      headers.set("Allow", "GET, HEAD, OPTIONS");
      return new Response(null, { status: 405, headers });
    }
    const head = request.method === "HEAD";

    const cache = getEdgeCache();
    const cacheKey = cache ? edgeCacheKey(requestUrl, origin) : null;
    if (cache && cacheKey) {
      try {
        const cached = await cache.match(cacheKey);
        if (cached) {
          const cachedHeaders = new Headers(cached.headers);
          cachedHeaders.set("Vary", "Origin");
          cachedHeaders.set("X-Content-Type-Options", "nosniff");
          cachedHeaders.set("Referrer-Policy", "no-referrer");
          if (origin) {
            cachedHeaders.set("Access-Control-Allow-Origin", origin);
            if (cachedHeaders.has("ETag")) cachedHeaders.set("Access-Control-Expose-Headers", "ETag");
          } else {
            cachedHeaders.delete("Access-Control-Allow-Origin");
            cachedHeaders.delete("Access-Control-Expose-Headers");
          }
          if (matchesEtag(request.headers.get("If-None-Match"), cachedHeaders.get("ETag"))) {
            void cancelBody(cached);
            cachedHeaders.delete("Content-Length");
            return new Response(null, { status: 304, headers: cachedHeaders });
          }
          if (head) {
            void cancelBody(cached);
            return new Response(null, { status: cached.status, statusText: cached.statusText, headers: cachedHeaders });
          }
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
      const data = await lookup(env, path, tracks?.[1]);
      const body = JSON.stringify(data);
      const etag = await strongEtag(body);
      headers.set("Content-Type", "application/json");
      headers.set("Content-Length", String(new TextEncoder().encode(body).byteLength));
      headers.set("ETag", etag);
      headers.set(
        "Cache-Control",
        path === "/" ? `public, max-age=${EDGE_CACHE_SECONDS}` : "public, max-age=120, stale-while-revalidate=60",
      );
      if (origin) headers.set("Access-Control-Expose-Headers", "ETag");
      if (cache && cacheKey) {
        const cacheHeaders = new Headers(headers);
        cacheHeaders.delete("Vary");
        const put = Promise.resolve()
          .then(() => cache.put(cacheKey, new Response(body, { status: 200, headers: cacheHeaders })))
          .catch(() => {});
        if (typeof ctx?.waitUntil === "function") ctx.waitUntil(put);
        else await put;
      }
      if (matchesEtag(request.headers.get("If-None-Match"), etag)) {
        headers.delete("Content-Length");
        return new Response(null, { status: 304, headers });
      }
      return new Response(head ? null : body, { status: 200, headers });
    } catch (error) {
      if (error instanceof SpotifyError && error.status === 429) {
        if (error.retryAfter) {
          headers.set("Retry-After", error.retryAfter);
          if (origin) headers.set("Access-Control-Expose-Headers", "Retry-After");
        }
        return errorResponse({ error: "Rate limited" }, 429, headers, head);
      }
      if (path !== "/") {
        if (error instanceof SpotifyError && error.status === 403) {
          return errorResponse({ error: "Spotify denied playlist access. Check the token scopes and app permissions.", code: "playlist_access_denied" }, 403, headers, head);
        }
        if (error instanceof SpotifyError && error.status === 404) {
          return errorResponse({ error: "Playlist not found" }, 404, headers, head);
        }
        return errorResponse({ error: "Playlists unavailable" }, 502, headers, head);
      }
      return errorResponse({ error: "Playback unavailable" }, 502, headers, head);
    }
  },
};

export default worker;
