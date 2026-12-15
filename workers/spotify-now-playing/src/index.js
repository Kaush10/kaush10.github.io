const origins = new Set(["https://kaushrajesh.com", "http://localhost:3000"]);

async function spotify(url, init) {
  const response = await fetch(url, { ...init, signal: AbortSignal.timeout(6000) });
  if (!response.ok) throw new Error("Spotify unavailable");
  return response.status === 204 ? null : response.json();
}

function track(item, progressMs, source) {
  if (!item?.name || !item.artists?.length || !item.album?.name || !item.external_urls?.spotify) {
    throw new Error("Missing track");
  }
  return {
    isPlaying: source === "current",
    title: item.name,
    artist: item.artists.map((artist) => artist.name).join(", "),
    album: item.album.name,
    albumArtUrl: item.album.images?.[0]?.url ?? null,
    trackUrl: item.external_urls.spotify,
    progressMs: progressMs ?? 0,
    durationMs: item.duration_ms ?? 0,
    source,
  };
}

async function playback(env) {
  const { SPOTIFY_CLIENT_ID: id, SPOTIFY_CLIENT_SECRET: secret, SPOTIFY_REFRESH_TOKEN: refresh } = env;
  if (!id || !secret || !refresh) throw new Error("Missing configuration");
  const auth = await spotify("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: { Authorization: "Basic " + btoa(id + ":" + secret) },
    body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: refresh }),
  });
  if (!auth?.access_token) throw new Error("No access token");
  const init = { headers: { Authorization: "Bearer " + auth.access_token } };
  const player = "https://api.spotify.com/v1/me/player/";
  const current = await spotify(player + "currently-playing", init);
  if (current?.is_playing && current.item?.type === "track") {
    return track(current.item, current.progress_ms, "current");
  }
  const recent = await spotify(player + "recently-played?limit=1", init);
  return track(recent?.items?.[0]?.track, 0, "recent");
}

const worker = {
  async fetch(request, env) {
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
    try {
      const data = await playback(env);
      headers.set("Cache-Control", "public, max-age=20");
      return Response.json(data, { headers });
    } catch {
      return Response.json({ error: "Playback unavailable" }, { status: 502, headers });
    }
  },
};

export default worker;
