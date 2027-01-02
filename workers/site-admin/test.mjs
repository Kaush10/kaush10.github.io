import { createHash, generateKeyPairSync, randomBytes, sign } from "node:crypto";
import assert from "node:assert/strict";
import test from "node:test";
import worker from "./src/index.mjs";
import { memoryEnv, memoryKV } from "./memory-kv.mjs";
import { articles } from "../../src/content/article-copy.mjs";
import games from "../../src/content/games.json" with { type: "json" };

const site = "https://kaushrajesh.com";
const local = "http://localhost:3000";
const token = crypto.randomUUID();

function cookie(response) {
  const header = response.headers.get("Set-Cookie");
  assert.match(header, /^__Host-site_session=[\w-]{43}; Path=\/; HttpOnly; Secure; SameSite=Lax; Max-Age=\d+$/);
  return header.split(";")[0];
}

function fixture(options) {
  const env = memoryEnv({ ADMIN_SECRET: token, ADMIN_ORIGINS: site, ...options });
  let session;
  const query = async (path, { method = "GET", origin = site, auth, headers, body } = {}) => {
    if (auth === undefined && path.startsWith("/admin/")) {
      session ??= cookie(await query("/auth/recovery", { method: "POST", auth: null, body: JSON.stringify({ passphrase: token }) }));
      auth = session;
    }
    const pending = [];
    const request = new Request("https://worker.example" + path, {
      method, headers: { ...(origin && { Origin: origin }), ...(auth && { Cookie: auth }), ...headers }, body,
    });
    const response = await worker.fetch(request, env, { waitUntil: p => pending.push(p) });
    await Promise.all(pending);
    return response;
  };
  const put = (path, value) => query("/admin/" + path, {
    method: "PUT", body: JSON.stringify(value), headers: { "Content-Type": "application/json" },
  });
  return { query, put, env };
}

test("only explicit development mode admits localhost, including credentialed preflight", async () => {
  const { query } = fixture();
  const path = "/admin/session";
  for (const origin of [null, local, "https://kaushrajesh.com.example"]) {
    assert.equal((await query(path, { origin, auth: null })).status, 403);
  }
  assert.equal((await query("/auth/passkey/options", { method: "OPTIONS", origin: local })).status, 403);
  assert.equal((await query(path, { auth: null, headers: { Authorization: "Bearer " + token } })).status, 401);
  assert.equal((await fixture({ ADMIN_SECRET: "" }).query(path, { auth: null })).status, 503);
  const preflight = await fixture({ ALLOW_LOCALHOST: "true" }).query("/admin/games", { origin: local, method: "OPTIONS", auth: null });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get("Access-Control-Allow-Credentials"), "true");
  assert.equal(preflight.headers.get("Access-Control-Allow-Origin"), local);
});

test("the production defaults isolate the Console and ignore HTTP origins in either list", async () => {
  const admin = "https://admin.kaushrajesh.com";
  const { query } = fixture({ ADMIN_ORIGINS: undefined });
  assert.equal((await query("/locks")).status, 200);
  assert.equal((await query("/admin/session", { auth: null, origin: admin })).status, 401);
  assert.equal((await query("/admin/session", { auth: null })).status, 403);
  for (const flag of [undefined, "false", "true"]) {
    const app = fixture({ ALLOW_LOCALHOST: flag, ADMIN_ORIGINS: admin + "," + local, ALLOWED_ORIGINS: site + "," + local });
    for (const path of ["/locks", "/content", "/auth/session", "/admin/session"]) {
      const response = await app.query(path, { origin: local, auth: null, method: "OPTIONS" });
      assert.equal(response.status, flag === "true" ? 204 : 403);
      assert.equal(response.headers.get("Access-Control-Allow-Origin"), flag === "true" ? local : null);
    }
  }
});

test("isolated sign-in permits public gate checks and revokes only the presented session", async t => {
  const origin = "https://admin.kaushrajesh.com";
  const { query } = fixture({ ALLOWED_ORIGINS: site, ADMIN_ORIGINS: origin });
  const recover = () => query("/auth/recovery", { method: "POST", origin, body: JSON.stringify({ passphrase: token }) });
  const first = await recover();
  assert.equal(first.headers.get("Cache-Control"), "no-store");
  assert.equal(first.headers.get("Access-Control-Allow-Credentials"), "true");
  assert.match(first.headers.get("Set-Cookie"), /Max-Age=3600$/);
  assert.equal((await first.json()).token, undefined);
  const auth = cookie(first);
  const second = cookie(await recover());
  assert.deepEqual(await (await query("/auth/session", { auth })).json(), { authenticated: true });
  assert.equal((await (await query("/locks")).json()).adminOrigin, origin);
  for (const path of ["/admin/content", "/admin/logout", "/auth/passkey/options", "/auth/recovery"]) {
    assert.equal((await query(path, { method: "POST", auth })).status, 403);
  }
  assert.equal((await query("/admin/content", { origin, auth })).status, 200);
  const logout = await query("/admin/logout", { method: "POST", auth, origin });
  assert.equal(logout.status, 200);
  assert.match(logout.headers.get("Set-Cookie"), /Max-Age=0$/);
  assert.equal((await query("/admin/content", { origin, auth })).status, 401);
  assert.equal((await query("/admin/content", { origin, auth: second })).status, 200);
  const clock = Date.now();
  t.mock.method(Date, "now", () => clock + 3600000);
  assert.equal((await query("/auth/session", { auth: second })).status, 401);
});

test("fixed windows limit starts, assertions and recovery independently per connecting IP", async t => {
  const { query } = fixture();
  let clock = 120000;
  t.mock.method(Date, "now", () => clock);
  for (const [path, limit, status] of [["passkey/options", 10, 200], ["passkey/verify", 10, 400], ["recovery", 5, 401]]) {
    const attempt = (ip = "192.0.2.1") => query("/auth/" + path, {
      method: "POST", headers: { "CF-Connecting-IP": ip }, body: JSON.stringify({ passphrase: "wrong" }),
    });
    for (let i = 0; i < limit; i++) assert.equal((await attempt()).status, status);
    clock += 1000;
    const limited = await attempt();
    assert.equal(limited.status, 429);
    assert.equal(limited.headers.get("Retry-After"), String(60 - clock / 1000 % 60));
    assert.equal((await attempt("192.0.2.2")).status, status);
    clock += 60000;
    assert.equal((await attempt()).status, status);
  }
});

