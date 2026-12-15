import assert from "node:assert/strict";
import test from "node:test";
import worker from "./src/index.js";

const env = { SPOTIFY_CLIENT_ID: "test", SPOTIFY_CLIENT_SECRET: "test", SPOTIFY_REFRESH_TOKEN: "test" };
const origin = "https://kaushrajesh.com";
const query = (Origin = origin) =>
  worker.fetch(new Request("https://worker.example/", { headers: { Origin } }), env);
const song = {
  type: "track",
  name: "Rain",
  artists: [{ name: "A" }, { name: "B" }],
  duration_ms: 60000,
  album: { name: "Pond", images: [{ url: "https://i.scdn.co/image/test" }] },
  external_urls: { spotify: "https://open.spotify.com/track/test" },
};

for (const mode of ["live", "idle", "paused"]) {
  test(mode, async (t) => {
    const live = mode === "live";
    const replies = [
      Response.json({ access_token: "test" }),
      mode === "idle"
        ? new Response(null, { status: 204 })
        : Response.json({ item: song, is_playing: live, progress_ms: 10 }),
      Response.json({ items: [{ track: song }] }),
    ];
    const mock = t.mock.method(globalThis, "fetch", async () => replies.shift());
    const response = await query();
    assert.equal(mock.mock.calls.length, live ? 2 : 3);
    assert.equal(response.headers.get("Access-Control-Allow-Origin"), origin);
    assert.equal(response.headers.get("Cache-Control"), "public, max-age=20");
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
test("deny foreign origins and redact upstream errors", async (t) => {
  const mock = t.mock.method(globalThis, "fetch", async () => new Response("private", { status: 401 }));
  assert.equal((await query("https://other.example")).status, 403);
  assert.equal(mock.mock.calls.length, 0);
  const response = await query("http://localhost:3000");
  assert.equal(response.status, 502);
  assert.equal(response.headers.get("Access-Control-Allow-Origin"), "http://localhost:3000");
  assert.deepEqual(await response.json(), { error: "Playback unavailable" });
});
