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

test("cancels response bodies on 429 and non-ok upstream responses and wraps malformed JSON", async (t) => {
  let cancelCount = 0;
  const makeTrackedResponse = (status, headers = {}) => ({
    status,
    ok: status >= 200 && status < 300,
    headers: new Headers(headers),
    body: {
      async cancel() {
        cancelCount += 1;
      },
    },
    async json() {
      throw new SyntaxError("Unexpected end of JSON input");
    },
  });

  // 429 on token endpoint cancels body
  t.mock.method(globalThis, "fetch", async () => makeTrackedResponse(429, { "Retry-After": "9" }));
  const rateLimited = await query();
  assert.equal(rateLimited.status, 429);
  assert.equal(rateLimited.headers.get("Retry-After"), "9");
  assert.equal(cancelCount, 1);

  // 500 on token endpoint cancels body
  t.mock.method(globalThis, "fetch", async () => makeTrackedResponse(500));
  const serverErr = await query();
  assert.equal(serverErr.status, 502);
  assert.equal(cancelCount, 2);

  // Malformed/empty 200 OK JSON wraps cleanly as 502 Playback unavailable
  t.mock.method(globalThis, "fetch", async () => new Response("not-json", { status: 200 }));
  const badJson = await query();
  assert.equal(badJson.status, 502);
  assert.deepEqual(await badJson.json(), { error: "Playback unavailable" });
});

test("a delayed 401 joins a pending expiry refresh and reset still invalidates it", async (t) => {
  let now = 1_700_000_000_000;
  t.mock.method(Date, "now", () => now);

  const deferred = () => {
    let resolve;
    const promise = new Promise((r) => {
      resolve = r;
    });
    return { promise, resolve };
  };

  let tokenCall = 0;
  const player401Gate = deferred();
  const slowStaleTokenGate = deferred();
  const seenPlayerAuth = [];

  t.mock.method(globalThis, "fetch", async (url, init) => {
    const target = String(url);
    if (target.startsWith("https://accounts.spotify.com/api/token")) {
      tokenCall += 1;
      if (tokenCall === 1) {
        return Response.json({ access_token: "tok-1", expires_in: 3600 });
      }
      if (tokenCall === 2) {
        await slowStaleTokenGate.promise;
        return Response.json({ access_token: "fresh-tok-2", expires_in: 3600 });
      }
      return Response.json({ access_token: `fresh-tok-${tokenCall}`, expires_in: 3600 });
    }
    const auth = init?.headers?.Authorization;
    seenPlayerAuth.push(auth);
    if (auth === "Bearer tok-1" && seenPlayerAuth.length === 2) {
      await player401Gate.promise;
      return new Response("expired", { status: 401 });
    }
    return Response.json({ item: song, is_playing: true, progress_ms: 12 });
  });

  // 1. Prime cache with tok-1
  assert.equal((await query()).status, 200);
  assert.equal(tokenCall, 1);

  // 2. Request A starts with cached tok-1 and waits on player response
  const reqA = query();
  await Promise.resolve();

  // 3. Advance clock past expiry buffer so Request B starts a slow normal token refresh (tokenCall = 2)
  now += 3_600_000;
  const reqB = query();
  await Promise.resolve();
  assert.equal(tokenCall, 2);

  // The expiry refresh is already replacing the rejected token.
  player401Gate.resolve();
  await new Promise(resolve => setImmediate(resolve));
  slowStaleTokenGate.resolve();
  assert.equal((await reqA).status, 200);
  assert.equal((await reqB).status, 200);
  assert.equal((await query()).status, 200);
  assert.equal(tokenCall, 2);
  assert.equal(seenPlayerAuth.at(-1), "Bearer fresh-tok-2");

  // resetTokenCache while a fetch is in flight prevents resurrecting a revoked token
  resetTokenCache();
  const revokeGate = deferred();
  let postResetTokens = 0;
  t.mock.method(globalThis, "fetch", async (url) => {
    if (String(url).startsWith("https://accounts.spotify.com/api/token")) {
      postResetTokens += 1;
      if (postResetTokens === 1) {
        await revokeGate.promise;
        return Response.json({ access_token: "revoked-tok", expires_in: 3600 });
      }
      return Response.json({ access_token: "clean-tok", expires_in: 3600 });
    }
    return Response.json({ item: song, is_playing: true, progress_ms: 5 });
  });

  const inFlight = query();
  await Promise.resolve();
  resetTokenCache();
  revokeGate.resolve();
  assert.equal((await inFlight).status, 200);

  const afterReset = await query();
  assert.equal(afterReset.status, 200);
  assert.equal(postResetTokens, 2);
});