test("public content has request-specific CORS, and is neither cached nor stale after a save", async t => {
  const store = new Map();
  const previous = globalThis.caches;
  globalThis.caches = { default: {
    async match(url) { return store.get(url)?.clone(); },
    async put(url, res) { store.set(url, res); },
    async delete(url) { store.delete(url); },
  } };
  t.after(() => { globalThis.caches = previous; });
  const { query, put } = fixture({ ALLOW_LOCALHOST: "true" });
  const first = await query("/content", { origin: null, auth: null });
  assert.equal(first.headers.get("Cache-Control"), "no-store");
  assert.equal(first.headers.get("Access-Control-Allow-Origin"), null);
  assert.deepEqual((await first.json()).games, games.map(game => ({ ...game, coverUrl: null, audioSrc: null })));
  assert.equal((await put("locks", { routes: { world: { locked: false } } })).status, 200);
  assert.equal((await (await query("/content")).json()).locks.routes.world.locked, false);
  const second = await query("/content?extra", { origin: local });
  assert.equal(second.headers.get("Access-Control-Allow-Origin"), local);
  assert.equal(second.headers.get("Vary"), "Origin");
  assert.equal((await query("/content", { origin: "https://example.com" })).status, 403);
  const library = games.toReversed().map((game, order) => ({ ...game, order, coverUrl: null, audioSrc: null }));
  assert.equal((await put("games", library)).status, 200);
  assert.deepEqual((await (await query("/content")).json()).games, library);
  for (const summary of ["First edit.", "Second edit."]) {
    assert.equal((await put("articles/corp", { ...articles.corp, summary })).status, 200);
    const response = await query("/content");
    assert.equal(response.headers.get("Cache-Control"), "no-store");
    assert.equal((await response.json()).articles.corp.summary, summary);
  }
  assert.equal(store.size, 0);

  const upload = body => query("/admin/media/cover", { method: "PUT", body, headers: { "Content-Type": "image/png" } });
  assert.equal((await upload("old")).status, 200);
  assert.equal(await (await query("/media/cover")).text(), "old");
  assert.deepEqual([...store.keys()], ["https://worker.example/media/cover"]);
  assert.equal((await upload("new")).status, 200);
  assert.equal(await (await query("/media/cover")).text(), "new");
});

test("rejects duplicate or missing ranks, duplicate IDs, invalid media and inconsistent order", async () => {
  const { put } = fixture();
  for (const patch of [{ featuredRank: 2 }, { featuredRank: null }, { id: games[1].id },
    { coverUrl: "javascript:alert(1)" }, { order: 1 }, { ink: "blue" }]) {
    assert.equal((await put("games", [{ ...games[0], ...patch }, ...games.slice(1)])).status, 400);
  }
});

test("missing frames and damaged stored articles cannot pass for a reset", async () => {
  const { put, query, env } = fixture();
  const key = "articles/corp";
  const empty = { ...articles.corp, frames: [], links: [] };
  assert.equal((await put(key, empty)).status, 200);
  const invalid = await put(key, { ...empty, frames: undefined });
  assert.equal(invalid.status, 400);
  assert.equal(invalid.headers.get("Cache-Control"), "no-store");
  assert.equal(invalid.headers.get("Access-Control-Allow-Origin"), site);
  assert.deepEqual((await (await query("/content")).json()).articles.corp, empty);

  await env.SITE_CONTENT.put(key, JSON.stringify({ value: { ...empty, frames: [...articles.corp.frames, articles.corp.frames[0]] } }));
  for (const path of ["/content", "/admin/content"]) {
    const response = await query(path);
    assert.equal(response.status, 503);
    assert.equal(response.headers.get("Cache-Control"), "no-store");
    assert.equal(response.headers.get("Access-Control-Allow-Origin"), site);
  }
  await put(key, null);
  assert.deepEqual((await (await query("/content")).json()).articles, {});
});

