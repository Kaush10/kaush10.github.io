import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";
import { articles } from "../src/content/article-copy.mjs";
import * as articleLimits from "../src/content/article-limits.mjs";
import * as articleLinks from "../src/content/article-links.mjs";
import { lockedByDefault, routeDefaults } from "../src/content/locks.mjs";
import { valid, validOrder } from "../workers/site-admin/src/validation.mjs";
import worker from "../workers/site-admin/src/index.mjs";
import { memoryEnv } from "../workers/site-admin/memory-kv.mjs";

const site = "https://kaushrajesh.com";
const admin = "https://admin.kaushrajesh.com";
const siteApi = "https://api.kaushrajesh.com";

function client(env, jar, origin) {
  const document = new EventTarget();
  const window = new EventTarget();
  const stored = new Map(["paper.admin.token", "world.studio", "site.passkey"].map(key => [key, "old"]));
  const storage = { removeItem: key => stored.delete(key), setItem: (key, value) => stored.set(key, value) };
  window.localStorage = window.sessionStorage = storage;
  const requests = [];
  async function fetch(url, init) {
    const request = new Request(url, init);
    requests.push(request.clone());
    request.headers.set("Origin", origin);
    if (init.credentials === "include" && jar.cookie) request.headers.set("Cookie", jar.cookie);
    const response = await worker.fetch(request, env);
    const cookie = response.headers.get("Set-Cookie");
    if (cookie && init.credentials === "include") jar.cookie = cookie.split(";")[0];
    return response;
  }

  const modules = { "@/content/article-copy.mjs": { articles }, "@/content/article-limits.mjs": articleLimits, "@/content/article-links.mjs": articleLinks, "@/content/locks.mjs": { lockedByDefault, routeDefaults }, "./site-api": { siteApi }, "@/lib/site-api": { siteApi }, "./world-data": { siteApi }, "@/lib/world-data": { siteApi } };
  function load(file) {
    const source = readFileSync(new URL("../src/" + file, import.meta.url), "utf8");
    const { outputText } = ts.transpileModule(source, {
      fileName: file, compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
    });
    const exports = {};
    new Function("exports", "require", "window", "document", "fetch", "localStorage", "sessionStorage", outputText)(
      exports, id => modules[id], window, document, fetch, storage, storage);
    return exports;
  }
  modules["./world-data"].parseWorldContent = modules["@/lib/world-data"].parseWorldContent = load("lib/world-data.ts").parseWorldContent;
  const api = modules["@/lib/site-auth"] = load("lib/site-auth.ts");
  const { watchAccess } = load("components/auth/PasskeyLockGate.tsx");
  modules["../../../workers/site-admin/src/validation.mjs"] = { valid, validOrder };
  modules["./article-diff"] = load("components/admin/article-diff.ts");
  modules["./format"] = load("components/admin/format.ts");
  return { api, watchAccess, stored, requests, document, diff: modules["./article-diff"], format: modules["./format"], backup: load("components/admin/backup.ts") };
}

test("every repository article is valid unchanged, edited and reset", async () => {
  const env = memoryEnv();
  const { api } = client(env, {}, admin);
  await api.signIn(env.ADMIN_SECRET);
  for (const [slug, base] of Object.entries(articles)) {
    const key = "articles/" + slug;
    assert.ok(valid(key, base), slug);
    for (const copy of [base, { ...base, summary: "Edited summary" }, null]) {
      await api.send("/admin/" + key, copy, "PUT");
      const content = await api.request("/admin/content");
      assert.deepEqual(content.articles[slug], copy ?? undefined, slug);
    }
  }
});

test("recovery removes old credentials and sends the passphrase only for the exchange", async () => {
  const env = memoryEnv();
  const { api, stored, requests } = client(env, {}, admin);
  assert.equal(stored.size, 0);
  await assert.rejects(api.signIn("wrong"), /passphrase/);
  const session = await api.signIn(env.ADMIN_SECRET);
  assert.equal(session.method, "secret");
  assert.equal(session.token, undefined);
  await api.request("/admin/content");
  await api.logout();
  await assert.rejects(api.verifySession(), api.SignedOut);
  assert.equal(stored.size, 0);
  assert.deepEqual(requests.map(req => new URL(req.url).pathname), [
    "/auth/recovery", "/auth/recovery", "/admin/session", "/admin/content", "/admin/logout", "/admin/session",
  ]);
  for (const request of requests) {
    assert.equal(request.credentials, "include");
    assert.equal(request.headers.has("Authorization"), false);
    assert.equal(request.redirect, "error");
    if (!request.url.endsWith("/auth/recovery")) assert.ok(!(await request.text()).includes(env.ADMIN_SECRET));
  }
});