test("encodes non-Latin1 UTF-8 credentials in Basic Auth header safely", async (t) => {
  const utf8Env = {
    SPOTIFY_CLIENT_ID: "clïent-id",
    SPOTIFY_CLIENT_SECRET: "sëcrét-🎵",
    SPOTIFY_REFRESH_TOKEN: "refresh",
  };
  let capturedAuth = null;
  t.mock.method(globalThis, "fetch", async (url, init) => {
    if (String(url).startsWith("https://accounts.spotify.com/api/token")) {
      capturedAuth = init?.headers?.Authorization ?? null;
      return Response.json({ access_token: "tok-utf8", expires_in: 3600 });
    }
    return Response.json({ item: song, is_playing: true, progress_ms: 0 });
  });

  const response = await worker.fetch(
    new Request("https://worker.example/", { headers: { Origin: origin } }),
    utf8Env,
  );
  assert.equal(response.status, 200);
  const expected =
    "Basic " + Buffer.from(`${utf8Env.SPOTIFY_CLIENT_ID}:${utf8Env.SPOTIFY_CLIENT_SECRET}`, "utf8").toString("base64");
  assert.equal(capturedAuth, expected);
});

test("allows empty album name, sanitizes ms/URLs, and skips invalid items in recently-played", async (t) => {
  const singleWithEmptyAlbum = {
    type: "track",
    name: "Solo Single",
    artists: [{ name: "Artist One" }],
    duration_ms: -50,
    album: { name: "", images: [{ url: "http://insecure.example/cover.jpg" }] },
    external_urls: { spotify: "https://open.spotify.com/track/single-1" },
  };
  const replies = [
    Response.json({ access_token: "tok", expires_in: 3600 }),
    Response.json({ item: singleWithEmptyAlbum, is_playing: true, progress_ms: Number.NaN }),
    // Second request: current is invalid (non-https trackUrl), recent has local track first then valid track
    Response.json({
      is_playing: true,
      item: {
        ...song,
        external_urls: { spotify: "http://open.spotify.com/track/insecure" },
      },
    }),
    Response.json({
      items: [
        { track: { ...song, is_local: true, name: "Local Skip" } },
        { track: { ...song, external_urls: { spotify: "javascript:alert(1)" } } },
        { track: { ...song, album: { name: "", images: [{ url: "javascript:alert(1)" }] }, duration_ms: 12345 } },
      ],
    }),
  ];
  t.mock.method(globalThis, "fetch", async () => replies.shift());

  const first = await query();
  assert.equal(first.status, 200);
  assert.deepEqual(await first.json(), {
    isPlaying: true,
    title: "Solo Single",
    artist: "Artist One",
    album: "",
    albumArtUrl: null,
    trackUrl: "https://open.spotify.com/track/single-1",
    progressMs: 0,
    durationMs: 0,
    source: "current",
  });

  const second = await query();
  assert.equal(second.status, 200);
  assert.deepEqual(await second.json(), {
    isPlaying: false,
    title: "Rain",
    artist: "A, B",
    album: "",
    albumArtUrl: null,
    trackUrl: song.external_urls.spotify,
    progressMs: 0,
    durationMs: 12345,
    source: "recent",
  });
});

test("returns 400 with Vary: Origin for malformed request URLs", async () => {
  const malformedRequest = {
    url: "://not-a-valid-url",
    method: "GET",
    headers: new Headers({ Origin: origin }),
  };
  const response = await worker.fetch(malformedRequest, env);
  assert.equal(response.status, 400);
  assert.equal(response.headers.get("Vary"), "Origin");
  assert.equal(response.headers.get("Access-Control-Allow-Origin"), origin);
});

