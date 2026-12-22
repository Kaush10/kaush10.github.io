import assert from "node:assert/strict";
import { register } from "node:module";
import { resolve } from "node:path";
import { describe, it } from "node:test";

register("./world/ts-loader.mjs", import.meta.url);
const repoRoot = resolve(import.meta.dirname, "..");

const { parseTrackPayload, sleeve } = await import("../src/components/world/music.ts");
const { default: worker, resetTokenCache } = await import("../workers/spotify-now-playing/src/index.js");
const { computeFps, resolveStaticPath, withPage } = await import("./verify-world.mjs");

describe("verify-world.mjs helpers", () => {
  it("resolves valid static paths inside outDir and appends index.html for trailing slashes", () => {
    const outDir = resolve(repoRoot, "out");
    assert.equal(resolveStaticPath(outDir, "/"), resolve(outDir, "index.html"));
    assert.equal(resolveStaticPath(outDir, "/world/"), resolve(outDir, "world", "index.html"));
    assert.equal(resolveStaticPath(outDir, "/world/dusk.svg?v=2#top"), resolve(outDir, "world", "dusk.svg"));
    assert.equal(resolveStaticPath(outDir, "/world/my%20asset.svg"), resolve(outDir, "world", "my asset.svg"));
    assert.equal(resolveStaticPath(outDir, "/world/../index.html"), resolve(outDir, "index.html"));
  });

  it("rejects traversal, malformed percent escapes, backslashes, NUL bytes, and cross-origin URLs", () => {
    const outDir = resolve(repoRoot, "out");
    const malicious = [
      "",
      null,
      undefined,
      "relative/path.js",
      "//evil.example/world/",
      "https://evil.example/world/",
      "/../package.json",
      "/world/../../package.json",
      "/world/%2e%2e/%2e%2e/package.json",
      "/..%2f..%2fpackage.json",
      "/../out-secret/file.txt",
      "/world/..",
      "/world/%5c..%5c..%5cpackage.json",
      "/..\\package.json",
      "/%E0%A4%A",
      "/%ZZ",
      "/world/%00secret.txt",
      "/D:/secret.txt",
    ];
    for (const badUrl of malicious) {
      assert.equal(resolveStaticPath(outDir, badUrl), null, `expected null for ${String(badUrl)}`);
    }
    assert.equal(resolveStaticPath("", "/world/"), null);
  });

  it("guards computeFps against zero, negative, and non-finite inputs", () => {
    assert.equal(computeFps(90, 1500), 60);
    assert.equal(computeFps(45, 1500), 30);
    assert.equal(computeFps(10, 0), 0);
    assert.equal(computeFps(10, -100), 0);
    assert.equal(computeFps(0, 1500), 0);
    assert.equal(computeFps(-5, 1500), 0);
    assert.equal(computeFps(10, Number.NaN), 0);
    assert.equal(computeFps(Number.POSITIVE_INFINITY, 1500), 0);
  });

  it("closes the page when a check throws, and records what the page reported", async () => {
    let closed = 0;
    const listeners = {};
    const page = {
      on: (name, listener) => (listeners[name] = listener),
      close: async () => (closed += 1),
    };
    const errors = [];
    await assert.rejects(
      () =>
        withPage({ newPage: async () => page }, {}, errors, () => {
          listeners.pageerror(new Error("boom"));
          listeners.response({ status: () => 404, url: () => "http://127.0.0.1/missing.js" });
          listeners.request({ url: () => "http://127.0.0.1/world/room.glb" });
          throw new Error("check failed");
        }),
      /check failed/,
    );
    assert.equal(closed, 1);
    assert.deepEqual(errors, [
      "boom",
      "404 http://127.0.0.1/missing.js",
      "model requested: http://127.0.0.1/world/room.glb",
    ]);
  });
});

describe("worker-to-music.ts contract compatibility", () => {
  it("parses worker output for empty-album singles and untrusted album art cleanly in music.ts", async (t) => {
    resetTokenCache();
    const env = { SPOTIFY_CLIENT_ID: "id", SPOTIFY_CLIENT_SECRET: "secret", SPOTIFY_REFRESH_TOKEN: "refresh" };
    const replies = [
      Response.json({ access_token: "tok", expires_in: 3600 }),
      Response.json({
        is_playing: true,
        progress_ms: 4200,
        item: {
          type: "track",
          name: "Night Pond",
          artists: [{ name: "Lamp" }],
          duration_ms: 180000,
          album: { name: "", images: [{ url: "http://insecure.example/art.jpg" }] },
          external_urls: { spotify: "https://open.spotify.com/track/nightpond" },
        },
      }),
    ];
    t.mock.method(globalThis, "fetch", async () => replies.shift());

    const response = await worker.fetch(
      new Request("https://worker.example/", { headers: { Origin: "https://kaushrajesh.com" } }),
      env,
    );
    assert.equal(response.status, 200);
    const payload = await response.json();
    const parsed = parseTrackPayload(payload);
    assert.deepEqual(parsed, {
      state: "playing",
      title: "Night Pond",
      artist: "Lamp",
      album: "",
      url: "https://open.spotify.com/track/nightpond",
      art: sleeve,
    });
  });
});