test("returning to a locked page checks the cookie after sign-in and revocation in another tab", async t => {
  const env = memoryEnv();
  const jar = {};
  const consoleTab = client(env, jar, admin);
  const page = client(env, jar, site);
  let next = Promise.withResolvers();
  const stop = page.watchAccess("world", state => next.resolve(state));
  t.after(stop);
  assert.equal((await next.promise).adminOrigin, admin);
  const visible = () => {
    next = Promise.withResolvers();
    page.document.dispatchEvent(new Event("visibilitychange"));
    return next.promise;
  };
  await consoleTab.api.signIn(env.ADMIN_SECRET);
  assert.equal(await visible(), "open");
  await consoleTab.api.logout();
  assert.equal((await visible()).adminOrigin, admin);
});

test("a gate without any mounted children ignores a public response from before the tab hid", async t => {
  const page = client(memoryEnv(), {}, site);
  const pending = Promise.withResolvers();
  const fetch = worker.fetch.bind(worker);
  let reads = 0;
  t.mock.method(worker, "fetch", (request, env) => ++reads === 1 ? pending.promise : fetch(request, env));
  const first = Promise.withResolvers();
  t.after(page.watchAccess("world", first.resolve));
  for (const hidden of [true, false]) {
    page.document.hidden = hidden;
    page.document.dispatchEvent(new Event("visibilitychange"));
  }
  pending.resolve(Response.json({ updatedAt: "2026-12-01", routes: { world: { locked: false, note: "" } } }));
  assert.equal((await first.promise).adminOrigin, admin);
  assert.equal(page.api.liveRoutes().world.locked, true);
});

test("a failed session check offers a retry on a locked page", async t => {
  const page = client(memoryEnv(), {}, site);
  const fetch = worker.fetch.bind(worker);
  t.mock.method(worker, "fetch", (request, env) => request.url.endsWith("/auth/session")
    ? Response.json({}, { status: 503 }) : fetch(request, env));
  const first = Promise.withResolvers();
  t.after(page.watchAccess("world", first.resolve));
  assert.deepEqual(await first.promise, { auth: "offline" });
});

test("sign-out remembers a lock just saved from the page when the public check fails", async t => {
  const env = memoryEnv();
  const { api, watchAccess } = client(env, {}, admin);
  await api.signIn(env.ADMIN_SECRET);
  await api.saveLocks({ world: { locked: false } });
  let next = Promise.withResolvers();
  t.after(watchAccess("world", state => next.resolve(state)));
  assert.equal(await next.promise, "open");
  await api.saveLock(api.savedToken(), "world", { locked: true });
  const fetch = worker.fetch.bind(worker);
  t.mock.method(worker, "fetch", (request, env) => new URL(request.url).pathname === "/locks"
    ? Response.json({}, { status: 503 }) : fetch(request, env));
  next = Promise.withResolvers();
  await api.logout();
  assert.deepEqual(await next.promise, { auth: "offline" });
});

for (const readFirst of [false, true]) test(`a late unlock cannot undo a newer lock read ${readFirst ? "before" : "after"} it arrives`, async t => {
  const env = memoryEnv();
  const jar = {};
  const page = client(env, jar, admin);
  const other = client(env, jar, admin);
  await page.api.signIn(env.ADMIN_SECRET);
  const accepted = Promise.withResolvers();
  const unlock = Promise.withResolvers();
  const read = Promise.withResolvers();
  const fetch = worker.fetch.bind(worker);
  t.mock.method(worker, "fetch", async (request, env) => {
    const response = await fetch(request, env);
    if (request.method === "PUT" && !(await response.clone().json()).routes.world.locked) {
      accepted.resolve();
      await unlock.promise;
    }
    if (new URL(request.url).pathname === "/locks") await read.promise;
    return response;
  });
  const saving = page.api.saveLock(page.api.savedToken(), "world", { locked: false });
  await accepted.promise;
  await other.api.saveLocks({ world: { locked: true } });
  await other.api.logout();
  const first = Promise.withResolvers();
  t.after(page.watchAccess("world", first.resolve));
  if (readFirst) {
    read.resolve();
    await page.api.readLocks();
  }
  unlock.resolve();
  await saving;
  read.resolve();
  assert.notEqual(await first.promise, "open");
  assert.equal(page.api.liveRoutes().world.locked, true);
});

test("a visible protected page re-locks when its session expires without a tab change", async t => {
  const env = memoryEnv();
  const jar = {};
  const consoleTab = client(env, jar, admin);
  const page = client(env, jar, site);
  const session = await consoleTab.api.signIn(env.ADMIN_SECRET);
  let tick;
  const schedule = setTimeout;
  t.mock.method(globalThis, "setTimeout", (callback, delay, ...args) => {
    if (delay !== 60_000) return schedule(callback, delay, ...args);
    tick = callback;
  });
  let next = Promise.withResolvers();
  t.after(page.watchAccess("world", state => next.resolve(state)));
  assert.equal(await next.promise, "open");
  next = Promise.withResolvers();
  t.mock.method(Date, "now", () => Date.parse(session.expiresAt));
  tick();
  assert.equal((await next.promise).adminOrigin, admin);
});

