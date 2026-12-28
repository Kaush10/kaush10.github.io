import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";
import { articles } from "../src/content/article-copy.mjs";
import { lockedByDefault, routeDefaults } from "../src/content/locks.mjs";
import { valid } from "../workers/site-admin/src/content.mjs";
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

  const modules = { "@/content/article-copy.mjs": { articles }, "@/content/locks.mjs": { lockedByDefault, routeDefaults }, "./world-data": { siteApi }, "@/lib/world-data": { siteApi } };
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
  modules["../../../workers/site-admin/src/content.mjs"] = { valid };
  modules["./article-diff"] = load("components/admin/article-diff.ts");
  modules["./format"] = load("components/admin/format.ts");
  return { api, watchAccess, stored, requests, document, backup: load("components/admin/backup.ts") };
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
  new Function("exports", outputText)(diffMod);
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
  const { api, backup } = client(env, {}, admin);
  await api.signIn(env.ADMIN_SECRET);
  const live = async () => ({ content: await api.request("/admin/content"), locks: await api.readAdminLocks() });
  const { content, locks } = await live();
  const file = change => {
    const data = structuredClone({ version: 1, exportedAt: "2026-12-01T12:00:00.000Z", locks: { updatedAt: locks.updatedAt, routes: locks.routes },
      content: { updatedAt: content.updatedAt, articles: content.articles, games: content.games, rack: content.playlistsConfig } });
    change?.(data);
    return data;
  };
  const parse = change => backup.parseBackup(JSON.stringify(file(change)), locks.routes);
  return { api, backup, content, locks, live, parse };
}

test("a snapshot of the live site reads back with nothing to restore, also from before snapshots had a version", async () => {
  const { backup, parse, content, locks } = await exported();
  for (const change of [undefined, data => { delete data.version; }, data => { data.exportedAt = new Date(0).toISOString(); }]) {
    assert.deepEqual(backup.compare(parse(change), { content, locks }), {
      changes: [], same: { pages: Object.keys(locks.routes).length, articles: Object.keys(articles).length }, absent: 0,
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

test("an article is accepted exactly when the Worker would accept it", async () => {
  const { parse } = await exported();
  const frame = (copy, change) => ({ ...copy, frames: copy.frames.map((item, i) => i ? item : { ...item, ...change }) });
  const edits = [
    copy => copy,
    ...[["title", 200], ["summary", 1500], ["lead", 5000]].flatMap(([key, limit]) =>
      ["", " ", "x".repeat(limit), "x".repeat(limit + 1), 5, null].map(value => copy => ({ ...copy, [key]: value }))),
    ...[["heading", 300], ["caption", 1000]].flatMap(([key, limit]) =>
      ["", " ", "x".repeat(limit), "x".repeat(limit + 1)].map(value => copy => frame(copy, { [key]: value }))),
    ...[[], ["x"], [""], ["x".repeat(5000), "x"], ["x".repeat(5001)], "x"].map(paragraphs => copy => frame(copy, { paragraphs })),
    copy => frame(copy, { token: "x" }),
    copy => ({ ...copy, token: "x" }),
    copy => ({ ...copy, frames: copy.frames.slice(1) }),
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
  const { changes, same, absent } = backup.compare(wanted, await live());
  const total = Object.keys(articles).length;
  assert.deepEqual(same, { pages: total + 1, articles: total - 2 });
  assert.equal(absent, 1);
  const [about, corp, vinskal, kslop] = ["about", "project:corp", "articles/vinskal", "articles/kslop"].map(id => changes.find(change => change.id === id));
  assert.equal(changes.length, 4);
  assert.equal(about.verdict, "Public → Locked");
  assert.deepEqual(about.settings, [{ label: "Lock", live: "Off", next: "On" }]);
  assert.deepEqual(about.texts, [{ label: "Lock note", live: "", next: "Back soon" }]);
  assert.deepEqual(about.lock, { locked: true, note: "Back soon" });
  assert.equal(corp.verdict, "Settings");
  assert.deepEqual(corp.lock, { showOnHome: false });
  assert.deepEqual(vinskal.texts, [{ label: "Lead", live: "Newer lead", next: "Older lead" }, { label: "Section 1 paragraph 2", live: "Only live", next: "" }]);
  assert.deepEqual(vinskal.copy, added);
  assert.equal(kslop.verdict, "Reset to repository");
  assert.equal(kslop.copy, null);
  assert.deepEqual(kslop.texts, [{ label: "Headline", live: "Live title", next: articles.kslop.title }]);
});
