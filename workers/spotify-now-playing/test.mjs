import assert from "node:assert/strict";
import test, { beforeEach } from "node:test";
import worker, { resetTokenCache } from "./src/index.js";

const env = { SPOTIFY_CLIENT_ID: "test", SPOTIFY_CLIENT_SECRET: "test", SPOTIFY_REFRESH_TOKEN: "test" };
const origin = "https://kaushrajesh.com";
const query = (Origin = origin, { path = "/", method = "GET", ctx } = {}) => {
  const headers = Origin === null ? {} : { Origin };
  return worker.fetch(new Request(`https://worker.example${path}`, { method, headers }), env, ctx);
};
const song = {
  type: "track",
  name: "Rain",
  artists: [{ name: "A" }, { name: "B" }],
  duration_ms: 60000,
  album: { name: "Pond", images: [{ url: "https://i.scdn.co/image/test" }] },
  external_urls: { spotify: "https://open.spotify.com/track/test" },
};
const idlePayload = {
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

beforeEach(() => {
  resetTokenCache();
});

for (const mode of ["live", "idle", "paused"]) {
  test(mode, async (t) => {
    const live = mode === "live";
    const replies = [
      Response.json({ access_token: "test", expires_in: 3600 }),
      mode === "idle"
        ? new Response(null, { status: 204 })
        : Response.json({ item: song, is_playing: live, progress_ms: 10 }),
      Response.json({ items: [{ track: song }] }),
    ];
    const mock = t.mock.method(globalThis, "fetch", async () => replies.shift());
    const response = await query();
    assert.equal(mock.mock.calls.length, live ? 2 : 3);
    assert.equal(response.headers.get("Access-Control-Allow-Origin"), origin);
    assert.equal(response.headers.get("Vary"), "Origin");
    assert.equal(response.headers.get("Cache-Control"), "public, max-age=15");
    assert.deepEqual(await response.json(), {
      isPlaying: live,
      title: "Rain",
      artist: "A, B",
      album: "Pond",
      albumArtUrl: song.album.images[0].url,
      trackUrl: song.external_urls.spotify,
      progressMs: live ? 10 : 0,
      durationMs: 60000,
      source: live ? "current" : "recent",
    });
  });
}

test("reuses cached OAuth token until 60s expiry buffer, then refreshes", async (t) => {
  let now = 1_700_000_000_000;
  t.mock.method(Date, "now", () => now);
  let tokenCount = 0;
  const authHeaders = [];
  const mock = t.mock.method(globalThis, "fetch", async (url, init) => {
    if (String(url).startsWith("https://accounts.spotify.com/api/token")) {
      tokenCount += 1;
      return Response.json({ access_token: `token-${tokenCount}`, expires_in: 3600 });
    }
    authHeaders.push(init?.headers?.Authorization);
    return Response.json({ item: song, is_playing: true, progress_ms: 15 });
  });

  const r1 = await query();
  assert.equal(r1.status, 200);
  assert.equal(tokenCount, 1);

  now += 3_539_000; // 1s before the 60s refresh buffer
  const r2 = await query();
  assert.equal(r2.status, 200);
  assert.equal(tokenCount, 1);

  now += 1_000; // exactly at expiresAt - 60_000 -> must refresh
  const r3 = await query();
  assert.equal(r3.status, 200);
  assert.equal(tokenCount, 2);
  assert.deepEqual(authHeaders, ["Bearer token-1", "Bearer token-1", "Bearer token-2"]);
  assert.equal(mock.mock.calls.length, 5);
});

test("clears cached token and retries once cleanly on player 401", async (t) => {
  let tokenCount = 0;
  let playerCalls = 0;
  const seenTokens = [];
  t.mock.method(globalThis, "fetch", async (url, init) => {
    if (String(url).startsWith("https://accounts.spotify.com/api/token")) {
      tokenCount += 1;
      return Response.json({ access_token: `tok-${tokenCount}`, expires_in: 3600 });
    }
    playerCalls += 1;
    seenTokens.push(init?.headers?.Authorization);
    if (playerCalls === 2) {
      return new Response("expired", { status: 401 });
    }
    return Response.json({ item: song, is_playing: true, progress_ms: 20 });
  });

  // Prime cache with tok-1
  assert.equal((await query()).status, 200);
  assert.equal(tokenCount, 1);

  // Second request hits 401 with tok-1 -> refreshes to tok-2 and retries cleanly
  const recovered = await query();
  assert.equal(recovered.status, 200);
  assert.equal(tokenCount, 2);
  assert.equal((await recovered.json()).title, "Rain");

  // Third request reuses tok-2 without refreshing again
  assert.equal((await query()).status, 200);
  assert.equal(tokenCount, 2);
  assert.deepEqual(seenTokens, ["Bearer tok-1", "Bearer tok-1", "Bearer tok-2", "Bearer tok-2"]);
});

test("stops after one retry if player keeps returning 401 and does not keep bad token cached", async (t) => {
  let tokenCount = 0;
  let playerCount = 0;
  t.mock.method(globalThis, "fetch", async (url) => {
    if (String(url).startsWith("https://accounts.spotify.com/api/token")) {
      tokenCount += 1;
      return Response.json({ access_token: `bad-${tokenCount}`, expires_in: 3600 });
    }
    playerCount += 1;
    return new Response("unauthorized", { status: 401 });
  });

  const failed = await query();
  assert.equal(failed.status, 502);
  assert.deepEqual(await failed.json(), { error: "Playback unavailable" });
  assert.equal(tokenCount, 2);
  assert.equal(playerCount, 2);

  // Next request must mint a new token rather than reusing bad-2
  const second = await query();
  assert.equal(second.status, 502);
  assert.equal(tokenCount, 4);
});

test("returns structured idle response for podcast/non-track with empty or 204 recently-played", async (t) => {
  const replies = [
    Response.json({ access_token: "tok", expires_in: 3600 }),
    Response.json({
      is_playing: true,
      currently_playing_type: "episode",
      item: { type: "episode", name: "Podcast Ep 1" },
    }),
    Response.json({ items: [] }),
    // Second request reuses cached token: episode with null item + 204 recently-played
    Response.json({ is_playing: true, currently_playing_type: "episode", item: null }),
    new Response(null, { status: 204 }),
  ];
  t.mock.method(globalThis, "fetch", async () => replies.shift());

  const emptyRecent = await query();
  assert.equal(emptyRecent.status, 200);
  assert.equal(emptyRecent.headers.get("Cache-Control"), "public, max-age=15");
  assert.deepEqual(await emptyRecent.json(), idlePayload);

  const noContentRecent = await query();
  assert.equal(noContentRecent.status, 200);
  assert.deepEqual(await noContentRecent.json(), idlePayload);
});

test("falls back to recently-played when currently-playing is a local track", async (t) => {
  const replies = [
    Response.json({ access_token: "tok", expires_in: 3600 }),
    Response.json({
      is_playing: true,
      item: {
        type: "track",
        is_local: true,
        name: "Local Demo",
        artists: [{ name: "Me" }],
        album: { name: "" },
        external_urls: {},
      },
    }),
    Response.json({ items: [{ track: song }] }),
  ];
  t.mock.method(globalThis, "fetch", async () => replies.shift());

  const response = await query();
  assert.equal(response.status, 200);
  assert.equal((await response.json()).source, "recent");
});

test("propagates upstream 429 Retry-After cleanly without caching", async (t) => {
  const store = new Map();
  const previousCaches = globalThis.caches;
  globalThis.caches = {
    default: {
      async match(req) {
        const hit = store.get(req.url);
        return hit ? hit.clone() : undefined;
      },
      async put(req, res) {
        store.set(req.url, res.clone());
      },
    },
  };
  t.after(() => {
    if (previousCaches === undefined) delete globalThis.caches;
    else globalThis.caches = previousCaches;
  });

  const replies = [
    Response.json({ access_token: "tok", expires_in: 3600 }),
    new Response("slow down", { status: 429, headers: { "Retry-After": "42" } }),
  ];
  const mock = t.mock.method(globalThis, "fetch", async () => replies.shift());

  const response = await query();
  assert.equal(response.status, 429);
  assert.equal(response.headers.get("Retry-After"), "42");
  assert.equal(response.headers.get("Access-Control-Expose-Headers"), "Retry-After");
  assert.equal(response.headers.get("Access-Control-Allow-Origin"), origin);
  assert.equal(response.headers.get("Vary"), "Origin");
  assert.equal(response.headers.get("Cache-Control"), "no-store");
  assert.deepEqual(await response.json(), { error: "Rate limited" });
  assert.equal(mock.mock.calls.length, 2);
  assert.equal(store.size, 0);
});

test("propagates 429 Retry-After from Spotify token endpoint", async (t) => {
  t.mock.method(
    globalThis,
    "fetch",
    async () => new Response("rate limited", { status: 429, headers: { "Retry-After": "17" } }),
  );
  const response = await query();
  assert.equal(response.status, 429);
  assert.equal(response.headers.get("Retry-After"), "17");
  assert.equal(response.headers.get("Cache-Control"), "no-store");
});

test("caches edge responses per allowed origin when caches.default is present", async (t) => {
  const store = new Map();
  const waitPromises = [];
  const previousCaches = globalThis.caches;
  globalThis.caches = {
    default: {
      async match(req) {
        const hit = store.get(req.url);
        return hit ? hit.clone() : undefined;
      },
      async put(req, res) {
        store.set(req.url, res.clone());
      },
    },
  };
  t.after(() => {
    if (previousCaches === undefined) delete globalThis.caches;
    else globalThis.caches = previousCaches;
  });

  const ctx = {
    waitUntil(p) {
      waitPromises.push(p);
    },
  };
  const mock = t.mock.method(globalThis, "fetch", async (url) => {
    if (String(url).startsWith("https://accounts.spotify.com/api/token")) {
      return Response.json({ access_token: "tok", expires_in: 3600 });
    }
    return Response.json({ item: song, is_playing: true, progress_ms: 10 });
  });

  // First request from production origin populates edge cache
  const first = await query(origin, { ctx });
  await Promise.all(waitPromises);
  assert.equal(first.status, 200);
  assert.equal(first.headers.get("Access-Control-Allow-Origin"), origin);
  assert.equal(mock.mock.calls.length, 2);

  // Second request from same origin (even with query params) hits edge cache with zero upstream fetches
  const second = await query(origin, { path: "/?cachebust=1", ctx });
  assert.equal(second.status, 200);
  assert.equal(second.headers.get("Access-Control-Allow-Origin"), origin);
  assert.equal(second.headers.get("Vary"), "Origin");
  assert.equal(second.headers.get("Cache-Control"), "public, max-age=15");
  assert.equal((await second.json()).title, "Rain");
  assert.equal(mock.mock.calls.length, 2);

  // Different allowed origin uses its own cache key and gets its own ACAO header
  const local = await query("http://localhost:3000", { ctx });
  await Promise.all(waitPromises);
  assert.equal(local.status, 200);
  assert.equal(local.headers.get("Access-Control-Allow-Origin"), "http://localhost:3000");
  assert.equal(mock.mock.calls.length, 3); // reused cached OAuth token, 1 player fetch
  assert.equal(store.size, 2);

  // No-Origin request gets its own key without leaking ACAO
  const direct = await query(null, { ctx });
  await Promise.all(waitPromises);
  assert.equal(direct.status, 200);
  assert.equal(direct.headers.get("Access-Control-Allow-Origin"), null);
  assert.equal(direct.headers.get("Vary"), "Origin");
  assert.equal(store.size, 3);

  // Disallowed origin is still rejected with 403 before touching cache
  const denied = await query("https://evil.example", { ctx });
  assert.equal(denied.status, 403);
  assert.equal(denied.headers.get("Access-Control-Allow-Origin"), null);
  assert.equal(denied.headers.get("Vary"), "Origin");
});

test("enforces CORS Origin allowlist, preflight, method/path checks, and redacted upstream errors", async (t) => {
  const mock = t.mock.method(globalThis, "fetch", async () => new Response("private", { status: 401 }));

  const denied = await query("https://other.example");
  assert.equal(denied.status, 403);
  assert.equal(denied.headers.get("Vary"), "Origin");
  assert.equal(denied.headers.get("Access-Control-Allow-Origin"), null);
  assert.equal(mock.mock.calls.length, 0);

  const preflight = await query(origin, { method: "OPTIONS" });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get("Access-Control-Allow-Origin"), origin);
  assert.equal(preflight.headers.get("Access-Control-Allow-Methods"), "GET");

  assert.equal((await query(origin, { method: "POST" })).status, 405);
  assert.equal((await query(origin, { path: "/nope" })).status, 404);
  assert.equal(mock.mock.calls.length, 0);

  const response = await query("http://localhost:3000");
  assert.equal(response.status, 502);
  assert.equal(response.headers.get("Access-Control-Allow-Origin"), "http://localhost:3000");
  assert.deepEqual(await response.json(), { error: "Playback unavailable" });
});
