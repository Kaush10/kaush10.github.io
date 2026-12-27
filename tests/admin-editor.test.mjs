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

  const modules = { "@/content/locks.mjs": { lockedByDefault, routeDefaults }, "./world-data": { siteApi }, "@/lib/world-data": { siteApi } };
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
  modules["./world-data"].parseWorldContent = load("lib/world-data.ts").parseWorldContent;
  const api = modules["@/lib/site-auth"] = load("lib/site-auth.ts");
  const { watchAccess } = load("components/auth/PasskeyLockGate.tsx");
  return { api, watchAccess, stored, requests, document };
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