test("article-diff helpers preserve structural sharing, validation and exact word-boundary diffs", () => {
  const source = readFileSync(new URL("../src/components/admin/article-diff.ts", import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, {
    fileName: "article-diff.ts",
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  });
  const diffMod = {};
  new Function("exports", "require", outputText)(diffMod, () => articleLimits);
  const { analyzeArticle, diffMarked, sameArticle, setArticleField } = diffMod;

  const base = articles.corp;
  assert.equal(sameArticle(base, base), true);
  assert.equal(sameArticle(base, structuredClone(base)), true);

  // Path-scoped updates preserve untouched frame references and identity on no-op writes.
  assert.equal(setArticleField(base, "summary", base.summary), base);
  const edited = setArticleField(base, "f:0:caption", "Updated caption");
  assert.equal(sameArticle(base, edited), false);
  assert.notEqual(edited.frames[0], base.frames[0]);
  if (base.frames.length > 1) assert.equal(edited.frames[1], base.frames[1]);
  assert.equal(edited.closing, base.closing);

  const reverted = setArticleField(edited, "f:0:caption", base.frames[0].caption);
  assert.equal(sameArticle(base, reverted), true);

  // Single-pass analysis matches required/optional/over-limit checks.
  const clean = analyzeArticle(base, base);
  assert.equal(clean.edited.length, 0);
  assert.equal(clean.missing, false);
  assert.equal(clean.overLimit, undefined);

  const over = setArticleField(base, "title", "x".repeat(201));
  const overAnalysis = analyzeArticle(over, base);
  assert.equal(overAnalysis.edited.length, 1);
  assert.equal(overAnalysis.overLimit?.label, "Headline");

  const blank = setArticleField(base, "summary", "   ");
  assert.equal(analyzeArticle(blank, base).missing, true);

  // Word-boundary diff matches regex split(/(\s+)/) across edge cases.
  const markedLegacy = (text, other) => {
    if (!text) return null;
    const [words, others] = [text, other].map(side => side.split(/(\s+)/));
    const shortest = Math.min(words.length, others.length);
    let start = 0;
    while (start < shortest && words[start] === others[start]) start++;
    let end = 0;
    while (end < shortest - start && words.at(-1 - end) === others.at(-1 - end)) end++;
    const last = words.length - end;
    return [words.slice(0, start).join(""), words.slice(start, last).join(""), words.slice(last).join("")];
  };
  const pairs = [
    ["", ""], ["", "Added paragraph."], ["Removed", ""],
    ["Same text", "Same text"],
    ["hello world", "hello  world"],
    ["foo bar", "foo bar baz"],
    [" foo", "bar"], [" foo", " bar"],
    ["a  ", "a "], ["a b c", "a b b c"],
    ["a", "ab"], ["x ", "y "],
    ["foo  bar", "baz bar"], ["a b", "b"],
    [" a", "a"], ["a ", " "], [" ", "  "],
    ["hello ", "hello world "],
    ["\u00a0word\n", "\u00a0word\t"],
  ];
  for (const [repo, draft] of pairs) {
    assert.deepEqual(diffMarked(repo, draft), {
      repo: markedLegacy(repo, draft),
      draft: markedLegacy(draft, repo),
    }, JSON.stringify([repo, draft]));
  }
});

/** What the Worker has, and a snapshot of it that `change` may edit. */
async function exported() {
  const env = memoryEnv();
  const { api, backup, diff, format } = client(env, {}, admin);
  await api.signIn(env.ADMIN_SECRET);
  const live = async () => ({ content: await api.request("/admin/content"), locks: await api.readAdminLocks() });
  const { content, locks } = await live();
  const file = change => {
    const data = structuredClone({ version: 1, exportedAt: "2026-12-01T12:00:00.000Z", locks: { updatedAt: locks.updatedAt, routes: locks.routes, order: locks.order },
      content: { updatedAt: content.updatedAt, articles: content.articles, games: content.games, rack: content.playlistsConfig } });
    change?.(data);
    return data;
  };
  const parse = change => backup.parseBackup(JSON.stringify(file(change)), locks.routes);
  return { api, backup, diff, content, locks, live, parse, file, format };
}

test("a snapshot of the live site reads back with nothing to restore, also from before snapshots had a version", async () => {
  const { backup, parse, content, locks } = await exported();
  for (const change of [undefined, data => { delete data.version; }, data => { delete data.locks.order; }, data => { data.exportedAt = new Date(0).toISOString(); },
    // The repository's games name no cover or sound.
    data => { for (const game of data.content.games) { delete game.coverUrl; delete game.audioSrc; } }]) {
    assert.deepEqual(backup.compare(parse(change), { content, locks }, new Map()), {
      changes: [], same: { pages: Object.keys(locks.routes).length, articles: Object.keys(articles).length, games: content.games.length, rack: true }, absent: 0,
    });
  }
});

test("a file that isn't exactly a snapshot is refused, and the reason names the part", async () => {
  const { backup, locks, parse } = await exported();
  for (const text of ["", "{", "<html>"]) assert.throws(() => backup.parseBackup(text, locks.routes), /isn’t valid JSON/);
  for (const text of ["null", "[]", "3", "{}"]) assert.throws(() => backup.parseBackup(text, locks.routes), /isn’t a console snapshot/);
  const refused = [
    [data => { data.version = 2; }, /version/],
    [data => { data.exportedAt = "yesterday"; }, /export date/],
    [data => { data.locks.updatedAt = {}; }, /lock record/],
    [data => { data.content.updatedAt = "yesterday"; }, /content/],
    [data => { delete data.locks; }, /lock record/],
    [data => { data.locks.routes = []; }, /list of pages/],
    [data => { data.locks.routes.secret = { locked: true, note: "" }; }, /no page “secret”/],
    [data => { data.locks.routes.about.locked = "yes"; }, /“locked”.*About/],
    [data => { delete data.locks.routes.about.note; }, /“note”.*About/],
    [data => { data.locks.routes.about.unwritten = true; }, /“unwritten”.*About/],
    [data => { data.locks.routes.about.note = "x".repeat(161); }, /160 characters/],
    ...[null, "corp", { nav: ["corp"] }, { home: "corp" }, { work: ["corp", "corp"] }, { home: ["nope"] }, { home: [["corp"]] }, { home: ["toString"] }]
      .map(order => [data => { data.locks.order = order; }, /Landing or Work order/]),
    [data => { data.content.articles.nope = articles.corp; }, /no article “nope”/],
    [data => { data.content.articles = []; }, /damaged/],
    [data => { data.content.games[0].order = "first"; }, /damaged/],
    [data => { data.content.rack.pinned = [1]; }, /damaged/],
    // Credentials have no place at any depth.
    [data => { data.passkeys = []; }, /Unexpected “passkeys”/],
    [data => { data.locks.session = "x"; }, /Unexpected “session”/],
    [data => { data.locks.routes.about.token = "x"; }, /Unexpected “token”/],
    [data => { data.content.cookie = "x"; }, /Unexpected “cookie”/],
    [data => { data.content.games[0].token = "x"; }, /Unexpected “token”/],
    [data => { data.content.rack.token = "x"; }, /Unexpected “token”/],
  ];
  for (const [change, reason] of refused) assert.throws(() => parse(change), reason, String(change));
  for (const key of ["__proto__", "constructor", "toString"]) {
    assert.throws(() => parse(data => { data.locks.routes = { [key]: data.locks.routes.about }; }), /no page/);
    assert.throws(() => parse(data => { data.content.articles = { [key]: articles.corp }; }), /no article/);
  }
});

test("a snapshot rejects games and rack settings refused by the Worker", async () => {
  const { parse } = await exported();
  assert.throws(() => parse(({ content }) => { content.games[1].id = content.games[0].id; }), /games/);
  assert.throws(() => parse(({ content }) => { content.rack.pinned = content.rack.hidden = ["list1"]; }), /rack/);
});

test("one snapshot can hold the full set of individually valid articles", async () => {
  const { backup, file, format, locks } = await exported();
  const copies = structuredClone(articles);
  for (const copy of Object.values(copies)) copy.frames[0].paragraphs = Array(6000).fill("x".repeat(38));
  const text = format.snapshotText(file(data => { data.content.articles = copies; }));
  assert.ok(Buffer.byteLength(text) <= format.fileLimit);
  assert.deepEqual(backup.parseBackup(text, locks.routes).articles, copies);
});

test("a snapshot can fit in the file picker but exceed the write limit for one record", async () => {
  const { api, parse, content } = await exported();
  const games = Array.from({ length: 150 }, (_, i) => ({
    ...content.games[0], id: String(i), mark: String(i), order: i, featuredRank: i < 3 ? i + 1 : null,
    coverUrl: "https://site.test/" + "a".repeat(1800),
  }));
  const rack = { pinned: [], hidden: [], order: Array.from({ length: 4000 }, (_, i) => String(i).padStart(64, "a")) };
  for (const [field, key, value] of [["games", "games", games], ["rack", "playlists", rack]]) {
    assert.ok(valid(key, value));
    const body = JSON.stringify(value);
    await assert.rejects(api.request("/admin/" + key, {
      method: "PUT", headers: { "Content-Type": "application/json", "Content-Length": String(Buffer.byteLength(body)) }, body,
    }), /256 KiB/);
    assert.throws(() => parse(({ content }) => { content[field] = value; }), /256 KiB/);
  }
});

test("an article is accepted exactly when the Worker would accept it", async () => {
  const { parse } = await exported();
  const frame = (copy, change) => ({ ...copy, frames: copy.frames.map((item, i) => i ? item : { ...item, ...change }) });
  const edits = [
    copy => copy,
    ...[["title", 200], ["summary", 800], ["lead", 5000]].flatMap(([key, limit]) =>
      ["", " ", "x".repeat(limit), "x".repeat(limit + 1), 5, null].map(value => copy => ({ ...copy, [key]: value }))),
    ...[["heading", 300], ["caption", 1000]].flatMap(([key, limit]) =>
      ["", " ", "x".repeat(limit), "x".repeat(limit + 1)].map(value => copy => frame(copy, { [key]: value }))),
    ...[[], ["x"], [""], ["x".repeat(5000), "x"], ["x".repeat(5001)], "x"].map(paragraphs => copy => frame(copy, { paragraphs })),
    copy => frame(copy, { token: "x" }),
    copy => ({ ...copy, token: "x" }),
    ...[undefined, [], null, [{ label: "Site", href: "/work/" }], [{ label: "Site", href: "//evil.com" }], [{ label: "", href: "/" }], [{ label: "Site", href: "/", token: "x" }]]
      .map(links => copy => ({ ...copy, links })),
    copy => ({ ...copy, frames: copy.frames.slice(1) }),
    ...[undefined, [], null, [null]].map(frames => copy => ({ ...copy, frames })),
    copy => ({ ...copy, frames: [...copy.frames, copy.frames[0]] }),
    copy => ({ ...copy, closing: undefined }),
    copy => ({ ...copy, closing: { heading: "", paragraphs: ["x"] } }),
    copy => ({ ...copy, closing: { heading: "x", paragraphs: [] } }),
    copy => ({ ...copy, closing: { heading: "x", caption: "x", paragraphs: ["x"] } }),
  ];
  const verdicts = new Set();
  // One with a closing, one without, and one whose first section has no heading in the repository.
  for (const slug of ["corp", "cyberworlds", Object.keys(articles).find(id => articles[id].frames[0].heading === "")].filter(Boolean)) {
    for (const edit of edits) {
      // As it arrives, so a part set to nothing isn't there.
      const copy = JSON.parse(JSON.stringify(edit(articles[slug])));
      const wanted = !!valid("articles/" + slug, copy);
      let accepted = true;
      try { parse(data => { data.content.articles[slug] = copy; }); } catch { accepted = false; }
      assert.equal(accepted, wanted, slug + " " + edit + JSON.stringify(copy).slice(0, 200));
      verdicts.add(wanted);
    }
  }
  assert.equal(verdicts.size, 2);
});

test("the comparison names each setting and field that differs, and writes only those", async () => {
  const { api, backup, live, parse } = await exported();
  const added = { ...articles.vinskal, lead: "Older lead", frames: articles.vinskal.frames.map((item, i) => i ? item : { ...item, paragraphs: item.paragraphs.slice(0, 1) }) };
  const wanted = parse(data => {
    data.content.articles = { vinskal: added, corp: articles.corp };
    Object.assign(data.locks.routes.about, { locked: true, note: " Back soon " });
    data.locks.routes["project:corp"].showOnHome = false;
    delete data.locks.routes.links;
  });
  const longer = { ...added, lead: "Newer lead", frames: added.frames.map((item, i) => i ? item : { ...item, paragraphs: [...item.paragraphs, "Only live"] }) };
  await api.send("/admin/articles/vinskal", longer, "PUT");
  await api.send("/admin/articles/kslop", { ...articles.kslop, title: "Live title" }, "PUT");
  const { changes, same, absent } = backup.compare(wanted, await live(), new Map());
  const total = Object.keys(articles).length;
  assert.deepEqual(same, { pages: total + 1, articles: total - 2, games: wanted.games.length, rack: true });
  assert.equal(absent, 1);
  const [about, corp, vinskal, kslop] = ["about", "project:corp", "articles/vinskal", "articles/kslop"].map(id => changes.find(change => change.id === id));
  assert.equal(changes.length, 4);
  assert.equal(about.rows[0].verdict, "Public → Locked");
  assert.deepEqual(about.rows[0].settings, [{ label: "Lock", live: "Off", next: "On" }]);
  assert.deepEqual(about.rows[0].texts, [{ label: "Lock note", live: "", next: "Back soon" }]);
  assert.deepEqual(about.lock, { locked: true, note: "Back soon" });
  assert.equal(corp.rows[0].verdict, "Settings");
  assert.deepEqual(corp.lock, { showOnHome: false });
  assert.deepEqual(vinskal.rows[0].texts, [{ label: "Lead", live: "Newer lead", next: "Older lead" }, { label: "Section 1 paragraph 2", live: "Only live", next: "" }]);
  assert.deepEqual(vinskal.data, added);
  assert.equal(kslop.rows[0].verdict, "Reset to repository");
  assert.equal(kslop.data, null);
  assert.deepEqual(kslop.rows[0].texts, [{ label: "Headline", live: "Live title", next: articles.kslop.title }]);
});

test("an article saved before links could be edited keeps the repository's, live and in a snapshot", async () => {
  const { api, backup, live, parse } = await exported();
  const { links, ...older } = { ...articles.vinskal, summary: "Older summary" };
  const saved = parse(data => { data.content.articles.vinskal = older; });
  const changes = async () => backup.compare(saved, await live(), new Map()).changes.map(({ data, rows }) => [data, rows[0].texts]);
  const summary = { label: "Summary", live: articles.vinskal.summary, next: "Older summary" };
  assert.deepEqual(await changes(), [[older, [summary]]]);
  await api.send("/admin/articles/vinskal", older, "PUT");
  assert.deepEqual(await changes(), []);
  await api.send("/admin/articles/vinskal", { ...older, links }, "PUT");
  assert.deepEqual(await changes(), []);
  await api.send("/admin/articles/vinskal", { ...older, links: [links[1], { label: "Press", href: "/press/" }] }, "PUT");
  assert.deepEqual(await changes(), [[older, [{
    label: "Links", live: "vinskal.com: https://vinskal.com\nPress: /press/", next: "Try the demo: https://vinskal.com/#/demo\nvinskal.com: https://vinskal.com",
  }]]]);
});

test("an article saved with fewer frames opens in full, saves in full, and comes back from a snapshot", async () => {
  const { api, backup, diff: { withDefaults, setArticleField, analyzeArticle }, live, parse } = await exported();
  const older = { ...articles.corp, summary: "Older summary", frames: articles.corp.frames.slice(0, 2).map(frame => ({ ...frame, caption: "Older caption" })) };
  const opened = withDefaults(older, articles.corp);
  assert.deepEqual(opened, { ...older, frames: [...older.frames, ...articles.corp.frames.slice(2)] });
  assert.deepEqual(analyzeArticle(opened, articles.corp).edited.map(({ label }) => label), ["Summary", "Section 1 caption", "Section 2 caption"]);
  const edited = setArticleField(opened, "f:5:caption", "Newer caption");
  assert.ok(valid("articles/corp", edited));
  await api.send("/admin/articles/corp", edited, "PUT");
  assert.deepEqual((await live()).content.articles.corp, edited);

  const saved = parse(data => { data.content.articles.corp = older; });
  const [{ data }] = backup.compare(saved, await live(), new Map()).changes;
  await api.send("/admin/articles/corp", data, "PUT");
  assert.deepEqual(backup.compare(saved, await live(), new Map()).changes, []);
});

test("restoring an unchanged override with no frames or links never resets it", async () => {
  const { api, backup, live, parse } = await exported();
  const copy = { ...articles.corp, frames: [], links: [] };
  await api.send("/admin/articles/corp", copy, "PUT");
  const saved = parse(data => { data.content.articles.corp = copy; });
  assert.deepEqual(backup.compare(saved, await live(), new Map()).changes, []);
});

test("the editor and restore preview both show a removed paragraph", async () => {
  const { backup, diff, live, parse } = await exported();
  const copy = structuredClone(articles.corp);
  const removed = copy.frames[0].paragraphs.pop();
  const label = "Section 1 paragraph " + (copy.frames[0].paragraphs.length + 1);
  assert.deepEqual(diff.analyzeArticle(copy, articles.corp).edited, [{ label, repo: removed, value: "" }]);
  const saved = parse(data => { data.content.articles.corp = copy; });
  const [change] = backup.compare(saved, await live(), new Map()).changes;
  assert.deepEqual(change.rows[0].texts, [{ label, live: removed, next: "" }]);
});

test("a snapshot brings back edited links", async () => {
  const { api, backup, live, parse } = await exported();
  const wanted = { ...articles.vinskal, links: [{ label: "Site", href: "https://vinskal.com" }] };
  const saved = parse(data => { data.content.articles.vinskal = wanted; });
  const [{ data }] = backup.compare(saved, await live(), new Map()).changes;
  await api.send("/admin/articles/vinskal", data, "PUT");
  assert.deepEqual((await live()).content.articles.vinskal, wanted);
  assert.deepEqual(backup.compare(saved, await live(), new Map()).changes, []);
});

test("an order compares list by list, reads as titles, and one from before there was any is left alone", async () => {
  const { api, backup, live, parse } = await exported();
  const wanted = parse(data => { data.locks.order = { home: ["kslop", "corp"], work: [] }; });
  const orders = async saved => backup.compare(saved, await live(), new Map()).changes.map(({ id, section, order, rows }) => [id, section, order, rows[0].title, rows[0].texts[0]]);
  assert.deepEqual(await orders(wanted), [
    ["order/home", "pages", { home: ["kslop", "corp"] }, "Landing order", { label: "First to last", live: "Default order", next: "kslop · Corp" }]]);
  await api.saveLocks({}, { home: ["kslop", "corp"], work: ["vinskal"] });
  assert.deepEqual(await orders(wanted), [
    ["order/work", "pages", { work: [] }, "Work order", { label: "First to last", live: "Vinskal", next: "Default order" }]]);
  assert.deepEqual(await orders(parse(data => { delete data.locks.order; })), []);
});

test("the games compare field by field, with what is added, removed, featured and moved", async () => {
  const { backup, content, locks, parse } = await exported();
  const rows = change => {
    const saved = parse(data => {
      data.content.games = change(data.content.games).map((game, order) => ({ ...game, order }));
    });
    const { changes, same } = backup.compare(saved, { content, locks }, new Map());
    assert.deepEqual(changes.map(({ id, section, data }) => ({ id, section, data })), [{ id: "games", section: "games", data: saved.games }]);
    assert.deepEqual(changes[0].apply(content), { ...content, games: saved.games });
    return { rows: changes[0].rows, same: same.games };
  };
  const [first, second, third, ...rest] = content.games;
  const edit = (game, patch) => ({ ...game, ...patch });
  const cover = "https://api.kaushrajesh.com/media/cover";

  assert.deepEqual(rows(() => [edit(first, { featuredRank: 2, note: "Older note", coverUrl: cover }), edit(second, { featuredRank: 1 }), third, ...rest]), {
    same: content.games.length - 2,
    rows: [
      { title: first.title, path: first.id, verdict: "3 fields", settings: [{ label: "Featured", live: "#1", next: "#2" }],
        texts: [{ label: "Note", live: first.note, next: "Older note" }, { label: "Cover art", live: "", next: cover }] },
      { title: second.title, path: second.id, verdict: "1 field", settings: [{ label: "Featured", live: "#2", next: "#1" }], texts: [] },
    ],
  });

  const added = { ...rest[0], id: "added", title: "Added", mark: "ADD", featuredRank: 3, coverUrl: null, audioSrc: null };
  const swapped = rows(() => [first, second, ...rest, added]);
  // The rest keep their order, so nothing says that they moved.
  assert.deepEqual(swapped.rows.map(({ title, verdict }) => [title, verdict]), [["Added", "Added"], [third.title, "Removed"]]);
  assert.deepEqual(swapped.rows.map(({ settings }) => settings[0]), [{ label: "Featured", live: "", next: "#3" }, { label: "Featured", live: "#3", next: "" }]);
  assert.deepEqual(swapped.rows[1].texts, [{ label: "Note", live: third.note, next: "" }]);
  assert.equal(swapped.same, content.games.length - 1);

  const unfeatured = rows(() => [first, second, edit(third, { featuredRank: null }), edit(rest[0], { featuredRank: 3 }), ...rest.slice(1)]);
  assert.deepEqual(unfeatured.rows.map(({ settings }) => settings), [
    [{ label: "Featured", live: "#3", next: "None" }], [{ label: "Featured", live: "None", next: "#3" }]]);

  const names = games => games.map(({ title }) => title).join(" · ");
  const moved = [second, first, third, ...rest];
  assert.deepEqual(rows(() => moved), { same: content.games.length, rows: [
    { title: "Order", verdict: "Reordered", settings: [], texts: [{ label: "First to last", live: names(content.games), next: names(moved) }] },
  ] });
  const inFront = { ...added, featuredRank: null };
  assert.deepEqual(rows(() => [inFront, ...content.games]).rows.map(({ title }) => title), ["Added", "Order"]);
});

test("a reorder distinguishes games and playlists with the same name", async () => {
  const { backup, content, locks, parse } = await exported();
  const [first, second] = content.games;
  second.title = first.title;
  content.playlistsConfig.order = ["a", "b"];
  const saved = parse(({ content }) => {
    content.games.splice(0, 2, { ...second, order: 0 }, { ...first, order: 1 });
    content.rack.order.reverse();
  });
  const { changes, same } = backup.compare(saved, { content, locks }, new Map([["a", "Mix"], ["b", "Mix"]]));
  assert.equal(same.games, content.games.length);
  assert.equal(same.rack, false);
  const [games, rack] = changes.map(change => change.rows[0].texts[0]);
  assert.ok(games.live.startsWith(`${first.title} (${first.id}) · ${second.title} (${second.id})`));
  assert.notEqual(games.live, games.next);
  assert.equal(rack.live, "Mix (a) · Mix (b)");
  assert.equal(rack.next, "Mix (b) · Mix (a)");
});

test("the rack compares by playlist and by order, and names the playlists it can", async () => {
  const { api, backup, live, parse } = await exported();
  await api.send("/admin/playlists", { pinned: ["a", "b"], hidden: ["c"], order: ["a", "b", "c"] }, "PUT");
  const current = await live();
  const names = new Map([["a", "Alpha"], ["b", "Beta"]]);
  const changes = rack => backup.compare(parse(data => { data.content.rack = rack; }), current, names).changes;

  // The World only asks whether a playlist is pinned, so the order of that list says nothing.
  assert.deepEqual(changes({ pinned: ["b", "a"], hidden: ["c"], order: ["a", "b", "c"] }), []);
  const rack = { pinned: ["c"], hidden: ["b"], order: ["b", "a", "c"] };
  const [{ apply, ...change }, ...others] = changes(rack);
  assert.deepEqual(others, []);
  assert.deepEqual(apply(current.content), { ...current.content, playlistsConfig: rack });
  assert.deepEqual(change, { id: "playlists", section: "rack", title: "CD Rack", data: rack, rows: [
    { title: "Shelves", verdict: "3 playlists", texts: [], settings: [
      { label: "Alpha", live: "Pinned", next: "Visible" }, { label: "Beta", live: "Pinned", next: "Hidden" }, { label: "c", live: "Hidden", next: "Pinned" }] },
    { title: "Order", verdict: "Reordered", settings: [], texts: [{ label: "First to last", live: "Alpha · Beta · c", next: "Beta · Alpha · c" }] },
  ] });
  // Rechecking the same shelves must produce the same preview.
  current.content.playlistsConfig.pinned.reverse();
  assert.deepEqual(changes(rack)[0].rows, change.rows);
  const [untouched] = changes({ pinned: ["a", "b"], hidden: ["c"], order: [] });
  assert.deepEqual(untouched.rows.map(({ texts }) => texts[0].next), ["As Spotify lists them"]);
});

test("a maximum-size game record can be exported, imported and saved again", async () => {
  const { api, live, parse, content } = await exported();
  const library = Array.from({ length: 150 }, (_, i) => {
    const game = { ...content.games[0], id: String(i), mark: String(i), order: i, featuredRank: i < 3 ? i + 1 : null };
    delete game.coverUrl;
    delete game.audioSrc;
    return game;
  });
  let room = 256 * 1024 - Buffer.byteLength(JSON.stringify(library));
  for (const game of library) {
    const length = Math.min(2048, room - Buffer.byteLength(',"coverUrl":""'));
    if (length <= 0) break;
    game.coverUrl = "https://site.test/".padEnd(length, "x");
    room -= length + Buffer.byteLength(',"coverUrl":""');
  }
  assert.equal(Buffer.byteLength(JSON.stringify(library)), 256 * 1024);
  await api.send("/admin/games", library, "PUT");
  const saved = await live();
  const backup = parse(({ content }) => { content.games = saved.content.games; });
  await api.send("/admin/games", backup.games, "PUT");
});

test("a snapshot cannot use an empty array as its order map", async () => {
  const { parse } = await exported();
  assert.throws(() => parse(data => { data.locks.order = []; }), /Landing or Work order/);
});

test("two tabs initializing the lock registry preserve both changes", async () => {
  const env = memoryEnv();
  const jar = {};
  const first = client(env, jar, admin);
  const second = client(env, jar, admin);
  await first.api.signIn(env.ADMIN_SECRET);
  await Promise.all([
    first.api.saveLocks({ world: { locked: false } }),
    second.api.saveLocks({ about: { locked: true } }),
  ]);
  const { routes } = await first.api.readAdminLocks();
  assert.equal(routes.world.locked, false);
  assert.equal(routes.about.locked, true);
});

test("a lock changed between review and PUT is reviewed again before saving", async () => {
  const env = memoryEnv();
  const { api } = client(env, {}, admin);
  await api.signIn(env.ADMIN_SECRET);
  await api.saveLocks({ world: { note: "Preview" } });
  const coordinator = env.SITE_ACCESS.getByName("kaush");
  const fetch = coordinator.fetch.bind(coordinator);
  let changed = false;
  coordinator.fetch = async request => {
    if (!changed && request.method === "PUT") {
      changed = true;
      const other = new Request(request.url, {
        method: "PUT", headers: request.headers, body: JSON.stringify({ routes: { world: { note: "Other tab" } } }),
      });
      assert.ok((await fetch(other)).ok);
    }
    return fetch(request);
  };
  await assert.rejects(api.saveLocks({ world: { note: "Restore" } }, undefined, locks => {
    if (locks.routes.world.note !== "Preview") throw new Error("Review again");
  }), /Review again/);
  assert.equal((await api.readAdminLocks()).routes.world.note, "Other tab");
});
