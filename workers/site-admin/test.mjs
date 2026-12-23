import assert from "node:assert/strict";
import test from "node:test";
import worker from "./src/index.mjs";
import { memoryKV } from "./memory-kv.mjs";
import { articles } from "../../src/content/article-copy.mjs";
import games from "../../src/content/games.json" with { type: "json" };

const site = "https://kaushrajesh.com";
const local = "http://localhost:3000";
const token = crypto.randomUUID();

function fixture(options) {
  const env = { SITE_CONTENT: memoryKV(), ADMIN_SECRET: token, ...options };
  const query = async (path, { method = "GET", origin = site, auth = "Bearer " + token, headers, body } = {}) => {
    const pending = [];
    const request = new Request("https://worker.example" + path, {
      method, headers: { ...(origin && { Origin: origin }), ...(auth && { Authorization: auth }), ...headers }, body,
    });
    const response = await worker.fetch(request, env, { waitUntil: p => pending.push(p) });
    await Promise.all(pending);
    return response;
  };
  const put = (path, value) => query("/admin/" + path, {
    method: "PUT", body: JSON.stringify(value), headers: { "Content-Type": "application/json" },
  });
  return { query, put };
}

test("session requires both an exact origin and the full bearer token", async () => {
  const { query } = fixture();
  const path = "/admin/session";
  for (const origin of [null, "https://kaushrajesh.com.example"]) {
    assert.equal((await query(path, { origin })).status, 403);
  }
  for (const auth of [null, token, "Bearer " + token + "x"]) {
    assert.equal((await query(path, { auth })).status, 401);
  }
  const session = await query(path);
  assert.equal(session.headers.get("Cache-Control"), "no-store");
  assert.deepEqual(await session.json(), { authenticated: true });
  assert.equal((await fixture({ ADMIN_SECRET: "" }).query(path)).status, 503);
  const preflight = await query("/admin/games", { origin: local, method: "OPTIONS", auth: null });
  assert.equal(preflight.status, 204);
  assert.match(preflight.headers.get("Access-Control-Allow-Headers"), /Authorization/);
  assert.equal(preflight.headers.get("Access-Control-Allow-Origin"), local);
  assert.equal((await query("/admin/games", { auth: null, method: "PUT" })).status, 401);
});

test("one shared edge entry serves public content with request-specific CORS and expires on local save", async t => {
  const store = new Map();
  const previous = globalThis.caches;
  globalThis.caches = { default: {
    async match(url) { return store.get(url)?.clone(); },
    async put(url, res) { store.set(url, res); },
    async delete(url) { store.delete(url); },
  } };
  t.after(() => { globalThis.caches = previous; });
  const { query, put } = fixture();
  const first = await query("/content", { origin: null, auth: null });
  assert.equal(first.headers.get("Access-Control-Allow-Origin"), null);
  assert.deepEqual((await first.json()).games, games.map(game => ({ ...game, coverUrl: null, audioSrc: null })));
  assert.equal(store.size, 1);
  const second = await query("/content?extra", { origin: local });
  assert.equal(second.headers.get("Access-Control-Allow-Origin"), local);
  assert.equal(second.headers.get("Vary"), "Origin");
  assert.equal((await query("/content", { origin: "https://example.com" })).status, 403);
  const library = games.toReversed().map((game, order) => ({ ...game, order, coverUrl: null, audioSrc: null }));
  assert.equal((await put("games", library)).status, 200);
  assert.deepEqual((await (await query("/content")).json()).games, library);
});

test("rejects duplicate or missing ranks, duplicate IDs, invalid media and inconsistent order", async () => {
  const { put } = fixture();
  for (const patch of [{ featuredRank: 2 }, { featuredRank: null }, { id: games[1].id },
    { coverUrl: "javascript:alert(1)" }, { order: 1 }, { ink: "blue" }]) {
    assert.equal((await put("games", [{ ...games[0], ...patch }, ...games.slice(1)])).status, 400);
  }
});