test("returns only owned public playlists across pages and caches per origin and path", async (t) => {
  const list = { public: true, owner: { id: "me" }, id: "abc", name: "Rain", items: { total: 4 } };
  const local = "http://localhost:3000";
  const previous = globalThis.caches;
  const cache = new Map();
  globalThis.caches = { default: { match: req => cache.get(req.url)?.clone(), put: (req, res) => cache.set(req.url, res) } };
  t.after(() => { globalThis.caches = previous; });
  const mock = t.mock.method(globalThis, "fetch", async url => {
    const { pathname, searchParams } = new URL(url);
    if (pathname === "/api/token") return Response.json({ access_token: "test" });
    if (pathname === "/v1/me") return Response.json({ id: "me" });
    if (pathname === "/v1/me/playlists") {
      return Response.json(searchParams.get("offset") === "0"
        ? { items: [{ ...list, public: false }, { ...list, owner: { id: "other" } }], next: "next" }
        : { items: [list] });
    }
    if (pathname === "/v1/playlists/abc") return Response.json(list);
    if (pathname === "/v1/playlists/abc/items") return Response.json({ items: [{ item: song }, { item: null }] });
    return Response.json({ ...list, public: false });
  });
  const path = "/playlists";
  assert.equal((await query("https://other.example", { path })).status, 403);
  const admin = "https://admin.kaushrajesh.com";
  const adminResponse = await query(admin, { path });
  assert.equal(adminResponse.status, 200);
  assert.equal(adminResponse.headers.get("Access-Control-Allow-Origin"), admin);
  const res = await query(origin, { path });
  assert.equal(res.headers.get("Access-Control-Allow-Origin"), origin);
  assert.deepEqual(await res.json(), { playlists: [{
    id: "abc", name: "Rain", trackCount: 4, description: "", coverUrl: null,
    spotifyUrl: "https://open.spotify.com/playlist/abc",
  }] });
  const calls = mock.mock.calls.length;
  assert.equal((await query(origin, { path: path + "?bust" })).status, 200);
  assert.equal(mock.mock.calls.length, calls);
  assert.equal((await query(local, { path })).headers.get("Access-Control-Allow-Origin"), local);
  const tracks = await query(origin, { path: "/playlists/abc/tracks" });
  assert.deepEqual((await tracks.json()).tracks, [{
    title: "Rain", artist: "A, B", spotifyUrl: song.external_urls.spotify, coverUrl: song.album.images[0].url, previewUrl: null,
  }]);
  assert.equal((await query(origin, { path: "/playlists/private/tracks" })).status, 404);
});

test("explains denied playlist access without exposing or caching upstream errors", async t => {
  t.mock.method(globalThis, "fetch", async url => url.includes("/api/token")
    ? Response.json({ access_token: "test" }) : new Response("private", { status: 403 }));
  const res = await query(origin, { path: "/playlists" });
  assert.equal(res.status, 403);
  assert.equal(res.headers.get("Cache-Control"), "no-store");
  assert.equal((await res.json()).code, "playlist_access_denied");
});

test("concurrent and late 401s share the replacement token", async t => {
  const late = Promise.withResolvers();
  let tokens = 0, expired = 0;
  t.mock.method(globalThis, "fetch", async (url, init) => {
    if (url.includes("/api/token")) return Response.json({ access_token: "token-" + ++tokens });
    if (init.headers.Authorization === "Bearer token-1") {
      if (++expired === 3) await late.promise;
      return new Response(null, { status: 401 });
    }
    return Response.json({ item: song, is_playing: true });
  });
  const [first, second, third] = [query(), query(), query()];
  assert.equal((await first).status, 200);
  assert.equal((await second).status, 200);
  late.resolve();
  assert.equal((await third).status, 200);
  assert.equal(tokens, 2);
});

test("rejects an explicitly empty Origin before contacting Spotify", async t => {
  const upstream = t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 500 }));
  const response = await query("");
  assert.equal(response.status, 403);
  assert.equal(upstream.mock.calls.length, 0);
});

test("timeouts are uncached, redacted and release the shared refresh", async t => {
  const timeout = new DOMException("private", "TimeoutError");
  let attempts = 0;
  t.mock.method(AbortSignal, "timeout", () => ++attempts === 1 ? AbortSignal.abort(timeout) : new AbortController().signal);
  t.mock.method(globalThis, "fetch", async (url, init) => {
    init.signal.throwIfAborted();
    return Response.json(url.includes("/api/token") ? { access_token: "tok" } : { item: song, is_playing: true });
  });
  const failed = await query();
  assert.equal(failed.status, 502);
  assert.equal(failed.headers.get("Cache-Control"), "no-store");
  assert.deepEqual(await failed.json(), { error: "Playback unavailable" });
  assert.equal((await query()).status, 200);
});

test("credentialed requests refuse redirects and never reflect arbitrary rate limit headers", async t => {
  const upstream = t.mock.method(globalThis, "fetch", async () =>
    new Response(null, { status: 429, headers: { "Retry-After": "private" } }));
  const response = await query();
  assert.equal(response.headers.get("Retry-After"), null);
  assert.equal(upstream.mock.calls[0].arguments[1].redirect, "error");
});

test("malformed OAuth and recent playback data cannot become cached idle playback", async t => {
  const replies = [
    Response.json({ access_token: {} }),
    Response.json({ access_token: "tok" }),
    new Response(null, { status: 204 }),
    Response.json({ items: "unavailable" }),
  ];
  t.mock.method(globalThis, "fetch", async () => replies.shift());
  assert.equal((await query()).status, 502);
  assert.equal(replies.length, 3);
  assert.equal((await query()).status, 502);
});