test("an article's links are optional, and lead only to https:// or this site", async () => {
  const { put, query } = fixture();
  const save = links => put("articles/vinskal", { ...articles.vinskal, links });
  const link = (href, label = "Try it") => [{ label, href }];
  const accepted = [
    undefined, [], link("https://vinskal.com"), link("https://vinskal.com/#/demo"), link("/"), link("/wirt-dash/?from=work#top"),
    link("https://a.com/" + "x".repeat(486)), link("/", "x".repeat(80)), Array(10).fill(link("/links/")[0]),
  ];
  for (const links of accepted) {
    assert.equal((await save(links)).status, 200, JSON.stringify(links));
    assert.deepEqual((await (await query("/content")).json()).articles.vinskal.links, links);
  }
  const refused = [
    null, "https://a.com", {}, [null], ["https://a.com"], [{ label: "Try it" }], [{ href: "/" }], [{ ...link("/")[0], rel: "x" }],
    Array(11).fill(link("/")[0]), link("/", ""), link("/", "  "), link("/", 5), link("/", "x".repeat(81)), link("https://a.com/" + "x".repeat(487)),
    ...["", " ", 5, "javascript:alert(1)", "JavaScript:alert(1)", "data:text/html,x", "vbscript:x", "http://a.com", "http://localhost", "//evil.com",
      "/\\evil.com", "\\\\evil.com", "/\t/evil.com", "/\u0000x", "https://", "https:///evil.com", "https:evil.com", "https://a b.com", "https://a.com/\n",
      " https://a.com", "https://a.com ", "https://%", "vinskal.com", "#top", "mailto:a@b.co"].map(href => link(href)),
  ];
  for (const links of refused) assert.equal((await save(links)).status, 400, JSON.stringify(links));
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
  assert.equal((await put("articles/corp", { ...articles.corp, title: "Revised", summary: "x".repeat(800) })).status, 200);
  for (const patch of [{ frames: [...articles.corp.frames, articles.corp.frames[0]] }, { title: "" }, { summary: "x".repeat(801) }, { hero: "untrusted" }]) {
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

test("saved replacements prune only orphan uploads, preserving shared, restored and embedded media", async t => {
  const { env, query, put } = fixture();
  const coordinator = env.SITE_ACCESS.getByName("kaush");
  const kv = env.SITE_CONTENT;
  const paths = Array.from({ length: 7 }, () => "/media/" + crypto.randomUUID());
  const [cover, sound, shared, embedded, restored, foreign, replacement] = paths.map(path => "https://worker.example" + path);
  for (const path of paths) {
    const response = await query("/admin" + path, { method: "PUT", headers: { "Content-Type": "image/png" }, body: "image" });
    assert.equal(response.status, 200);
  }
  const original = structuredClone(games);
  Object.assign(original[0], { coverUrl: cover, audioSrc: sound });
  Object.assign(original[1], { coverUrl: shared, audioSrc: embedded });
  Object.assign(original[2], { coverUrl: restored, audioSrc: foreign.replace("worker.example", "other.example") });
  original[3].audioSrc = shared + "?v=2";
  await kv.put("games", JSON.stringify({ value: original }));
  assert.equal((await query("/admin" + paths[0], { method: "DELETE" })).status, 409);
  const changed = structuredClone(games);
  changed[0].coverUrl = replacement;
  changed[3].audioSrc = shared + "?v=2";
  assert.equal((await put("games", changed)).status, 200);
  await coordinator.alarm();
  assert.equal((await query(paths[0])).status, 200);
  changed[2].coverUrl = restored;
  assert.equal((await put("games", changed)).status, 200);
  assert.equal((await put("articles/corp", { ...articles.corp, summary: "Hear " + embedded })).status, 200);
  const article = await kv.get("articles/corp", { type: "json" });
  await kv.delete("articles/corp");
  const clock = Date.now();
  t.mock.method(Date, "now", () => clock + 301000);
  await coordinator.alarm();
  assert.equal((await query(paths[0])).status, 200, "a stale snapshot cannot authorize pruning");
  await kv.put("articles/corp", JSON.stringify(article));
  await coordinator.alarm();
  for (const [index, path] of paths.entries()) {
    assert.equal((await query(path)).status, index < 2 ? 404 : 200, path);
  }
  assert.equal((await query("/admin" + paths[3], { method: "DELETE" })).status, 409);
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
const digest = bytes => createHash("sha256").update(bytes).digest();
const encode = bytes => bytes.toString("base64url");

function cbor(value) {
  if (value == null) return Buffer.from([value === null ? 0xf6 : 0xf7]);
  const head = (type, n) => Buffer.from(n < 24 ? [type + n] : n < 256 ? [type + 24, n] : [type + 25, n >> 8, n & 255]);
  if (typeof value === "number") return value < 0 ? head(32, -1 - value) : head(0, value);
  if (value instanceof Map) return Buffer.concat([head(160, value.size), ...Array.from(value).flat().map(cbor)]);
  const bytes = Buffer.from(value);
  return Buffer.concat([head(typeof value === "string" ? 96 : 64, bytes.length), bytes]);
}

function device(query, rsa = false) {
  const id = randomBytes(32);
  const { privateKey, publicKey } = rsa ? generateKeyPairSync("rsa", { modulusLength: 2048 })
    : generateKeyPairSync("ec", { namedCurve: "prime256v1" });
  const part = name => Buffer.from(publicKey.export({ format: "jwk" })[name], "base64url");
  const cose = new Map(rsa ? [[1, 3], [3, -257], [-1, part("n")], [-2, part("e")]]
    : [[1, 2], [3, -7], [-1, 1], [-2, part("x")], [-3, part("y")]]);
  async function ceremony(register, {
    origin = site, rp = "kaushrajesh.com", flags = 5, count = 0, tamper, fmt = "none", userHandle,
  } = {}) {
    const base = register ? "/admin/passkeys/register/" : "/auth/passkey/";
    const post = (path, body) => query(base + path, {
      method: "POST", auth: register ? undefined : null, body: JSON.stringify(body),
    });
    const options = await (await post("options")).json();
    const { challenge } = options;
    assert.equal(Buffer.from(challenge, "base64url").length, 32);
    const client = Buffer.from(JSON.stringify({ challenge, type: register ? "webauthn.create" : "webauthn.get", origin }));
    const header = Buffer.concat([digest(rp), Buffer.from([flags | (register ? 64 : 0)]), Buffer.alloc(4)]);
    header.writeUInt32BE(count, 33);
    const response = { clientDataJSON: encode(client) };
    if (register) {
      const data = Buffer.concat([header, Buffer.alloc(17), Buffer.from([id.length]), id, cbor(cose)]);
      const attStmt = fmt === "packed" ? new Map([
        ["alg", -7], ["sig", sign("sha256", Buffer.concat([data, digest(client)]), privateKey)],
        ["x5c", null], ["ecdaaKeyId", undefined],
      ]) : new Map();
      response.attestationObject = encode(cbor(new Map([["fmt", fmt], ["attStmt", attStmt], ["authData", data]])));
      response.transports = ["internal"];
    } else {
      const signature = sign("sha256", Buffer.concat([header, digest(client)]), privateKey);
      if (tamper) signature[signature.length - 1] ^= 1;
      response.authenticatorData = encode(header);
      response.signature = encode(signature);
      response.userHandle = userHandle;
    }
    const verify = () => post("verify", { id: encode(id), type: "public-key", response, label: "  Phone  " });
    return { verify, options };
  }
  return { id: encode(id), register: args => ceremony(true, args), login: args => ceremony(false, args) };
}

test("challenges never touch KV and a failed mirror cannot undo a revocation", async t => {
  const kv = memoryKV();
  const writes = t.mock.method(kv, "put");
  const { query, env } = fixture({ SITE_CONTENT: kv });
  const key = device(query);
  const registration = await key.register();
  assert.equal(writes.mock.callCount(), 0);
  assert.equal((await registration.verify()).status, 200);
  const before = writes.mock.callCount();
  const login = await key.login();
  assert.equal(writes.mock.callCount(), before);
  const auth = cookie(await login.verify());
  writes.mock.mockImplementation(async () => { throw new Error("KV unavailable"); });
  assert.equal((await query("/admin/passkeys/" + key.id, { method: "DELETE", auth })).status, 200);
  assert.equal((await query("/auth/session", { auth })).status, 401);
  writes.mock.restore();
  await env.SITE_ACCESS.getByName("kaush").alarm();
  assert.deepEqual(await kv.get("passkeys", { type: "json" }), []);
});

test("a fresh coordinator imports existing keys, epoch and ten saved routes without rewriting KV", async t => {
  const kv = memoryKV();
  let app = fixture({ SITE_CONTENT: kv });
  const key = device((...args) => app.query(...args));
  assert.equal((await (await key.register()).verify()).status, 200);
  const credentials = await kv.get("passkeys", { type: "json" });
  const routes = Object.fromEntries([...Object.keys(articles).slice(0, 9), "archived"]
    .map(slug => ["project:" + slug, { locked: true, note: slug }]));
  await kv.put("locks", JSON.stringify({ updatedAt: "2026-01-01", routes }));
  await kv.put("auth_epoch", "42");
  app = fixture({ SITE_CONTENT: kv });
  const storage = app.env.SITE_ACCESS.getByName("kaush").storage;
  const writes = t.mock.method(kv, "put");
  const miss = t.mock.method(kv, "get", async () => null);
  assert.equal((await app.query("/locks")).status, 503);
  assert.equal(await storage.get("passkeys"), undefined);
  miss.mock.restore();
  const read = async () => (await (await app.query("/locks")).json()).routes;
  const before = await read();
  assert.deepEqual(await storage.get("passkeys"), credentials);
  for (const [name, route] of Object.entries(routes)) assert.deepEqual(before[name], { ...before[name], ...route });
  const pending = await key.login({ count: 1 });
  assert.equal(await storage.get("auth_epoch"), 42);
  assert.equal((await storage.get("challenges"))[0].challenge, pending.options.challenge);
  const auth = cookie(await pending.verify());
  assert.deepEqual(await storage.get("challenges"), []);
  assert.equal(writes.mock.callCount(), 0);
  await kv.put("passkeys", "[]");
  await kv.put("auth_epoch", "0");
  await kv.put("locks", JSON.stringify({ routes: {} }));
  assert.equal((await app.query("/auth/session", { auth })).status, 200);
  assert.deepEqual(await read(), before);
  assert.equal((await app.put("locks", { routes: { about: { locked: true } } })).status, 200);
  assert.deepEqual(await read(), { ...before, about: { ...before.about, locked: true } });
  assert.equal((await app.query("/admin/logout", { method: "POST", auth })).status, 200);
  assert.equal((await app.query("/auth/session", { auth })).status, 401);
  assert.equal((await app.query("/admin/session")).status, 200);
  assert.equal((await (await key.login({ count: 2 })).verify()).status, 200);
});

test("a full challenge store preserves outstanding challenges and reclaims expired slots", async t => {
  const { query } = fixture();
  const key = device(query);
  await (await key.register()).verify();
  let clock = Date.now();
  t.mock.method(Date, "now", () => clock);
  const pending = await key.login();
  const start = ip => query("/auth/passkey/options", { method: "POST", headers: { "CF-Connecting-IP": "192.0.2." + ip } });
  for (let i = 1; i < 128; i++) assert.equal((await start(i)).status, 200);
  const full = await start(128);
  assert.equal(full.status, 429);
  assert.equal(full.headers.get("Retry-After"), "300");
  assert.equal((await pending.verify()).status, 200);
  assert.equal((await start(128)).status, 200);
  clock += 300000;
  assert.equal((await start(128)).status, 200);
});

test("packed attestation and an empty assertion user handle work together", async () => {
  const key = device(fixture().query);
  const registration = await key.register({ fmt: "packed" });
  assert.equal((await registration.verify()).status, 200);
  const login = await key.login({ userHandle: "" });
  assert.equal((await login.verify()).status, 200);
});

for (const algorithm of ["ES256", "RS256"]) {
  test(algorithm + " enrollment, single-use assertion, shared admin session and revocation", async () => {
    const { query } = fixture();
    const key = device(query, algorithm === "RS256");
    const registration = await key.register();
    assert.equal(registration.options.rp.id, "kaushrajesh.com");
    assert.equal((await registration.verify()).status, 200);
    assert.equal((await registration.verify()).status, 400);
    const login = await key.login({ count: 1 });
    assert.deepEqual(login.options.allowCredentials, [{ type: "public-key", id: key.id, transports: ["internal"] }]);
    const [ok, replay] = await Promise.all([login.verify(), login.verify()]);
    assert.equal(ok.status, 200);
    assert.equal(replay.status, 400);
    const auth = cookie(ok);
    assert.match(ok.headers.get("Set-Cookie"), /Max-Age=604800$/);
    assert.equal((await ok.json()).token, undefined);
    for (const path of ["/admin/session", "/admin/content", "/admin/locks", "/auth/session"]) {
      const result = await query(path, { auth });
      assert.equal(result.status, 200, path);
      if (path === "/auth/session") assert.equal((await result.json()).credentialId, key.id);
    }
    assert.equal((await query("/admin/locks", { method: "PUT", auth, body: JSON.stringify({ routes: { about: { locked: true } } }) })).status, 200);
    assert.equal((await query("/auth/session", { auth: auth + "x" })).status, 401);
    const path = "/admin/passkeys/" + key.id;
    const renamed = await query(path, { auth, method: "PATCH", body: JSON.stringify({ label: "  Tablet " }) });
    assert.equal((await renamed.json()).passkeys[0].label, "Tablet");
    for (const count of [0, 1]) assert.equal((await (await key.login({ count })).verify()).status, 400);
    assert.equal((await query("/admin/sessions/revoke-all", { method: "POST", auth })).status, 200);
    assert.equal((await query("/admin/content", { auth })).status, 401);
    const fresh = cookie(await (await key.login({ count: 2 })).verify());
    const pending = await key.login({ count: 3 });
    assert.equal((await query(path, { method: "DELETE", auth: fresh })).status, 200);
    assert.equal((await pending.verify()).status, 400);
    assert.equal((await query("/auth/session", { auth: fresh })).status, 401);
  });
}

test("enrollment and assertion bind the browser, relying party, user verification and challenge lifetime", async t => {
  const { query } = fixture();
  assert.equal((await query("/admin/passkeys/register/options", { method: "POST", auth: null })).status, 401);
  assert.equal((await query("/auth/passkey/options", { method: "POST", origin: "https://example.com" })).status, 403);
  assert.deepEqual(await (await query("/auth/passkey/options", { method: "POST", auth: null })).json(), { hasPasskeys: false });
  const key = device(query);
  const invalid = [{ origin: local }, { rp: "example.com" }, { flags: 1 }, { flags: 4 }];
  for (const args of invalid) assert.equal((await (await key.register(args)).verify()).status, 400);
  assert.equal((await (await key.register()).verify()).status, 200);
  for (const args of [...invalid, { tamper: true }]) assert.equal((await (await key.login(args)).verify()).status, 400);
  const login = await key.login();
  const session = cookie(await login.verify());
  const stale = await key.login();
  const clock = Date.now();
  t.mock.method(Date, "now", () => clock + 301000);
  assert.equal((await stale.verify()).status, 400);
  Date.now.mock.mockImplementation(() => clock + 7 * 86400000);
  assert.equal((await query("/auth/session", { auth: session })).status, 401);
});

test("locks default to World, Cyberworlds and Fuh You Dev Tycoon, validate known pages and merge individual updates", async () => {
  const { query, put } = fixture();
  const read = () => query("/locks", { auth: null, origin: null });
  const initial = await read();
  assert.equal(initial.headers.get("Cache-Control"), "no-store");
  const { routes } = await initial.json();
  assert.deepEqual(Object.keys(routes).filter(key => routes[key].locked), ["world", "project:cyberworlds", "project:fuhdev"]);
  assert.equal(routes["project:cyberworlds"].note, "Locked while rebuilding in Unreal Engine 5.");
  assert.equal(routes["project:fuhdev"].note, "Locked until Dev looks up from his phone.");
  const save = routes => put("locks", { routes });
  for (const bad of [
    { "project:missing": { locked: true } }, { world: { locked: 1 } }, { links: { locked: true, note: "x".repeat(161) } }, { world: {} },
    { "project:corp": { showOnHome: "no" } }, { "project:corp": { showInNav: false } }, { links: { showOnHome: false } }, { links: { owner: true } },
    { "project:corp": { unwritten: "yes" } }, { about: { unwritten: true } },
  ]) {
    assert.equal((await save(bad)).status, 400);
  }
  assert.equal((await save({ "project:corp": { locked: true, note: "  Draft  " } })).status, 200);
  await save({ world: { locked: false }, "project:cyberworlds": { locked: false } });
  const saved = await (await read()).json();
  assert.equal(saved.routes.world.locked, false);
  assert.equal(saved.routes["project:cyberworlds"].locked, false);
  assert.deepEqual(saved.routes["project:corp"], { locked: true, note: "Draft", showOnHome: true, showInProjects: true, unwritten: false });
});

test("each list of projects keeps its own order beside the locks, and an empty one is the default again", async () => {
  const { env, query, put } = fixture();
  const read = async () => (await query("/locks", { auth: null, origin: null })).json();
  const before = await read();
  assert.deepEqual(before.order, { home: [], work: [] });
  // Only some of the projects is enough. The site puts the rest after them.
  const saved = await put("locks", { order: { home: ["kslop", "corp"] } });
  assert.equal(saved.status, 200);
  assert.deepEqual((await saved.json()).order, { home: ["kslop", "corp"], work: [] });
  assert.equal((await put("locks", { routes: { about: { locked: true } }, order: { work: ["seoulwalk"] } })).status, 200);
  assert.equal((await put("locks", { routes: { links: { locked: true } } })).status, 200);
  const { order, routes } = await read();
  assert.deepEqual(order, { home: ["kslop", "corp"], work: ["seoulwalk"] });
  assert.deepEqual(routes, { ...before.routes, about: { ...before.routes.about, locked: true }, links: { ...before.routes.links, locked: true } });
  assert.deepEqual((await env.SITE_CONTENT.get("locks", { type: "json" })).order, order);
  assert.deepEqual((await (await query("/admin/locks")).json()).order, order);
  assert.equal((await put("locks", { order: { home: [] } })).status, 200);
  assert.deepEqual((await read()).order, { home: [], work: ["seoulwalk"] });
});

test("an order with an unknown or repeated project or an unknown list is refused, and nothing beside it is saved", async () => {
  const { query, put } = fixture();
  const read = async () => (await query("/locks", { auth: null, origin: null })).json();
  await put("locks", { order: { home: ["corp"], work: ["kslop"] } });
  const before = await read();
  for (const order of [
    { home: ["missing"] }, { home: ["about"] }, { home: ["project:corp"] }, { home: ["toString"] }, { home: ["corp", "corp"] }, { home: [["corp"]] },
    { home: "corp" }, { home: null }, { nav: ["corp"] }, { home: ["kslop"], work: ["missing"] }, {}, [], null, "corp",
  ]) {
    assert.equal((await put("locks", { order })).status, 400, JSON.stringify(order));
  }
  for (const body of [null, 5, {}, { routes: {} }, { routes: { about: { locked: true } }, order: { home: ["missing"] } }, { routes: { missing: {} }, order: { home: ["kslop"] } }]) {
    assert.equal((await put("locks", body)).status, 400, JSON.stringify(body));
  }
  assert.deepEqual(await read(), before);
});

test("locks saved before the lists had an order read with the default one, and an order for a project this build lacks is kept", async () => {
  const { env, query, put } = fixture();
  const routes = { about: { locked: true, note: "Soon" }, "project:later": { locked: false, note: "" } };
  await env.SITE_CONTENT.put("locks", JSON.stringify({ updatedAt: "2026-12-25T00:00:00.000Z", routes, order: { home: ["later", "corp"] } }));
  const read = async () => (await query("/locks", { auth: null, origin: null })).json();
  assert.deepEqual((await read()).order, { home: ["later", "corp"], work: [] });
  assert.equal((await put("locks", { routes: { about: { locked: false } } })).status, 200);
  assert.deepEqual((await read()).order, { home: ["later", "corp"], work: [] });
  const older = fixture();
  await older.env.SITE_CONTENT.put("locks", JSON.stringify({ updatedAt: "2026-12-25T00:00:00.000Z", routes }));
  assert.deepEqual((await (await older.query("/locks", { auth: null, origin: null })).json()).order, { home: [], work: [] });
});

test("every page is listed by default except Fuh You Dev Tycoon, and a change to one setting leaves the others", async () => {
  const { query, put } = fixture();
  const read = async () => (await (await query("/locks", { auth: null, origin: null })).json()).routes;
  const routes = await read();
  assert.deepEqual(routes["project:fuhdev"], { locked: true, note: "Locked until Dev looks up from his phone.", showOnHome: false, showInProjects: false, unwritten: true });
  assert.deepEqual(routes["project:kslop"], { locked: false, note: "", showOnHome: true, showInProjects: true, unwritten: false });
  assert.deepEqual(routes.about, { locked: false, note: "", showInNav: true });
  assert.deepEqual(Object.keys(routes).filter(key => routes[key].showOnHome === false || routes[key].showInProjects === false), ["project:fuhdev"]);

  assert.equal((await put("locks", { routes: { "project:fuhdev": { showInProjects: true }, about: { showInNav: false } } })).status, 200);
  const changed = await read();
  assert.deepEqual(changed["project:fuhdev"], { ...routes["project:fuhdev"], showInProjects: true });
  assert.deepEqual(changed.about, { locked: false, note: "", showInNav: false });
  assert.equal((await put("locks", { routes: { "project:fuhdev": { locked: false } } })).status, 200);
  assert.deepEqual((await read())["project:fuhdev"], { ...changed["project:fuhdev"], locked: false });
});

test("locks saved before pages could be hidden keep their lock and take the new settings' defaults", async () => {
  const env = memoryEnv();
  await env.SITE_CONTENT.put("locks", JSON.stringify({ updatedAt: "2026-12-25T00:00:00.000Z",
    routes: { about: { locked: true, note: "Soon" }, "project:fuhdev": { locked: false, note: "" } } }));
  const { routes } = await (await worker.fetch(new Request("https://api.test/locks"), env)).json();
  assert.deepEqual(routes.about, { locked: true, note: "Soon", showInNav: true });
  assert.deepEqual(routes["project:fuhdev"], { locked: false, note: "", showOnHome: false, showInProjects: false, unwritten: true });
});

test("a project is marked unwritten without touching what was saved before the setting existed", async () => {
  const { env, query, put } = fixture();
  const before = { updatedAt: "2026-12-26T12:13:23.055Z", routes: {
    projects: { locked: false, note: "", showInNav: false },
    "project:corp": { locked: true, note: "Soon", showOnHome: true, showInProjects: false },
    "project:wirt-dash": { locked: true, note: "", showOnHome: true, showInProjects: true },
  } };
  await env.SITE_CONTENT.put("locks", JSON.stringify(before));
  const read = async () => (await (await query("/locks", { auth: null, origin: null })).json()).routes;
  const routes = await read();
  assert.deepEqual(Object.keys(routes).filter(key => routes[key].unwritten), ["project:wirt-dash", "project:fuhdev"]);
  for (const [route, saved] of Object.entries(before.routes)) {
    assert.deepEqual(routes[route], { ...routes[route], ...saved });
  }
  assert.equal((await put("locks", { routes: { "project:corp": { unwritten: true }, "project:wirt-dash": { unwritten: false } } })).status, 200);
  assert.deepEqual(await read(), { ...routes,
    "project:corp": { ...routes["project:corp"], unwritten: true }, "project:wirt-dash": { ...routes["project:wirt-dash"], unwritten: false } });
});

test("JSON and media types are case insensitive and allow whitespace around parameters", async () => {
  const { query } = fixture();
  const save = await query("/admin/games", {
    method: "PUT", headers: { "Content-Type": "Application/JSON ; charset=UTF-8" }, body: JSON.stringify(games),
  });
  assert.equal(save.status, 200);
  const upload = await query("/admin/media/clip", {
    method: "PUT", headers: { "Content-Type": "Audio/MPEG ; name=clip" }, body: "music",
  });
  assert.equal(upload.status, 200);
  assert.equal((await query("/media/clip")).headers.get("Content-Type"), "audio/mpeg");
});

test("a range can only resume the same upload, including from cache", async t => {
  const store = new Map();
  const previous = globalThis.caches;
  globalThis.caches = { default: {
    async match(url) { return store.get(url)?.clone(); },
    async put(url, res) { store.set(url, res); },
    async delete(url) { store.delete(url); },
  } };
  t.after(() => { globalThis.caches = previous; });
  const { query } = fixture();
  const upload = body => query("/admin/media/clip", { method: "PUT", headers: { "Content-Type": "audio/ogg" }, body });
  await upload("1234");
  const read = headers => query("/media/clip?view", { headers });
  const etag = (await read()).headers.get("ETag");
  assert.ok(etag);
  const unchanged = await read({ "If-None-Match": "W/" + etag });
  assert.equal(unchanged.status, 304);
  assert.equal(unchanged.body, null);
  const resume = () => read({ Range: "Bytes=2-", "If-Range": etag });
  assert.equal(await (await resume()).text(), "34");
  await upload("5678");
  const changed = await resume();
  assert.equal(changed.status, 200);
  assert.notEqual(changed.headers.get("ETag"), etag);
  assert.equal(await changed.text(), "5678");
  await query("/admin/media/clip", { method: "DELETE" });
  assert.equal((await read()).status, 404);
});

test("damaged storage cannot silently reset a lock or become part of a later save", async () => {
  for (const record of [
    { routes: [] }, { routes: { world: null } }, { routes: { about: { locked: "false", note: 1 } } },
    { routes: {}, order: { home: "corp" } }, { routes: {}, updatedAt: "invalid" },
  ]) {
    const { env, query, put } = fixture();
    await env.SITE_CONTENT.put("locks", JSON.stringify(record));
    assert.equal((await query("/locks")).status, 503);
    assert.equal((await put("locks", { routes: { about: { locked: true } } })).status, 503);
    assert.deepEqual(await env.SITE_CONTENT.get("locks", { type: "json" }), record);
    await env.SITE_CONTENT.put("locks", JSON.stringify({ routes: { world: { locked: true, note: "Saved" } } }));
    assert.equal((await (await query("/locks")).json()).routes.world.note, "Saved");
  }
});

test("invalid order maps refuse the entire update", async () => {
  const { put, query } = fixture();
  const routes = { about: { locked: true } };
  assert.equal((await put("locks", { routes, order: [] })).status, 400);
  assert.equal((await (await query("/locks")).json()).routes.about.locked, false);
});

test("a damaged library or rack cannot be exported as a default or unusable snapshot", async () => {
  for (const [key, record] of [
    ["games", { value: [] }], ["games", {}], ["playlists", { value: null }],
    ["playlists", { value: { pinned: ["abc"], hidden: ["abc"], order: [] } }],
    ["games", { value: games, updatedAt: {} }],
  ]) {
    const { env, query } = fixture();
    await env.SITE_CONTENT.put(key, JSON.stringify(record));
    for (const path of ["/content", "/admin/content"]) assert.equal((await query(path)).status, 503, key);
  }
});

test("a public lock read never forwards a write method to the coordinator", async () => {
  const { query } = fixture();
  assert.equal((await query("/locks", { method: "POST", origin: null })).status, 405);
});

test("a dispatch failure is bounded and discards the upstream body", async t => {
  const { query } = fixture({ GITHUB_PUBLISH_TOKEN: token });
  let cancelled = false;
  const mock = t.mock.method(globalThis, "fetch", async () =>
    new Response(new ReadableStream({ cancel() { cancelled = true; } }), { status: 503 }));
  const response = await query("/admin/publish", { method: "POST" });
  assert.equal(response.status, 502);
  assert.ok(mock.mock.calls[0].arguments[1].signal instanceof AbortSignal);
  assert.equal(mock.mock.calls[0].arguments[1].redirect, "error");
  assert.equal(cancelled, true);
});

test("registration options expire with the session that requested them", async () => {
  const { query } = fixture();
  const recover = async () => cookie(await query("/auth/recovery", { method: "POST", body: JSON.stringify({ passphrase: token }) }));
  let auth = await recover();
  const key = device((path, options) => query(path, { ...options, auth }));
  const pending = await key.register();
  await query("/admin/logout", { method: "POST", auth });
  auth = await recover();
  assert.equal((await pending.verify()).status, 400);
  assert.equal((await (await key.register()).verify()).status, 200);
});

test("a credential with an empty raw ID is not a matching browser response", async () => {
  const { query } = fixture();
  const key = device((path, options) => {
    if (path.endsWith("/verify")) options.body = JSON.stringify({ ...JSON.parse(options.body), rawId: "" });
    return query(path, options);
  });
  assert.equal((await (await key.register()).verify()).status, 400);
});

test("bad access imports can be repaired in KV before the first successful read", async () => {
  for (const [key, bad, good] of [["passkeys", [null], []], ["auth_epoch", "1", 1]]) {
    const { env, query } = fixture();
    await env.SITE_CONTENT.put(key, JSON.stringify(bad));
    const recover = () => query("/auth/recovery", { method: "POST", body: JSON.stringify({ passphrase: token }) });
    assert.equal((await recover()).status, 503);
    await env.SITE_CONTENT.put(key, JSON.stringify(good));
    assert.equal((await recover()).status, 200);
  }
});

test("content reports the committed locks while their mirror is unavailable", async t => {
  const { query, env, put } = fixture();
  t.mock.method(env.SITE_CONTENT, "put", async () => { throw new Error("Unavailable"); });
  const saved = await (await put("locks", { routes: { about: { locked: true } } })).json();
  for (const path of ["/content", "/admin/content"]) {
    const data = await (await query(path)).json();
    assert.deepEqual(data.locks, saved);
    assert.equal(data.updatedAt, saved.updatedAt);
  }
});

test("a slow cache fill cannot resurrect a replaced upload", async t => {
  const started = Promise.withResolvers(), release = Promise.withResolvers();
  const previous = globalThis.caches;
  let cached;
  globalThis.caches = { default: {
    async match() { return cached?.clone(); },
    async put(url, res) { started.resolve(); await release.promise; cached = res; },
    async delete() { cached = undefined; },
  } };
  t.after(() => { globalThis.caches = previous; });
  const { query } = fixture();
  const upload = body => query("/admin/media/clip", { method: "PUT", headers: { "Content-Type": "audio/ogg" }, body });
  await upload("old");
  const read = query("/media/clip");
  await started.promise;
  await upload("new");
  release.resolve();
  await read;
  assert.equal(await (await query("/media/clip")).text(), "new");
});

test("stored media requires a supported type and byte count, including older unversioned files", async () => {
  const { env, query } = fixture();
  for (const metadata of [{ type: "text/plain", size: 5 }, { type: "image/png", size: -1 }]) {
    await env.SITE_CONTENT.put("media/old", "image", { metadata });
    assert.equal((await query("/media/old")).status, 503);
  }
  await env.SITE_CONTENT.put("media/old", "image", { metadata: { type: "image/png", size: 5 } });
  assert.equal(await (await query("/media/old")).text(), "image");
});

test("a session record missing its key cannot match an absent cookie", async () => {
  const { query, env } = fixture();
  const storage = env.SITE_ACCESS.getByName("kaush").storage;
  await query("/admin/session");
  const [session] = await storage.get("sessions");
  delete session.key;
  await storage.put("sessions", [session]);
  assert.equal((await query("/admin/session", { auth: null })).status, 401);
});

test("only usable passkey records are copied from KV into durable storage", async () => {
  const { query, env } = fixture();
  assert.ok((await (await device(query).register()).verify()).ok);
  const kv = env.SITE_CONTENT;
  const [key] = await kv.get("passkeys", { type: "json" });
  const fresh = fixture({ SITE_CONTENT: kv });
  for (const bad of [[key, key], [{ ...key, jwk: {} }], [{ ...key, createdAt: "bad" }], [{ ...key, transports: "usb" }]]) {
    await kv.put("passkeys", JSON.stringify(bad));
    assert.equal((await fresh.query("/locks")).status, 503);
    assert.equal(await fresh.env.SITE_ACCESS.getByName("kaush").storage.get("passkeys"), undefined);
  }
  await kv.put("passkeys", JSON.stringify([key]));
  assert.equal((await (await fresh.query("/locks")).json()).hasPasskeys, true);
});

test("public read routes expose strong ETags, 304 revalidation, HEAD and hardened headers", async () => {
  const admin = "https://admin.kaushrajesh.com";
  const { query } = fixture({ ALLOWED_ORIGINS: site, ADMIN_ORIGINS: admin });
  const auth = cookie(await query("/auth/recovery", {
    method: "POST", origin: admin, auth: null, body: JSON.stringify({ passphrase: token }),
  }));

  const locksSite = await query("/locks", { origin: site });
  const locksAdmin = await query("/locks", { origin: admin });
  assert.equal(locksSite.status, 200);
  assert.equal(locksSite.headers.get("Cache-Control"), "no-store");
  assert.equal(locksSite.headers.get("X-Content-Type-Options"), "nosniff");
  assert.equal(locksSite.headers.get("Referrer-Policy"), "no-referrer");
  const siteTag = locksSite.headers.get("ETag");
  const adminTag = locksAdmin.headers.get("ETag");
  assert.ok(siteTag && adminTag);
  assert.notEqual(siteTag, adminTag);

  const locks304 = await query("/locks", { origin: site, headers: { "If-None-Match": siteTag } });
  assert.equal(locks304.status, 304);
  assert.equal(locks304.body, null);
  assert.equal(locks304.headers.get("ETag"), siteTag);

  const locksHead = await query("/locks", { method: "HEAD", origin: site });
  assert.equal(locksHead.status, 200);
  assert.equal(locksHead.body, null);
  assert.equal(locksHead.headers.get("ETag"), siteTag);
  assert.ok(Number(locksHead.headers.get("Content-Length")) > 0);

  const content = await query("/content", { origin: site });
  const contentTag = content.headers.get("ETag");
  assert.ok(contentTag);
  assert.equal((await query("/content", { origin: site, headers: { "If-None-Match": contentTag } })).status, 304);
  const contentHead = await query("/content", { method: "HEAD", origin: site });
  assert.equal(contentHead.status, 200);
  assert.equal(contentHead.body, null);
  assert.equal(contentHead.headers.get("ETag"), contentTag);

  assert.equal((await query("/admin/media/ping", {
    method: "PUT", origin: admin, auth, body: "hello", headers: { "Content-Type": "image/png" },
  })).status, 200);
  const mediaHead = await query("/media/ping", { method: "HEAD", origin: site });
  assert.equal(mediaHead.status, 200);
  assert.equal(mediaHead.body, null);
  assert.equal(mediaHead.headers.get("Content-Length"), "5");
  assert.equal(mediaHead.headers.get("Cache-Control"), "public, max-age=300, stale-while-revalidate=60");

  const preflight = await query("/content", { method: "OPTIONS", origin: site });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get("Access-Control-Max-Age"), "86400");

  const methodNotAllowed = await query("/content", { method: "POST", origin: site });
  assert.equal(methodNotAllowed.status, 405);
  assert.equal(methodNotAllowed.headers.get("Allow"), "GET, HEAD");

  const badUrl = await worker.fetch({ url: "://bad", method: "GET", headers: new Headers() }, fixture().env);
  assert.equal(badUrl.status, 400);
  assert.equal(badUrl.headers.get("X-Content-Type-Options"), "nosniff");

  assert.equal((await query("/admin/locks", {
    method: "PUT", origin: admin, auth, body: JSON.stringify({ routes: { about: { locked: true } } }),
    headers: { "Content-Type": "application/json" },
  })).status, 200);
  const refreshed = await query("/locks", { origin: site, headers: { "If-None-Match": siteTag } });
  assert.equal(refreshed.status, 200);
  assert.notEqual(refreshed.headers.get("ETag"), siteTag);
});

test("rejects unknown lock keys, invalid expected types, and oversized control bodies with 413", async () => {
  const { query, put } = fixture();
  assert.equal((await put("locks", { routes: { about: { locked: true } }, unexpected: true })).status, 400);
  assert.equal((await put("locks", { routes: { about: { locked: true } }, expected: 42 })).status, 400);
  const huge = JSON.stringify({ routes: { about: { locked: true, note: "x".repeat(70 * 1024) } } });
  assert.equal((await query("/admin/locks", {
    method: "PUT", body: huge, headers: { "Content-Type": "application/json" },
  })).status, 413);
  assert.equal((await query("/auth/recovery", {
    method: "POST", auth: null, body: JSON.stringify({ passphrase: "x".repeat(70 * 1024) }),
  })).status, 413);
});

test("parallelizes /content reads, handles omitted ctx, invalidates media synchronously, normalizes origins and cleans 304/413", async t => {
  const store = new Map();
  const previous = globalThis.caches;
  globalThis.caches = {
    default: {
      async match(key) { return store.get(key)?.clone(); },
      async put(key, res) { store.set(key, res.clone()); },
      async delete(key) { store.delete(key); },
    },
  };
  t.after(() => { globalThis.caches = previous; });

  const { env, query } = fixture({
    ALLOWED_ORIGINS: " https://kaushrajesh.com/ , https://bad.example/path , https:// ",
    ADMIN_ORIGINS: "https://admin.kaushrajesh.com/",
  });
  assert.equal((await query("/locks", { origin: site })).status, 200);
  assert.equal((await query("/locks", { origin: "https://bad.example" })).status, 403);
  const auth = cookie(await query("/auth/recovery", {
    method: "POST", origin: "https://admin.kaushrajesh.com", auth: null, body: JSON.stringify({ passphrase: token }),
  }));

  const putNoCtx = await worker.fetch(new Request("https://worker.example/admin/media/sync", {
    method: "PUT",
    headers: { Origin: "https://admin.kaushrajesh.com", Cookie: auth, "Content-Type": "image/png" },
    body: "v1",
  }), env);
  assert.equal(putNoCtx.status, 200);

  const first = await worker.fetch(new Request("https://worker.example/media/sync", {
    headers: { Origin: site },
  }), env);
  assert.equal(first.status, 200);
  assert.equal(await first.text(), "v1");
  const etag = first.headers.get("ETag");

  const revalidated = await worker.fetch(new Request("https://worker.example/media/sync", {
    headers: { Origin: site, "If-None-Match": etag },
  }), env);
  assert.equal(revalidated.status, 304);
  assert.equal(revalidated.body, null);
  assert.equal(revalidated.headers.get("Content-Length"), null);

  const replace = await worker.fetch(new Request("https://worker.example/admin/media/sync", {
    method: "PUT",
    headers: { Origin: "https://admin.kaushrajesh.com", Cookie: auth, "Content-Type": "image/png" },
    body: "v2",
  }), env);
  assert.equal(replace.status, 200);
  assert.equal(store.has("https://worker.example/media/sync"), false);
  const afterReplace = await worker.fetch(new Request("https://worker.example/media/sync", {
    headers: { Origin: site },
  }), env);
  assert.equal(await afterReplace.text(), "v2");

  const locksGate = Promise.withResolvers();
  const stub = env.SITE_ACCESS.getByName("kaush");
  const origFetch = stub.fetch.bind(stub);
  let kvStartedBeforeLocksResolved = false;
  let locksResolved = false;
  t.mock.method(stub, "fetch", async req => {
    if (new URL(req.url).pathname === "/locks") {
      await locksGate.promise;
      locksResolved = true;
    }
    return origFetch(req);
  });
  const origGet = env.SITE_CONTENT.get.bind(env.SITE_CONTENT);
  t.mock.method(env.SITE_CONTENT, "get", (keys, opts) => {
    if (Array.isArray(keys) && keys.includes("games") && !locksResolved) {
      kvStartedBeforeLocksResolved = true;
      locksGate.resolve();
    }
    return origGet(keys, opts);
  });
  const parallel = await query("/content", { origin: site });
  assert.equal(parallel.status, 200);
  assert.equal(kvStartedBeforeLocksResolved, true);

  let cancelled = false;
  const stream = new ReadableStream({
    pull() {},
    cancel() { cancelled = true; },
  });
  const oversized = new Request("https://worker.example/admin/media/huge", {
    method: "PUT",
    headers: {
      Origin: "https://admin.kaushrajesh.com",
      Cookie: auth,
      "Content-Type": "image/png",
      "Content-Length": String(6 * 1024 * 1024),
    },
    body: stream,
    duplex: "half",
  });
  const rejected = await worker.fetch(oversized, env);
  assert.equal(rejected.status, 413);
  assert.equal(cancelled, true);
});