test("each article and rack saves independently, with text-only fields and reset", async () => {
  const { put, query } = fixture();
  for (const [slug, copy] of Object.entries(articles)) {
    assert.equal((await put("articles/" + slug, { ...copy, title: "Revised" })).status, 200, slug);
  }
  const rack = { order: ["B", "A"], pinned: ["B"], hidden: ["A"] };
  assert.equal((await put("playlists", rack)).status, 200);
  for (const bad of [{ ...rack, order: ["B", "B"] }, { ...rack, hidden: ["B"] }]) {
    assert.equal((await put("playlists", bad)).status, 400);
  }
  for (const patch of [{ frames: [] }, { title: "" }, { hero: "untrusted" }]) {
    assert.equal((await put("articles/corp", { ...articles.corp, ...patch })).status, 400);
  }
  assert.equal((await put("articles/unknown", articles.corp)).status, 400);
  const snapshot = await (await query("/content")).json();
  assert.deepEqual(snapshot.playlistsConfig, rack);
  assert.ok(Date.parse(snapshot.updatedAt));
  assert.equal(snapshot.articles.corp.title, "Revised");
  await put("articles/corp", null);
  const saved = await (await query("/admin/content")).json();
  assert.equal(saved.articles.corp, undefined);
  assert.equal(saved.articles.thorddd.title, "Revised");
});

test("uploads, streams, seeks and deletes media", async () => {
  const { query } = fixture();
  const path = "/media/clip";
  for (const type of ["image/webp", "image/png", "image/jpeg", "audio/mp4", "audio/webm", "audio/ogg", "audio/mpeg"]) {
    const res = await query("/admin" + path, { method: "PUT", headers: { "Content-Type": type }, body: "0123456789" });
    assert.equal((await res.json()).url, "https://worker.example/media/clip");
    const file = await query(path, { auth: null });
    assert.equal(file.headers.get("Content-Type"), type);
    assert.equal(file.headers.get("Accept-Ranges"), "bytes");
    assert.equal(await file.text(), "0123456789");
  }
  for (const [range, expected] of [["2-5", "2345"], ["8-", "89"], ["-3", "789"], ["9-22", "9"]]) {
    const res = await query(path, { headers: { Range: "bytes=" + range } });
    assert.equal(res.status, 206);
    assert.equal(res.headers.get("Content-Length"), String(expected.length));
    assert.match(res.headers.get("Content-Range"), /^bytes \d+-\d+\/10$/);
    assert.equal(await res.text(), expected);
  }
  for (const range of ["10-", "4-2", "1-2,4-5", "-"]) {
    const res = await query(path, { headers: { Range: "bytes=" + range } });
    assert.equal(res.status, 416);
    assert.equal(res.headers.get("Content-Range"), "bytes */10");
  }
  assert.equal((await query("/admin" + path, { method: "DELETE" })).status, 200);
  assert.equal((await query(path)).status, 404);
});

test("limits MIME and actual upload bytes even without Content-Length", async () => {
  const { query } = fixture();
  const send = (type, size) => query("/admin/media/test", {
    method: "PUT", headers: { "Content-Type": type }, body: new Uint8Array(size),
  });
  assert.equal((await send("image/svg+xml", 10)).status, 415);
  assert.equal((await send("image/png", 5 * 1024 * 1024 + 1)).status, 413);
  assert.equal((await send("image/png", 5 * 1024 * 1024)).status, 200);
});

test("publish is optional and dispatches only the main deployment", async t => {
  const post = options => fixture(options).query("/admin/publish", { method: "POST" });
  assert.deepEqual(await (await post()).json(), { configured: false });
  const mock = t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 204 }));
  assert.deepEqual(await (await post({ GITHUB_PUBLISH_TOKEN: token })).json(), { configured: true });
  const [url, init] = mock.mock.calls[0].arguments;
  assert.match(url, /deploy\.yml\/dispatches$/);
  assert.equal(init.method, "POST");
  assert.deepEqual(JSON.parse(init.body), { ref: "main" });
});