test("rejects malformed playlist pages and repeated pagination links", async t => {
  const list = { public: true, owner: { id: "me" }, id: "abc", name: "Rain" };
  const pages = [{ items: "bad" }, { items: [{ ...list, name: {} }] },
    { items: [list], next: "same" }, { items: [list], next: "same" }, { items: [] }];
  t.mock.method(globalThis, "fetch", async url => Response.json(url.includes("/api/token")
    ? { access_token: "tok" } : url.endsWith("/me") ? { id: "me" } : pages.shift()));
  for (const reason of ["non-array items", "malformed public row", "pagination loop"]) {
    const response = await query(origin, { path: "/playlists" });
    assert.equal(response.status, 502, reason);
    assert.equal(response.headers.get("Cache-Control"), "no-store");
  }
  assert.equal(pages.length, 1);
});

test("rejects JSON null playback instead of caching it like a 204", async t => {
  const replies = [Response.json({ access_token: "tok" }), Response.json(null), Response.json({ items: [] })];
  t.mock.method(globalThis, "fetch", async () => replies.shift());
  const response = await query();
  assert.equal(response.status, 502);
  assert.equal(response.headers.get("Cache-Control"), "no-store");
});

test("a local first result does not hide the next playable recent song", async t => {
  t.mock.method(globalThis, "fetch", async url => {
    if (url.includes("/api/token")) return Response.json({ access_token: "test" });
    if (url.endsWith("currently-playing")) return new Response(null, { status: 204 });
    const tracks = [{ track: { ...song, is_local: true } }, { track: song }];
    return Response.json({ items: tracks.slice(0, Number(new URL(url).searchParams.get("limit"))) });
  });
  assert.equal((await (await query()).json()).title, song.name);
});

test("an HTTP-date rate limit is preserved", async t => {
  const retry = new Date(Date.now() + 45000).toUTCString();
  t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 429, headers: { "Retry-After": retry } }));
  const response = await query();
  assert.equal(response.headers.get("Retry-After"), retry);
  assert.equal(response.headers.get("Access-Control-Expose-Headers"), "Retry-After");
});

test("supports strong ETag revalidation, HEAD, cache headers, and playlist ID bounds", async (t) => {
  const store = new Map();
  const previous = globalThis.caches;
  globalThis.caches = {
    default: {
      async match(req) { return store.get(req.url)?.clone(); },
      async put(req, res) { store.set(req.url, res.clone()); },
    },
  };
  t.after(() => { globalThis.caches = previous; });

  const list = { public: true, owner: { id: "me" }, id: "abc", name: "Rain", items: { total: 1 } };
  const mock = t.mock.method(globalThis, "fetch", async (url) => {
    const { pathname } = new URL(url);
    if (pathname === "/api/token") return Response.json({ access_token: "tok", expires_in: 3600 });
    if (pathname === "/v1/me") return Response.json({ id: "me" });
    if (pathname === "/v1/me/playlists") return Response.json({ items: [list] });
    return Response.json({ item: song, is_playing: true, progress_ms: 10 });
  });

  const first = await query();
  assert.equal(first.status, 200);
  assert.equal(first.headers.get("X-Content-Type-Options"), "nosniff");
  assert.equal(first.headers.get("Cache-Control"), "public, max-age=15");
  assert.equal(first.headers.get("Access-Control-Expose-Headers"), "ETag");
  const etag = first.headers.get("ETag");
  assert.match(etag, /^"[0-9a-f]{32}"$/);

  const cached304 = await worker.fetch(
    new Request("https://worker.example/", { headers: { Origin: origin, "If-None-Match": etag } }),
    env,
  );
  assert.equal(cached304.status, 304);
  assert.equal(cached304.body, null);
  assert.equal(cached304.headers.get("ETag"), etag);
  assert.equal(cached304.headers.get("X-Content-Type-Options"), "nosniff");
  assert.equal(mock.mock.calls.length, 2);

  const cachedHead = await query(origin, { method: "HEAD" });
  assert.equal(cachedHead.status, 200);
  assert.equal(cachedHead.body, null);
  assert.equal(cachedHead.headers.get("ETag"), etag);
  assert.equal(mock.mock.calls.length, 2);

  const pl = await query(origin, { path: "/playlists" });
  assert.equal(pl.status, 200);
  assert.equal(pl.headers.get("Cache-Control"), "public, max-age=120, stale-while-revalidate=60");
  assert.ok(pl.headers.get("ETag"));

  const preflight = await query(origin, { method: "OPTIONS" });
  assert.equal(preflight.headers.get("Access-Control-Allow-Methods"), "GET");
  assert.equal(preflight.headers.get("Access-Control-Allow-Headers"), "If-None-Match");
  assert.equal(preflight.headers.get("Access-Control-Max-Age"), "86400");

  const denied = await query(origin, { method: "POST" });
  assert.equal(denied.status, 405);
  assert.equal(denied.headers.get("Allow"), "GET, HEAD, OPTIONS");

  assert.equal((await query(origin, { path: `/playlists/${"a".repeat(65)}/tracks` })).status, 404);
});

test("sets Referrer-Policy and Content-Length, handles HEAD errors, caches owner profile, and isolates non-Spotify errors", async (t) => {
  const store = new Map();
  const previous = globalThis.caches;
  globalThis.caches = {
    default: {
      async match(req) { return store.get(req.url)?.clone(); },
      async put(req, res) { store.set(req.url, res.clone()); },
    },
  };
  t.after(() => { globalThis.caches = previous; });

  const list = { public: true, owner: { id: "me" }, id: "abc", name: "Rain", items: { total: 1 } };
  let meCalls = 0;
  let infoStartedBeforeMeResolved = false;
  let meResolved = false;
  const meGate = Promise.withResolvers();
  let gateActive = true;

  t.mock.method(globalThis, "fetch", async (url) => {
    const { pathname } = new URL(url);
    if (pathname === "/api/token") return Response.json({ access_token: "tok", expires_in: 3600 });
    if (pathname === "/v1/me") {
      meCalls++;
      if (gateActive) {
        await meGate.promise;
        meResolved = true;
      }
      return Response.json({ id: "me" });
    }
    if (pathname === "/v1/playlists/abc") {
      if (gateActive && !meResolved) {
        infoStartedBeforeMeResolved = true;
        meGate.resolve();
      }
      return Response.json(list);
    }
    if (pathname === "/v1/playlists/abc/items") return Response.json({ items: [{ item: song }] });
    if (pathname === "/v1/me/playlists") return Response.json({ items: [list] });
    return Response.json({ item: song, is_playing: true, progress_ms: 10 });
  });

  const tracks = await query(origin, { path: "/playlists/abc/tracks" });
  assert.equal(tracks.status, 200);
  assert.equal(infoStartedBeforeMeResolved, true);
  assert.equal(tracks.headers.get("Referrer-Policy"), "no-referrer");
  const tracksText = await tracks.text();
  assert.equal(tracks.headers.get("Content-Length"), String(Buffer.byteLength(tracksText)));

  gateActive = false;
  const playlistsRes = await query(origin, { path: "/playlists" });
  assert.equal(playlistsRes.status, 200);
  assert.equal(meCalls, 1);

  const etag = playlistsRes.headers.get("ETag");
  const revalidated = await worker.fetch(
    new Request("https://worker.example/playlists", { headers: { Origin: origin, "If-None-Match": etag } }),
    env,
  );
  assert.equal(revalidated.status, 304);
  assert.equal(revalidated.headers.get("Referrer-Policy"), "no-referrer");
  assert.equal(revalidated.headers.get("Content-Length"), null);

  const headHit = await query(origin, { path: "/playlists", method: "HEAD" });
  assert.equal(headHit.status, 200);
  assert.equal(headHit.body, null);
  assert.equal(headHit.headers.get("Referrer-Policy"), "no-referrer");
  assert.ok(Number(headHit.headers.get("Content-Length")) > 0);

  resetTokenCache();
  t.mock.method(globalThis, "fetch", async (url) => {
    if (new URL(url).pathname === "/api/token") return Response.json({ access_token: "tok", expires_in: 3600 });
    return new Response("limited", { status: 429, headers: { "Retry-After": "30" } });
  });
  const head429 = await query(origin, { path: "/playlists/missing/tracks", method: "HEAD" });
  assert.equal(head429.status, 429);
  assert.equal(head429.body, null);
  assert.equal(head429.headers.get("Referrer-Policy"), "no-referrer");
  assert.equal(head429.headers.get("Retry-After"), "30");
  assert.ok(Number(head429.headers.get("Content-Length")) > 0);

  resetTokenCache();
  t.mock.method(globalThis, "fetch", async (url) => {
    if (new URL(url).pathname === "/api/token") return Response.json({ access_token: "tok", expires_in: 3600 });
    throw Object.assign(new Error("boom"), { status: 404 });
  });
  const nonSpotify = await query(origin, { path: "/playlists/other/tracks" });
  assert.equal(nonSpotify.status, 502);
});
