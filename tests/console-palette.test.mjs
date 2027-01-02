// The Site Console from its own source and stylesheets, against the real Worker code with its storage in memory.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { after, before, test } from "node:test";
import ts from "typescript";
import { launchChrome, launchWebKit } from "../scripts/launch-chrome.mjs";
import { admin, api, authenticator, localWorker, serve } from "../scripts/site-admin-harness.mjs";
import { articles } from "../src/content/article-copy.mjs";
import games from "../src/content/games.json" with { type: "json" };

const require = createRequire(import.meta.url);
const root = resolve(import.meta.dirname, "..");
const production = (id, file) => readFileSync(join(dirname(require.resolve(id + "/package.json")), "cjs", file), "utf8");
const modules = {
  react: production("react", "react.production.js"),
  "react/jsx-runtime": production("react", "react-jsx-runtime.production.js"),
  scheduler: production("scheduler", "scheduler.production.js"),
  "react-dom": production("react-dom", "react-dom.production.js"),
  "react-dom/client": production("react-dom", "react-dom-client.production.js"),
  "next/image": "exports.default = ({ unoptimized, ...props }) => require('react').createElement('img', props);",
};
let css = "";

/** Collects a file and what it imports, each under its path. A stylesheet's class names get its own prefix, as in the build. */
function collect(file) {
  if (file in modules) return file;
  const text = readFileSync(file, "utf8");
  if (file.endsWith(".json")) modules[file] = "exports.default = " + text;
  else if (file.endsWith(".css")) {
    const prefix = file.match(/([\w-]+)\.module\.css$/)[1] + "_";
    css += text.replace(/:global\(([^)]*)\)/g, "$1").replace(/url\([^)]*\)|\.([a-z][\w-]*)/gi, (all, name) => name ? "." + prefix + name : all);
    modules[file] = `exports.default = new Proxy({}, { get: (_, name) => ${JSON.stringify(prefix)} + name });`;
  } else {
    modules[file] = "";
    modules[file] = ts.transpileModule(text, { fileName: file.replace(/mjs$/, "ts"), compilerOptions: {
      target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX,
    } }).outputText.replace(/require\("([^"]+)"\)/g, (all, id) => {
      if (!/^[@.]/.test(id)) return all;
      const base = id.startsWith("@/") ? join(root, "src", id.slice(2)) : resolve(dirname(file), id);
      return `require(${JSON.stringify(collect(["", ".ts", ".tsx"].map(end => base + end).find(existsSync)))})`;
    });
  }
  return file;
}

const studio = collect(join(root, "src/components/admin/Studio.tsx"));
css += readFileSync(join(root, "src/app/admin/studio.css"), "utf8");
/** In the site's own order, which isn't the one the articles are kept in. */
const projects = ["vinskal", "corp", "ridu-station", "thorddd", "rr-custom-homes", "thock-co", "seoulwalk", "cyberworlds", "nightline-90", "wirt-dash", "kslop", "fuhdev"];
const json = value => JSON.stringify(value).replaceAll("<", "\\u003c");
const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, viewport-fit=cover"><style>${css}</style>
<body class="console_scope"><script>
  const modules = ${json(modules)}, loaded = {};
  const process = { env: { NEXT_PUBLIC_SITE_ADMIN_API_URL: ${json(api)}, NEXT_PUBLIC_SPOTIFY_API_URL: "https://api.site.test:8792" } };
  function load(id) {
    if (!loaded[id]) new Function("exports", "require", "process", modules[id])(loaded[id] = {}, load, process);
    return loaded[id];
  }
  load("react-dom/client").createRoot(document.body).render(load("react").createElement(load(${json(studio)}).Studio, { projects: ${json(projects)} }));
</script></body></html>`;

const phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const views = ["overview", "pages", "access", "articles", "games", "rack"];
const device = (id, label, lastUsedAt = null) => ({ id, label, createdAt: "2026-09-01T12:00:00.000Z", lastUsedAt });

let browser, webkitBrowser;
before(async () => {
  browser = await launchChrome();
  webkitBrowser = await launchWebKit();
});
after(async () => {
  await Promise.all([browser?.close(), webkitBrowser?.close()]);
});

/** Opens the sign-in. `devices` is what the Worker says is registered. */
async function open(t, options, { engine = "chromium" } = {}) {
  const env = localWorker();
  const devices = [device("aaaaaaaa1111", "Desk PC", "2026-12-01T12:00:00.000Z"), device("bbbbbbbb2222", "iPhone", "2026-12-20T12:00:00.000Z"), device("cccccccc3333", "Backup key")];
  const activeBrowser = engine === "webkit" ? webkitBrowser : browser;
  const contextOptions = {
    viewport: { width: 1440, height: 900 },
    reducedMotion: "reduce",
    ...(engine === "chromium" ? { permissions: ["clipboard-read", "clipboard-write"] } : {}),
    ...options,
  };
  const context = await activeBrowser.newContext(contextOptions);
  t.after(() => context.close());
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  t.after(() => assert.deepEqual(errors, []));
  await serve(page, env);
  await page.route(admin + "/**", route => {
    const { pathname } = new URL(route.request().url());
    return pathname === "/admin/" ? route.fulfill({ contentType: "text/html", body: html }) : route.fulfill({ path: join(root, "public", pathname) });
  });
  await page.route(api + "/admin/passkeys", route => route.request().method() === "GET"
    ? route.fulfill({ headers: { "Access-Control-Allow-Origin": admin, "Access-Control-Allow-Credentials": "true" }, json: { passkeys: devices } }) : route.fallback());
  await page.goto(admin + "/admin/");
  await page.getByLabel("Admin passphrase").waitFor();
  return {
    page, env, devices,
    // By its element, as it loses its role a moment before it leaves the page.
    palette: page.locator('dialog[aria-label="Go to or do"]'),
    selected: page.locator('[role="option"][aria-selected="true"]'),
  };
}

async function signedIn(t, options, browserOpts) {
  const opened = await open(t, options, browserOpts);
  await opened.page.getByLabel("Admin passphrase").fill(opened.env.ADMIN_SECRET);
  await opened.page.getByRole("button", { name: "Sign in" }).click();
  await title(opened.page, "Overview").waitFor();
  // By now it has asked the Worker how it is, so it is listening to the keyboard too.
  await opened.page.getByText(/^\d+ ms$/).first().waitFor();
  return opened;
}

const title = (page, name) => page.getByRole("heading", { level: 1, name, exact: true });
const focused = page => page.evaluate(() => document.activeElement.id || document.activeElement.ariaLabel || document.activeElement.textContent);
const show = (page, view) => page.evaluate(async view => {
  location.hash = view;
  while (!document.querySelector(`.pane.${view}:not([hidden])`)) await new Promise(requestAnimationFrame);
}, view);
const said = (page, text) => page.locator(".toast").getByText(text, { exact: true }).waitFor();
/** Changes something the way another tab would. */
const elsewhere = (page, path, body) => page.evaluate(async ([url, body]) => {
  const { ok } = await fetch(url, { method: "PUT", credentials: "include", headers: { "Content-Type": "application/json" }, body });
  if (!ok) throw new Error("Refused");
}, [api + path, JSON.stringify(body)]);

async function command(page, query) {
  await page.keyboard.press("Control+k");
  await page.getByRole("combobox", { name: "Go to or do" }).fill(query);
  await page.keyboard.press("Enter");
  await page.locator("dialog").waitFor({ state: "detached" });
}

test("every article saves and resets from the editor, including empty section and closing headings", async t => {
  const { page, env } = await signedIn(t);
  await show(page, "articles");
  const summary = page.getByLabel("Summary");
  const reset = page.getByRole("button", { name: "Reset to Default", exact: true });
  for (const [slug, base] of Object.entries(articles)) {
    await page.locator(".articles .item").getByText(base.title, { exact: true }).click();
    await page.locator("#article").getByRole("heading", { name: base.title, exact: true }).waitFor();
    await summary.fill("Changed summary");
    assert.ok(await page.getByRole("button", { name: "Save article" }).isEnabled(), slug);
    await page.keyboard.press("Control+s");
    await page.locator(".articles .savebar").waitFor({ state: "detached" });
    const saved = () => env.SITE_CONTENT.get("articles/" + slug, { type: "json" });
    assert.deepEqual((await saved()).value, { ...base, summary: "Changed summary" }, slug);
    await reset.click();
    await page.getByRole("button", { name: "Confirm reset" }).click();
    await page.getByRole("button", { name: "Undo reset" }).waitFor();
    assert.equal((await saved()).value, null, slug);
    assert.equal(await summary.inputValue(), base.summary);
  }
});

test("reset clears the override without dropping text entered during the request", async t => {
  const { page } = await signedIn(t);
  await show(page, "articles");
  const summary = page.getByLabel("Summary");
  await summary.fill("First edit");
  await page.keyboard.press("Control+s");
  await said(page, "Saved. Live within a minute.");
  await page.getByRole("button", { name: "Dismiss" }).click();
  const release = Promise.withResolvers();
  await page.route(api + "/admin/articles/corp", async route => { await release.promise; await route.fallback(); });
  await page.getByRole("button", { name: "Reset to Default", exact: true }).click();
  const reset = page.waitForResponse(api + "/admin/articles/corp");
  await page.getByRole("button", { name: "Confirm reset" }).click();
  await summary.fill("New draft");
  release.resolve();
  assert.ok((await reset).ok());
  await said(page, "Saved. Live within a minute.");
  await page.getByRole("button", { name: "Reset to Default", exact: true }).waitFor();
  await page.locator("#article").getByText("Unsaved changes").waitFor();
  assert.equal(await summary.inputValue(), "New draft");
});

test("the editor enforces required fields, exact empty headings and Worker length limits", async t => {
  const { page } = await signedIn(t);
  await show(page, "articles");
  const save = page.getByRole("button", { name: "Save article" });
  for (const [label, limit] of [["Headline", 200], ["Summary", 800], ["Lead", 5000], ["Section 1 caption", 1000],
    ["Section 1 heading", 300], ["Closing heading", 300], ["Closing paragraph 1", 5000]]) {
    const field = page.getByLabel(label, { exact: true });
    for (const invalid of [" ", "x".repeat(limit + 1)]) {
      await field.fill(invalid);
      assert.ok(await save.isDisabled(), label);
    }
    await field.fill("x".repeat(limit));
    assert.ok(await save.isEnabled(), label);
  }
  await page.locator(".articles .item").getByText(articles.cyberworlds.title).click();
  await page.locator("#article").getByRole("heading", { name: articles.cyberworlds.title }).waitFor();
  await page.getByLabel("Section 1 heading").fill("");
  assert.ok(await save.isDisabled());
});

test("the palette opens from the keyboard, and closing it gives the focus back", async t => {
  const { page, palette } = await signedIn(t);
  await page.getByRole("link", { name: "Manage pages" }).focus();
  for (const close of ["Escape", "Control+k"]) {
    await page.keyboard.press("Control+k");
    await palette.waitFor();
    assert.equal(await focused(page), "Go to or do");
    await page.keyboard.type("corp");
    await page.keyboard.press(close);
    await palette.waitFor({ state: "detached" });
    assert.equal(await focused(page), "Manage pages");
  }
});

test("arrows, Home and End move through the palette, and Enter runs what is picked", async t => {
  const { page, palette, selected } = await signedIn(t);
  await page.keyboard.press("Meta+k");
  const moves = [["ArrowDown", "Pages"], ["ArrowUp", "Overview"], ["ArrowUp", "Open build history"], ["ArrowDown", "Overview"], ["End", "Open build history"], ["Home", "Overview"]];
  for (const [key, label] of moves) {
    await page.keyboard.press(key);
    assert.equal(await selected.locator("span").first().innerText(), label);
  }
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await title(page, "Pages").waitFor();
  await palette.waitFor({ state: "detached" });
  await page.waitForFunction(() => document.activeElement.textContent === "Pages");
  await page.keyboard.press("Tab");
  assert.equal(await page.evaluate(() => document.activeElement.className), "search");
});

test("the palette finds locked pages and passkeys, and a jump beats a filter that hides them", async t => {
  const { page, palette } = await signedIn(t);
  const options = group => palette.getByRole("group", { name: group }).getByRole("option");
  await page.keyboard.press("Control+k");
  await page.keyboard.type("locked");
  assert.deepEqual(await options("Go to").locator("> span:first-of-type").allInnerTexts(), ["World", "Cyberworlds", "Fuh You Dev Tycoon"]);
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("zzz");
  await palette.getByText("Nothing matches “zzz”.").waitFor();
  assert.equal(await palette.getByRole("status").innerText(), "0 found");
  await page.keyboard.press("Enter");
  assert.equal(await palette.isVisible(), true);
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("unlock cyber");
  assert.equal(await options("Do").first().locator("span").first().innerText(), "Make Cyberworlds public");
  await page.keyboard.press("Escape");

  await show(page, "access");
  await page.getByLabel("Find a passkey").fill("desk");
  await page.keyboard.press("Control+k");
  await page.keyboard.type("backup");
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => document.activeElement.id === "access/cccccccc3333");
  assert.equal(await page.locator(".passkey").count(), 3);

  await show(page, "pages");
  await page.getByLabel("Find a page").fill("about");
  await page.keyboard.press("Control+k");
  await page.keyboard.type("cyber");
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => document.activeElement.id === "pages/cyberworlds");
});

test("edited searches only offer live article overrides, including after save and reset", async t => {
  const { page, palette, selected } = await signedIn(t);
  const results = palette.getByRole("option");
  await page.keyboard.press("Control+k");
  await palette.getByRole("combobox").fill("edited wirt-dash");
  assert.deepEqual(await results.allInnerTexts(), []);
  await page.keyboard.press("Escape");
  await palette.waitFor({ state: "detached" });
  await show(page, "articles");
  await page.getByLabel("Summary").fill("Saved summary");
  await page.keyboard.press("Control+s");
  await said(page, "Saved. Live within a minute.");
  await page.keyboard.press("Control+k");
  await palette.getByRole("combobox").fill("edited");
  assert.equal(await results.count(), 1);
  assert.match(await selected.textContent(), /articleEdited/);
  await page.keyboard.press("Enter");
  await palette.waitFor({ state: "detached" });
  await page.getByRole("button", { name: "Reset to Default" }).click();
  await page.getByRole("button", { name: "Confirm reset" }).click();
  await page.getByRole("button", { name: "Undo reset" }).waitFor();
  await page.keyboard.press("Control+k");
  await palette.getByRole("combobox").fill("edited");
  assert.equal(await results.count(), 0);
});

test("Back from an article keeps the visible filter after a jump widened Pages", async t => {
  const { page } = await signedIn(t);
  await show(page, "pages");
  await page.getByRole("button", { name: /^Locked/ }).click();
  await page.getByLabel("Find a page").fill("cyber");
  await command(page, "corp");
  await page.waitForFunction(() => document.activeElement.id === "pages/corp");
  const count = await page.locator(".route").count();
  await page.route(api + "/admin/locks", route => route.request().method() === "PUT"
    ? route.fulfill({ status: 500, headers: cors, json: { error: "Lock refused" } }) : route.fallback());
  await page.getByRole("switch", { name: "Lock Corp", exact: true }).click();
  await said(page, "Lock refused");
  await page.goBack();
  await page.locator(".route[data-current]").waitFor({ state: "detached" });
  assert.equal(await page.getByLabel("Find a page").inputValue(), "cyber");
  assert.equal(await page.locator(".route").count(), 1);
  await page.goForward();
  await page.waitForFunction(() => document.activeElement.id === "pages/corp");
  await page.getByRole("link", { name: "Edit Cyberworlds article" }).click();
  await title(page, "Articles").waitFor();
  await page.goBack();
  await page.waitForFunction(() => document.activeElement.id === "pages/cyberworlds");
  assert.equal(await page.locator(".route").count(), count);
  assert.equal(await page.getByLabel("Find a page").inputValue(), "");
  await page.goForward();
  await page.waitForURL("**/#articles/cyberworlds");
});

test("modified article clicks leave the original Pages address intact", async t => {
  const { page } = await signedIn(t);
  await show(page, "pages");
  const jump = page.getByRole("link", { name: "Edit kslop article" });
  const tab = page.context().waitForEvent("page");
  await jump.click({ button: "middle" });
  await (await tab).close();
  assert.equal(await page.evaluate(() => location.hash), "#pages");
  await jump.click({ modifiers: ["Alt"] });
  assert.equal(await page.evaluate(() => location.hash), "#pages");
});

test("landscape tablet navigation has finger-sized links", async t => {
  const { page } = await signedIn(t, { ...phone, viewport: { width: 1194, height: 834 } });
  const heights = await page.getByRole("navigation", { name: "Console" }).getByRole("link").evaluateAll(links => links.map(link => link.offsetHeight));
  assert.equal(heights.length, views.length);
  assert.ok(Math.min(...heights) >= 44, heights.join(", "));
});

test("picking the current article again returns to its editor on a phone", async t => {
  const { page } = await signedIn(t, phone);
  await show(page, "articles");
  const row = page.locator(".articles .item").first();
  await row.tap();
  await page.locator("#article:focus").waitFor();
  await row.tap();
  await page.keyboard.press("Tab");
  assert.ok(await page.evaluate(() => !!document.activeElement.closest("#article")));
});

test("a palette jump from a filtered list puts the keyboard in the requested article", async t => {
  const { page } = await signedIn(t);
  await show(page, "articles");
  await page.getByLabel("Find an article").fill("vinskal");
  await page.locator("#article textarea").last().click();
  await command(page, "edit kslop article");
  const heading = page.locator("#article").getByRole("heading", { name: "kslop" });
  await heading.waitFor();
  assert.ok((await heading.boundingBox()).y >= 0);
  assert.equal(await focused(page), "article");
});

test("a phone article jump moves the keyboard into the editor that scrolled into view", async t => {
  const { page } = await signedIn(t, phone);
  await show(page, "pages");
  await page.getByRole("link", { name: "Edit kslop article" }).press("Enter");
  await title(page, "Articles").waitFor();
  await page.waitForFunction(() => document.getElementById("article").getBoundingClientRect().top < innerHeight / 2);
  await page.keyboard.press("Tab");
  assert.ok(await page.evaluate(() => !!document.activeElement.closest("#article")));
});

test("a jump to a page starts the next search in the visible All filter", async t => {
  const { page } = await signedIn(t);
  await show(page, "pages");
  await page.getByRole("button", { name: /^Locked/ }).click();
  await command(page, "corp");
  await page.waitForFunction(() => document.activeElement.id === "pages/corp");
  await page.getByRole("switch", { name: "Lock Corp", exact: true }).click();
  await said(page, "Corp is locked.");
  assert.equal(await page.locator(".route").count(), 16);
  await page.getByLabel("Find a page").fill("about");
  await page.waitForURL("**/#pages");
  // The address changes a moment before the page hears of it.
  await page.locator('[id="pages/corp"]').waitFor({ state: "detached" });
  assert.deepEqual(await page.locator(".route").evaluateAll(rows => rows.map(row => row.id)), ["pages/about"]);
});

test("unknown hashes fall back safely and hidden panes release focus without checkVisibility", async t => {
  const { page } = await signedIn(t);
  await page.getByRole("link", { name: "Manage pages" }).focus();
  await page.evaluate(() => { delete Element.prototype.checkVisibility; location.hash = "articles/constructor"; });
  await title(page, "Articles").waitFor();
  assert.equal(await focused(page), "Articles");
  await page.evaluate(() => { location.hash = "toString"; });
  await title(page, "Overview").waitFor();
});

test("navigation while the palette is open hands focus to the new target", async t => {
  const { page, palette } = await signedIn(t);
  await page.keyboard.press("Control+k");
  await palette.waitFor();
  await page.evaluate(() => { location.hash = "pages/corp"; });
  await title(page, "Pages").waitFor();
  await palette.waitFor({ state: "detached" });
  assert.equal(await focused(page), "pages/corp");
});

test("a refresh keeps a concurrent article save and picks up other article edits", async t => {
  const { page } = await signedIn(t);
  await elsewhere(page, "/admin/articles/cyberworlds", { ...articles.cyberworlds, summary: "Remote" });
  await show(page, "articles");
  const release = Promise.withResolvers();
  const read = page.waitForResponse(api + "/admin/content");
  await page.route(api + "/admin/passkeys", async route => { await release.promise; await route.fallback(); });
  await command(page, "refresh");
  await read;
  const summary = page.getByLabel("Summary");
  await summary.fill("Local");
  await page.keyboard.press("Control+s");
  await said(page, "Saved. Live within a minute.");
  release.resolve();
  await said(page, "Console data refreshed.");
  assert.equal(await summary.inputValue(), "Local");
  await page.locator(".articles .item").getByText(articles.cyberworlds.title).click();
  await page.locator("#article").getByRole("heading", { name: articles.cyberworlds.title }).waitFor();
  assert.equal(await summary.inputValue(), "Remote");
});

test("a refresh that overlaps a lock save still updates the device list", async t => {
  const { page, devices } = await signedIn(t);
  devices.pop();
  await show(page, "pages");
  const release = Promise.withResolvers();
  const read = page.waitForResponse(api + "/admin/locks");
  await page.route(api + "/admin/passkeys", async route => { await release.promise; await route.fallback(); });
  await command(page, "refresh");
  await read;
  const lock = page.getByRole("switch", { name: "Lock About" });
  await lock.click();
  await said(page, "About is locked.");
  release.resolve();
  await said(page, "Console data refreshed.");
  assert.equal(await lock.isChecked(), true);
  assert.equal(await page.locator(".passkey").count(), 2);
});

test("the latest refresh wins even when an older request completes first", async t => {
  const { page, devices } = await signedIn(t);
  const replies = [Promise.withResolvers(), Promise.withResolvers()];
  let index = 0;
  await page.route(api + "/admin/passkeys", async route => {
    const reply = replies[index++];
    const passkeys = devices.slice(index);
    await reply.promise;
    await route.fulfill({ headers: { "Access-Control-Allow-Origin": admin, "Access-Control-Allow-Credentials": "true" }, json: { passkeys } });
  });
  await show(page, "access");
  for (let i = 0; i < replies.length; i++) {
    const started = page.waitForRequest(api + "/admin/passkeys");
    await command(page, "refresh");
    await started;
  }
  const first = page.waitForResponse(api + "/admin/passkeys");
  replies[0].resolve();
  await first;
  assert.equal(await page.locator(".toast").textContent(), "");
  replies[1].resolve();
  await page.locator(".passkey").nth(1).waitFor({ state: "detached" });
  assert.equal(await page.locator(".passkey strong").innerText(), "Backup key");
});

test("refresh takes what changed elsewhere and keeps a draft", async t => {
  const { page, devices } = await signedIn(t);
  await show(page, "rack");
  await page.getByText("Night shift").waitFor();
  await show(page, "games");
  await page.getByLabel("Title", { exact: true }).fill("My draft");
  devices.pop();
  await elsewhere(page, "/admin/locks", { routes: { about: { locked: true } } });
  await elsewhere(page, "/admin/playlists", { pinned: ["list1"], hidden: [], order: ["list0", "list1", "list2"] });
  await page.keyboard.press("Control+k");
  await page.keyboard.type("refresh");
  await page.keyboard.press("Enter");
  await said(page, "Console data refreshed.");
  assert.equal(await page.getByLabel("Title", { exact: true }).inputValue(), "My draft");
  await show(page, "access");
  assert.equal(await page.locator(".passkey").count(), 2);
  await show(page, "pages");
  await page.getByRole("switch", { name: "Lock About", checked: true }).waitFor();
  await show(page, "rack");
  assert.equal(await page.getByRole("button", { name: "Pinned", exact: true }).count(), 1);
  assert.equal(await page.locator(".rack .savebar").count(), 0);
});

test("undoing edits by hand leaves games, articles and the rack free to refresh", async t => {
  const { page } = await signedIn(t);
  await show(page, "games");
  const name = page.getByLabel("Title", { exact: true });
  const original = await name.inputValue();
  await name.fill("Draft");
  await name.fill(original);
  await show(page, "articles");
  await page.getByLabel("Summary").fill("Draft");
  await page.getByLabel("Summary").fill(articles.corp.summary);
  await show(page, "rack");
  await page.getByRole("button", { name: "Pin", exact: true }).first().click();
  await page.getByRole("button", { name: "Pinned", exact: true }).click();
  assert.equal(await page.locator(".savebar").count(), 0);
  const games = await page.evaluate(async url => (await (await fetch(url, { credentials: "include" })).json()).games, api + "/admin/content");
  games[0].title = "From another tab";
  await elsewhere(page, "/admin/games", games);
  await elsewhere(page, "/admin/articles/corp", { ...articles.corp, summary: "Fresh summary" });
  await elsewhere(page, "/admin/playlists", { pinned: ["list1"], hidden: [], order: [] });
  await command(page, "refresh");
  await said(page, "Console data refreshed.");
  assert.equal(await page.locator(".savebar").count(), 0);
  assert.equal(await page.getByRole("button", { name: "Pinned", exact: true }).count(), 1);
  await show(page, "games");
  assert.equal(await name.inputValue(), games[0].title);
  await show(page, "articles");
  assert.equal(await page.getByLabel("Summary").inputValue(), "Fresh summary");
});

test("a game edit that returns to the old title while saving is still a new draft", async t => {
  const { page } = await signedIn(t);
  await show(page, "games");
  const name = page.getByLabel("Title", { exact: true });
  const old = await name.inputValue();
  const release = Promise.withResolvers();
  await page.route(api + "/admin/games", async route => { await release.promise; await route.fallback(); });
  await name.fill("Saving now");
  const started = page.waitForRequest(api + "/admin/games");
  await page.keyboard.press("Control+s");
  await started;
  await name.fill(old);
  release.resolve();
  await said(page, "Saved. Live within a minute.");
  assert.equal(await name.inputValue(), old);
  assert.ok(await page.locator(".games .savebar").isVisible());
});

test("a failed rack save keeps the edit available for discard", async t => {
  const { page } = await signedIn(t);
  await show(page, "rack");
  await page.route(api + "/admin/playlists", route => route.abort());
  await page.getByRole("button", { name: "Pin", exact: true }).first().click();
  await page.keyboard.press("Control+s");
  await page.locator(".toast [data-failed]").waitFor();
  const pinned = page.getByRole("button", { name: "Pinned", exact: true });
  assert.equal(await pinned.count(), 1);
  await page.getByRole("button", { name: "Discard" }).click();
  await page.getByRole("button", { name: "Confirm discard" }).click();
  await pinned.waitFor({ state: "detached" });
});

test("games and the rack save from the keyboard, discard, and go on from what was saved", async t => {
  const { page, env } = await signedIn(t);
  const bar = page.locator(".pane:not([hidden]) .savebar");
  const discard = async () => {
    await bar.getByRole("button", { name: "Discard" }).click();
    await bar.getByRole("button", { name: "Confirm discard" }).click();
    await bar.waitFor({ state: "detached" });
  };
  await show(page, "games");
  const name = page.getByLabel("Title", { exact: true });
  await name.fill("Kept");
  await page.keyboard.press("Control+s");
  await bar.waitFor({ state: "detached" });
  assert.equal((await env.SITE_CONTENT.get("games", { type: "json" })).value.some(({ title }) => title === "Kept"), true);
  await name.fill("Dropped");
  await discard();
  assert.equal(await name.inputValue(), "Kept");
  // A new game that is dropped takes its editor with it.
  await page.getByRole("button", { name: "Add game" }).click();
  await page.getByRole("heading", { name: "New game" }).waitFor();
  await discard();
  assert.equal(await name.inputValue(), "Kept");

  await show(page, "rack");
  const pins = page.getByRole("button", { name: "Pinned", exact: true });
  await page.getByRole("button", { name: "Pin", exact: true }).first().click();
  await page.keyboard.press("Control+s");
  await bar.waitFor({ state: "detached" });
  assert.deepEqual((await env.SITE_CONTENT.get("playlists", { type: "json" })).value.pinned, ["list0"]);
  await pins.click();
  await discard();
  assert.equal(await pins.count(), 1);
});

test("copying diagnostics while offline leaves the Worker offline", async t => {
  const { page } = await signedIn(t);
  await page.route(api + "/locks", route => route.abort());
  await page.evaluate(() => window.dispatchEvent(new Event("offline")));
  const status = page.locator(".stats").getByText("Offline");
  await status.waitFor();
  await command(page, "diag");
  await said(page, "Diagnostics copied.");
  assert.ok(await status.isVisible());
  assert.match(await page.evaluate(() => navigator.clipboard.readText()), /^Worker: offline$/m);
});

test("diagnostics are copied without the names or ids of passkeys", async t => {
  const { page } = await signedIn(t);
  await page.keyboard.press("Control+k");
  await page.keyboard.type("diag");
  await page.keyboard.press("Enter");
  await said(page, "Diagnostics copied.");
  const text = await page.evaluate(() => navigator.clipboard.readText());
  assert.match(text, /^Section: overview$/m);
  assert.match(text, /^Locks: 3 of 16, saved never$/m);
  assert.match(text, /^Passkeys: 3$/m);
  assert.match(text, /^Unsaved: none$/m);
  assert.doesNotMatch(text, /Desk PC|iPhone|Backup|aaaaaaaa/);
});

test("passkey commands distinguish namesakes and keep a valid selection when results shrink", async t => {
  const { page, devices, palette, selected } = await signedIn(t);
  devices[1].label = devices[2].label = "Tablet";
  await command(page, "refresh");
  await said(page, "Console data refreshed.");
  devices.pop();
  const release = Promise.withResolvers();
  await page.route(api + "/admin/passkeys", async route => { await release.promise; await route.fallback(); });
  await command(page, "refresh");
  await page.keyboard.press("Control+k");
  await page.keyboard.type("tablet");
  await page.keyboard.press("End");
  const hints = await palette.locator("code").allTextContents();
  release.resolve();
  await palette.getByText("1 found").waitFor();
  assert.equal(await selected.count(), 1);
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => document.activeElement.id === "access/bbbbbbbb2222");
  assert.match(hints[0], /bbbbbbbb/);
  assert.match(hints[1], /cccccccc/);
});

test("renaming the signing passkey keeps the session and revoking it clears the target and signs out", async t => {
  const { page, env } = await open(t);
  await page.unroute(api + "/admin/passkeys");
  await authenticator(await page.context().newCDPSession(page));
  const button = name => page.getByRole("button", { name, exact: true });
  await page.getByLabel("Admin passphrase").fill(env.ADMIN_SECRET);
  await button("Sign in").click();
  await button("Register Passkey on This Device").click();
  await said(page, "Passkey registered. Use it to sign in next time.");
  await button("Sign out").click();
  await button("Sign in with Passkey").click();
  await page.getByText("Signed in with a passkey", { exact: true }).waitFor();
  await command(page, "this session");
  await button("Rename").click();
  await page.getByLabel("Passkey name").fill("Renamed");
  await button("Save").click();
  await page.getByText(/^Signed in with Renamed until/).waitFor();
  await button("Revoke").click();
  await button("Confirm").click();
  await page.getByLabel("Admin passphrase").waitFor();
  assert.equal(new URL(page.url()).hash, "#access");
});

test("signing out from the palette asks again only when it would drop a draft", async t => {
  const { page, palette, selected } = await signedIn(t);
  await show(page, "articles");
  await page.getByLabel("Summary").fill("A draft.");
  await page.keyboard.press("Control+k");
  await page.keyboard.type("sign out");
  await page.keyboard.down("Enter");
  await page.keyboard.down("Enter");
  await page.keyboard.up("Enter");
  await selected.getByText("Drop drafts and sign out").waitFor();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Shift+Tab");
  assert.equal(await selected.locator("span").first().innerText(), "Sign out");
  await page.keyboard.press("Enter");
  await palette.getByRole("combobox").fill("sign out ");
  await selected.getByText("Sign out", { exact: true }).waitFor();
  await page.keyboard.press("Enter");
  // Moving away takes it back.
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Home");
  await selected.getByText("Sign out", { exact: true }).waitFor();
  // A pointer can start it, and the keyboard can finish it.
  await selected.click();
  await selected.getByText("Drop drafts and sign out").waitFor();
  assert.equal(await palette.isVisible(), true);
  await page.keyboard.press("Enter");
  await page.getByLabel("Admin passphrase").waitFor();

  const { page: clean } = await signedIn(t);
  await clean.keyboard.press("Control+k");
  await clean.keyboard.type("log out");
  await clean.keyboard.press("Enter");
  await clean.getByLabel("Admin passphrase").waitFor();
});

test("each article field counts against its limit, warns near it and turns red past it", async t => {
  const { page } = await signedIn(t);
  await show(page, "articles");
  const field = page.getByLabel("Headline", { exact: true });
  const meter = page.locator(".copy").filter({ has: field }).locator(".meter");
  for (const [length, color] of [[169, "rgb(125, 125, 125)"], [170, "rgb(245, 165, 36)"], [200, "rgb(245, 165, 36)"], [201, "rgb(255, 99, 105)"]]) {
    await field.fill("x".repeat(length));
    await meter.getByText(`${length} / 200`, { exact: true }).waitFor();
    assert.equal(await meter.evaluate(el => getComputedStyle(el).color), color, String(length));
  }
  const summary = page.getByLabel("Summary", { exact: true });
  const save = page.getByRole("button", { name: "Save article" });
  assert.equal(await summary.evaluate(el => document.getElementById(el.getAttribute("aria-describedby")).textContent),
    "Up to 800 characters fit in Work on a 14-inch MacBook without scrolling.");
  await field.fill("Corp, edited");
  for (const [length, tone] of [[679, null], [680, "amber"], [800, "amber"], [801, "red"]]) {
    await summary.fill("x".repeat(length));
    const count = page.locator(".copy").filter({ has: summary }).locator(".meter");
    await count.getByText(`${length} / 800`, { exact: true }).waitFor();
    assert.equal(await count.getAttribute("data-tone"), tone);
    assert.equal(await save.isDisabled(), length > 800);
  }
  await page.getByText("Shorten the field to 800 characters").waitFor();
  const limits = await page.locator(".copy").evaluateAll(all => Object.fromEntries(all.map(el =>
    [el.querySelector("textarea").ariaLabel, el.querySelector(".meter").textContent.split(" / ")[1]])));
  assert.deepEqual(["Summary", "Lead", "Section 1 caption", "Section 1 heading", "Section 1 paragraph 1", "Closing heading", "Closing paragraph 1"]
    .map(label => limits[label]), ["800", "5000", "1000", "300", "5000", "300", "5000"]);
});

test("the changes panel shows what differs, and a revert takes back one field and keeps the rest", async t => {
  const { page, env } = await signedIn(t);
  await show(page, "articles");
  const base = articles.corp;
  const panel = page.locator(".changes");
  const row = name => panel.getByRole("listitem").filter({ has: page.getByRole("heading", { name, exact: true }) });
  const summary = page.getByLabel("Summary", { exact: true });
  const caption = page.getByLabel("Section 1 caption", { exact: true });
  const revert = name => page.getByTitle("Revert " + name, { exact: true });
  assert.equal(await panel.count(), 0);
  await summary.fill(base.summary + " And more.");
  await caption.fill("Another caption");
  await panel.getByText("Changes vs. repo 2", { exact: true }).click();
  assert.deepEqual(await panel.getByRole("heading").allTextContents(), ["Summary", "Section 1 caption"]);
  assert.deepEqual(await row("Summary").locator("p").allTextContents(), [base.summary, base.summary + " And more."]);
  assert.deepEqual(await row("Summary").locator("mark").allTextContents(), ["", " And more."]);

  await revert("Summary").focus();
  await page.keyboard.press("Enter");
  await panel.getByText("Changes vs. repo 1", { exact: true }).waitFor();
  assert.equal(await summary.inputValue(), base.summary);
  assert.equal(await focused(page), "Summary");
  assert.equal(await caption.inputValue(), "Another caption");
  assert.equal(await revert("Summary").count(), 0);
  await page.keyboard.press("Control+s");
  await page.locator(".articles .savebar").waitFor({ state: "detached" });
  const { value } = await env.SITE_CONTENT.get("articles/corp", { type: "json" });
  assert.deepEqual(value, { ...base, frames: base.frames.map((frame, i) => i ? frame : { ...frame, caption: "Another caption" }) });

  // A revert is only a draft: discarding it brings the live text back.
  await revert("Section 1 caption").click();
  assert.equal(await caption.inputValue(), base.frames[0].caption);
  await page.getByRole("button", { name: "Discard" }).click();
  await page.getByRole("button", { name: "Confirm discard" }).click();
  await page.locator(".articles .savebar").waitFor({ state: "detached" });
  assert.equal(await caption.inputValue(), "Another caption");
});

test("an override with a paragraph the repository doesn't have opens, and shows it as added", async t => {
  const { page } = await signedIn(t);
  const { closing } = articles.corp;
  await elsewhere(page, "/admin/articles/corp", { ...articles.corp, closing: { ...closing, paragraphs: [...closing.paragraphs, "One more."] } });
  await command(page, "refresh");
  await said(page, "Console data refreshed.");
  await show(page, "articles");
  await page.getByText("Changes vs. repo 1", { exact: true }).click();
  assert.deepEqual(await page.locator(".changes li p").allTextContents(), ["Empty", "One more."]);
  assert.equal(await page.getByTitle(/^Revert /).count(), 0);
});

test("the save shortcut sends a valid draft once, and nothing while a dialog is up", async t => {
  const { page, palette } = await signedIn(t);
  await show(page, "articles");
  let sent = 0;
  const release = Promise.withResolvers();
  await page.route(api + "/admin/articles/corp", async route => {
    if (route.request().method() === "PUT") { sent++; await release.promise; }
    await route.fallback();
  });
  const summary = page.getByLabel("Summary", { exact: true });
  const sheet = page.locator(".shortcuts");
  await summary.fill(" ");
  await page.keyboard.press("Control+s");
  await summary.fill("Ready");
  await page.keyboard.press("Control+k");
  await palette.waitFor();
  await page.keyboard.press("Control+s");
  await page.keyboard.press("Escape");
  await palette.waitFor({ state: "detached" });
  await page.getByRole("button", { name: "Discard" }).focus();
  await page.keyboard.press("?");
  await sheet.waitFor();
  await page.keyboard.press("Control+s");
  await page.keyboard.press("Escape");
  await sheet.waitFor({ state: "detached" });
  assert.equal(sent, 0);
  const started = page.waitForRequest(request => request.method() === "PUT");
  await page.keyboard.press("Meta+s");
  await started;
  await page.keyboard.press("Meta+s");
  release.resolve();
  await said(page, "Saved. Live within a minute.");
  assert.equal(sent, 1);
});

test("composition and key repeat leave the current dialog alone", async t => {
  const { page, palette } = await signedIn(t);
  const link = page.getByRole("link", { name: "Manage pages" });
  await link.focus();
  for (const key of ["?", "k"]) {
    await link.dispatchEvent("keydown", { key, ctrlKey: key === "k", isComposing: true });
    assert.equal(await page.locator("dialog").count(), 0);
    await link.dispatchEvent("keydown", { key, ctrlKey: key === "k", repeat: true });
    assert.equal(await page.locator("dialog").count(), 0);
  }
  await page.keyboard.press("Control+k");
  await palette.waitFor();
  await palette.getByRole("combobox").dispatchEvent("keydown", { key: "k", ctrlKey: true, repeat: true });
  assert.ok(await palette.isVisible());
});

test("Shift+Home selects the palette query", async t => {
  const { page, palette } = await signedIn(t);
  await page.keyboard.press("Control+k");
  const field = palette.getByRole("combobox");
  await field.fill("page");
  await field.press("Shift+Home");
  await field.press("Backspace");
  assert.equal(await field.inputValue(), "");
});

for (const engine of ["chromium", "webkit"]) test(`only a press and release on the backdrop dismiss a Console dialog (${engine})`, async t => {
  const { page } = await signedIn(t, undefined, { engine });
  const dialog = page.locator("dialog");
  for (const key of ["?", "Control+k", "import"]) {
    await page.getByRole("link", { name: "Manage pages" }).focus();
    if (key === "import") await startImport(page);
    else await page.keyboard.press(key);
    const { x, y } = await dialog.boundingBox();
    await page.mouse.move(x + 8, y + 8);
    await page.mouse.down();
    await page.mouse.move(1, 1);
    await page.mouse.up();
    assert.ok(await dialog.isVisible(), key);
    await page.mouse.click(1, 1);
    await dialog.waitFor({ state: "detached" });
    assert.equal(await focused(page), "Manage pages");
  }
});

test("help from the phone drawer returns focus to Menu", async t => {
  const { page } = await signedIn(t, phone);
  await page.getByRole("button", { name: "Menu" }).tap();
  await page.getByRole("link", { name: "Articles", exact: true }).press("?");
  await page.locator(".shortcuts").waitFor();
  await page.locator("#console-nav").waitFor({ state: "hidden" });
  await page.keyboard.press("Escape");
  await page.locator("dialog").waitFor({ state: "detached" });
  assert.equal(await page.evaluate(() => document.activeElement.ariaLabel), "Menu");
});

test("the last shortcut is reachable on a landscape phone", async t => {
  const { page } = await signedIn(t, { ...phone, viewport: { width: 568, height: 320 } });
  await page.keyboard.press("?");
  const list = page.locator(".shortcuts dl");
  await list.waitFor();
  await list.evaluate(el => el.scrollTop = el.scrollHeight);
  assert.ok(await list.evaluate(el => el.lastElementChild.getBoundingClientRect().bottom <= el.closest("dialog").getBoundingClientRect().bottom));
});

test("the shortcuts sheet opens from ? and the palette, never from a field, and gives the focus back", async t => {
  const { page, palette } = await signedIn(t);
  const sheet = page.locator(".shortcuts");
  await page.getByRole("link", { name: "Manage pages" }).focus();
  await page.keyboard.press("?");
  await page.getByRole("dialog", { name: "Keyboard shortcuts" }).waitFor();
  assert.match(await sheet.locator("dl").textContent(),
    /^Command palette(⌘|Ctrl )KSave active editor(⌘|Ctrl )SSidebar links↑↓HomeEndOpen Console from site(⌘⇧|Ctrl Shift )\.Keyboard shortcuts\?Close dialogEsc$/);
  await page.keyboard.press("Escape");
  await sheet.waitFor({ state: "detached" });
  assert.equal(await focused(page), "Manage pages");

  await page.keyboard.press("Control+k");
  await palette.waitFor();
  await page.keyboard.type("shortcuts?");
  assert.equal(await sheet.count(), 0);
  await page.keyboard.press("Backspace");
  await page.keyboard.press("Enter");
  await sheet.waitFor();
  // The palette takes its place, and only one of them is ever up.
  await page.keyboard.press("Control+k");
  await palette.waitFor();
  await sheet.waitFor({ state: "detached" });
  await page.keyboard.press("Escape");
  await palette.waitFor({ state: "detached" });
  assert.equal(await focused(page), "Manage pages");

  await page.getByLabel("Filter pages").focus();
  await page.keyboard.type("a?");
  assert.equal(await page.getByLabel("Filter pages").inputValue(), "a?");
  assert.equal(await sheet.count(), 0);
});

test("a snapshot holds the saved locks and content, and nothing about passkeys or the session", async t => {
  const { page, env, devices } = await signedIn(t);
  await show(page, "pages");
  await page.getByRole("switch", { name: "Lock About" }).click();
  await said(page, "About is locked.");
  await show(page, "articles");
  await page.getByLabel("Summary", { exact: true }).fill("Saved");
  await page.keyboard.press("Control+s");
  await page.locator(".articles .savebar").waitFor({ state: "detached" });
  await page.getByLabel("Summary", { exact: true }).fill("Only a draft");
  await show(page, "overview");
  const exports = [() => page.getByRole("button", { name: "Export snapshot" }).click(), () => command(page, "backup json")];
  for (const start of exports) {
    const [file] = await Promise.all([page.waitForEvent("download"), start()]);
    const text = readFileSync(await file.path(), "utf8");
    const data = JSON.parse(text);
    assert.equal(file.suggestedFilename(), `kaush-site-console-snapshot-${data.exportedAt.slice(0, 10)}.json`);
    assert.equal(text, JSON.stringify(data, null, 2));
    assert.deepEqual(Object.keys(data), ["version", "exportedAt", "locks", "content"]);
    assert.deepEqual(Object.keys(data.locks), ["updatedAt", "routes", "order"]);
    assert.deepEqual(Object.keys(data.content), ["updatedAt", "articles", "games", "rack"]);
    assert.equal(data.locks.routes.about.locked, true);
    assert.deepEqual(data.content.articles, { corp: { ...articles.corp, summary: "Saved" } });
    assert.ok(data.content.games.length);
    assert.deepEqual(data.content.rack, { pinned: [], hidden: [], order: [] });
    for (const secret of [env.ADMIN_SECRET, ...devices.flatMap(({ id, label }) => [id, label]), "passkey", "credential", "token", "expiresAt"])
      assert.ok(!text.toLowerCase().includes(secret.toLowerCase()), "holds " + secret);
  }
});

test("the rack search and result count fit a 320px screen", async t => {
  const { page } = await signedIn(t, { ...phone, viewport: { width: 320, height: 568 } });
  await show(page, "rack");
  await page.getByLabel("Find a playlist").fill("Night");
  await page.locator(".playlist strong").waitFor();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
});

test("an unbroken article search wraps in the empty result", async t => {
  const { page } = await signedIn(t, phone);
  await show(page, "articles");
  await page.getByLabel("Find an article").fill("W".repeat(64));
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
});

for (const source of ["Delete game", "Refresh"]) test(`${source} selects a remaining match when a filtered game disappears`, async t => {
  const { page } = await signedIn(t);
  await show(page, "games");
  await page.getByRole("button", { name: /^Unfeatured/ }).click();
  await page.locator(".games .item").first().click();
  if (source === "Delete game") {
    await page.getByRole("button", { name: "Delete game" }).click();
    await page.getByRole("button", { name: "Confirm delete" }).click();
  } else {
    const remaining = games.filter(game => game.title !== "Hollow Knight").map((game, order) => ({ ...game, order }));
    await elsewhere(page, "/admin/games", remaining);
    await command(page, "refresh");
  }
  await page.getByRole("button", { name: "Unfeatured 2" }).waitFor();
  assert.equal(await page.getByLabel("Title", { exact: true }).inputValue(), "Hollow Knight: Silksong");
});

test("a restored game does not inherit a deleted row's place in a search", async t => {
  const { page } = await signedIn(t);
  await show(page, "games");
  const name = page.getByLabel("Title", { exact: true });
  await page.locator(".games .item").getByText("Hollow Knight", { exact: true }).click();
  await name.fill("Moon");
  await page.getByLabel("Find a game").fill("Moon");
  await name.fill("Moons");
  await page.getByRole("button", { name: "Delete game" }).click();
  await page.getByRole("button", { name: "Confirm delete" }).click();
  await page.getByRole("button", { name: "Discard" }).click();
  await page.getByRole("button", { name: "Confirm discard" }).click();
  await page.locator(".games .savebar").waitFor({ state: "detached" });
  assert.deepEqual(await page.locator(".games .item").allInnerTexts(), []);
});

test("the palette keeps the current article in Pics only when it shows its text", async t => {
  const { page } = await signedIn(t);
  await show(page, "articles");
  await page.getByRole("button", { name: "Pics only 2" }).click();
  const row = page.locator(".articles .item").getByText(articles["wirt-dash"].title);
  await row.click();
  await command(page, "show the wirt dash article");
  await page.getByRole("button", { name: "Pics only 1" }).waitFor();
  assert.ok(await row.isVisible());
});

test("refresh removes a previously visited article that stopped matching elsewhere", async t => {
  const { page } = await signedIn(t);
  await show(page, "articles");
  await page.getByRole("button", { name: "Pics only 2" }).click();
  const list = page.locator(".articles .item > :first-child");
  await page.locator(".articles .item").getByText(articles["wirt-dash"].title).click();
  await page.locator(".articles .item").getByText(articles.fuhdev.title).click();
  await elsewhere(page, "/admin/locks", { routes: { "project:wirt-dash": { unwritten: false } } });
  await command(page, "refresh");
  await said(page, "Console data refreshed.");
  assert.deepEqual(await list.allInnerTexts(), [articles.fuhdev.title]);
});

test("each filter narrows at once, counts what is left, and clears back into its field", async t => {
  const { page } = await signedIn(t);
  const cases = [
    { view: "overview", label: "Filter pages", rows: ".routes > li", total: 16, query: "locked", left: 3, count: "3 of 16", none: "No page matches “zzz”." },
    { view: "pages", label: "Find a page", rows: ".route", total: 16, query: "locked", left: 3, count: "2 of 12", none: "No page matches “zzz”. Show all pages" },
    { view: "access", label: "Find a passkey", rows: ".passkey", total: 3, query: "never used", left: 1, count: "1 of 3", none: "No passkey matches “zzz”." },
    { view: "articles", label: "Find an article", rows: ".item", total: 12, query: "tycoon", left: 1, count: "1 of 12", none: "No article matches “zzz”." },
    { view: "games", label: "Find a game", rows: ".entry", query: "zenless", left: 1, count: /^1 of \d+$/, none: "No game matches “zzz”." },
    { view: "rack", label: "Find a playlist", rows: ".playlist", total: 3, query: "sun", left: 1, count: "1 of 3", none: "No playlist matches “zzz”." },
  ];
  for (const { view, label, rows, total, query, left, count, none } of cases) {
    await show(page, view);
    const pane = page.locator(".pane." + view);
    await pane.locator(rows).first().waitFor();
    const all = total ?? await pane.locator(rows).count();
    assert.equal(await pane.locator(rows).count(), all, view);
    const field = page.getByLabel(label);
    await field.fill(query);
    assert.equal(await pane.locator(rows).count(), left, view);
    await pane.getByRole("status").getByText(count, { exact: true }).first().waitFor();
    await field.fill("zzz");
    assert.equal(await pane.locator(rows).count(), 0, view);
    assert.equal((await pane.locator(".empty, .none").innerText()).trim(), none);
    await pane.getByRole("button", { name: "Clear filter" }).click();
    assert.equal(await pane.locator(rows).count(), all, view);
    assert.equal(await focused(page), label);
    assert.equal(await pane.getByRole("button", { name: "Clear filter" }).count(), 0);
  }
  await show(page, "pages");
  await page.getByRole("button", { name: /^Locked/ }).click();
  await page.getByLabel("Find a page").fill("corp");
  await page.getByText("No locked page matches “corp”.").waitFor();
  await page.getByRole("button", { name: "Show all pages" }).click();
  assert.equal(await page.locator(".route").count(), 16);
  assert.equal(await focused(page), "Find a page");
});

const importer = page => page.getByRole("dialog", { name: "Import backup" });
const pick = (page, data, name = "backup.json") => importer(page).locator("input[type=file]")
  .setInputFiles({ name, mimeType: "application/json", buffer: Buffer.from(typeof data === "string" ? data : JSON.stringify(data)) });
async function startImport(page) {
  await page.keyboard.press("Control+k");
  await page.keyboard.type("import backup");
  await page.keyboard.press("Enter");
  await importer(page).waitFor();
}
/** Everything the browser asks the Worker to change, as it is asked. */
function writes(page) {
  const sent = [];
  page.on("request", request => {
    if (request.method() === "PUT") sent.push([request.url().slice((api + "/admin/").length), request.postDataJSON()]);
  });
  return sent;
}
const rows = page => importer(page).locator("details").evaluateAll(all => all.map(el => [el.querySelector("strong").textContent, el.querySelector("summary > :last-child").textContent]));

/** A signed-in console and a snapshot it exported, edited so that restoring it changes two locks and two articles. */
async function withBackup(t, options) {
  const opened = await signedIn(t, options);
  const { page } = opened;
  const [file] = await Promise.all([page.waitForEvent("download"), command(page, "export snapshot")]);
  const data = JSON.parse(readFileSync(await file.path(), "utf8"));
  Object.assign(data.locks.routes.about, { locked: true, note: "Back soon" });
  data.locks.routes.links.showInNav = false;
  data.content.articles = { corp: { ...articles.corp, summary: "Restored summary" }, vinskal: { ...articles.vinskal, lead: "Restored lead" } };
  return { ...opened, data };
}

test("importing a snapshot shows every change first, writes only those once confirmed, and hands the focus back", async t => {
  const { page, env, data } = await withBackup(t);
  // The console hasn't heard of this one, so only a fresh read can show it.
  await elsewhere(page, "/admin/articles/kslop", { ...articles.kslop, title: "Changed elsewhere" });
  const sent = writes(page);
  const choosing = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Import backup…" }).click();
  const dialog = importer(page);
  await dialog.waitFor();
  assert.equal(await focused(page), "Choose file…");
  await page.keyboard.press("Enter");
  const chooser = await choosing;
  await chooser.setFiles({ name: "backup.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(data)) });
  await dialog.getByText("5 changes to restore").waitFor();
  assert.deepEqual(new Map(await rows(page)), new Map([["About", "Public → Locked"], ["Links", "Public → Unlisted"],
    [articles.corp.title + " article", "1 field"], [articles.vinskal.title + " article", "1 field"], [articles.kslop.title + " article", "Reset to repository"]]));
  await dialog.getByText(`Already the same: 14 pages, 9 articles, ${games.length} games, and the CD rack.`).waitFor();
  const reset = dialog.locator("details").filter({ hasText: "Reset to repository" });
  assert.deepEqual(await reset.locator("p").allTextContents(), ["Changed elsewhere", articles.kslop.title]);
  assert.deepEqual(await dialog.locator("details").filter({ hasText: "Back soon" }).locator("dl").allTextContents(), ["LockOff → On"]);

  await dialog.getByRole("button", { name: "Restore 5 changes" }).click();
  assert.deepEqual(sent, []);
  await dialog.getByRole("button", { name: "Confirm 5 changes" }).click();
  await dialog.getByText("Backup restored. Live within a minute.").waitFor();
  assert.deepEqual(new Set((await rows(page)).map(([, state]) => state)), new Set(["Restored"]));
  assert.deepEqual(sent.map(([path]) => path).sort(), ["articles/corp", "articles/kslop", "articles/vinskal", "locks", "locks"]);
  assert.equal((await env.SITE_CONTENT.get("articles/kslop", { type: "json" })).value, null);
  assert.deepEqual((await env.SITE_CONTENT.get("articles/vinskal", { type: "json" })).value, data.content.articles.vinskal);
  const { routes } = await env.SITE_CONTENT.get("locks", { type: "json" });
  assert.deepEqual([routes.about.locked, routes.about.note, routes.links.showInNav, routes.world.locked], [true, "Back soon", false, true]);

  assert.equal(await focused(page), "Done");
  await page.keyboard.press("Enter");
  await dialog.waitFor({ state: "detached" });
  assert.equal(await focused(page), "Import backup…");
  await show(page, "articles");
  assert.equal(await page.getByLabel("Summary", { exact: true }).inputValue(), "Restored summary");
  // What was restored is live now, so the same file has nothing left to do.
  await startImport(page);
  await pick(page, data);
  await dialog.getByText("Everything in this file is already live.").waitFor();
  assert.equal(await dialog.getByRole("button", { name: /^Restore/ }).count(), 0);
});

test("a refused file says why, writes nothing, and can be picked again", async t => {
  const { page, data } = await withBackup(t);
  const sent = writes(page);
  await startImport(page);
  const dialog = importer(page);
  for (const [file, reason] of [
    ["{", "This file isn’t valid JSON."],
    [{ ...data, session: "x" }, "Unexpected “session” in the file. A snapshot never has it."],
    [" ".repeat(5 * 1024 * 1024), "This file is too large to be a console snapshot."],
  ]) {
    await pick(page, file);
    await dialog.getByText(reason, { exact: true }).waitFor();
    assert.equal(await dialog.locator("details").count(), 0);
    assert.equal(await dialog.getByRole("button", { name: /^Restore/ }).count(), 0);
  }
  const bytes = Buffer.from(JSON.stringify(data));
  bytes[bytes.indexOf("Back soon")] = 0xff;
  await dialog.locator("input[type=file]").setInputFiles({ name: "broken.json", mimeType: "application/json", buffer: bytes });
  await dialog.getByText(/UTF-8/).waitFor();
  assert.equal(await dialog.getByRole("button", { name: /^Restore/ }).count(), 0);
  await pick(page, "\uFEFF" + JSON.stringify(data));
  await dialog.getByText("4 changes to restore").waitFor();
  assert.deepEqual(sent, []);
});

test("a newer edit to a previewed field needs a new confirmation", async t => {
  const { page, data } = await withBackup(t);
  await startImport(page);
  const dialog = importer(page);
  await pick(page, data);
  await dialog.getByRole("button", { name: "Restore 4 changes" }).click();
  await elsewhere(page, "/admin/articles/corp", { ...articles.corp, summary: "Edited after preview" });
  const sent = writes(page);
  await dialog.getByRole("button", { name: "Confirm 4 changes" }).click();
  await dialog.getByText(/The site changed/).waitFor();
  await dialog.getByText("Edited after preview").waitFor();
  assert.equal(sent.length, 0);
  await dialog.getByRole("button", { name: "Restore 4 changes" }).click();
  await dialog.getByRole("button", { name: "Confirm 4 changes" }).click();
  await dialog.getByRole("button", { name: "Done" }).waitFor();
  assert.equal(sent.length, 4);
});

test("an active restore keeps its dialog through Escape, backdrop and shortcuts", async t => {
  const { page, data } = await withBackup(t);
  await startImport(page);
  const dialog = importer(page);
  await pick(page, data);
  const pending = Promise.withResolvers();
  await page.route(api + "/admin/articles/corp", async route => {
    await pending.promise;
    await route.fallback();
  });
  await dialog.getByRole("button", { name: "Restore 4 changes" }).click();
  const writing = page.waitForRequest(api + "/admin/articles/corp");
  await dialog.getByRole("button", { name: "Confirm 4 changes" }).click();
  await writing;
  try {
    await page.keyboard.press("Escape");
    await page.mouse.click(1, 1);
    for (const key of ["?", "Control+s", "Control+k"]) {
      await page.keyboard.press(key);
      assert.ok(await dialog.isVisible(), key);
    }
    await show(page, "pages");
    assert.ok(await dialog.isVisible(), "navigation");
  } finally {
    pending.resolve();
  }
  await dialog.getByRole("button", { name: "Done" }).click();
});

test("a restore and a refresh update an empty Pages search without losing its filter", async t => {
  const { page, data } = await withBackup(t);
  await show(page, "pages");
  await page.getByLabel("Find a page").fill("about");
  const finder = page.locator(".finder");
  await finder.getByRole("button", { name: /^Locked/ }).click();
  const count = finder.getByRole("status");
  assert.equal(await count.innerText(), "0 of 16");
  await startImport(page);
  await pick(page, data);
  const dialog = importer(page);
  await dialog.getByRole("button", { name: "Restore 4 changes" }).click();
  await dialog.getByRole("button", { name: "Confirm 4 changes" }).click();
  await dialog.getByRole("button", { name: "Done" }).click();
  assert.equal(await count.innerText(), "1 of 16");
  assert.ok(await page.getByRole("switch", { name: "Lock About" }).isChecked());
  await elsewhere(page, "/admin/locks", { routes: { about: { locked: false } } });
  await command(page, "refresh");
  await said(page, "Console data refreshed.");
  assert.equal(await count.innerText(), "0 of 16");
  await page.getByText("No locked page matches “about”.").waitFor();
});

test("a change that the Worker refuses is named, the rest are restored, and it can be tried again", async t => {
  const { page, data, env } = await withBackup(t);
  await startImport(page);
  const dialog = importer(page);
  await pick(page, data);
  await page.route(api + "/admin/articles/corp", route => route.request().method() === "PUT"
    ? route.fulfill({ status: 503, headers: { "Access-Control-Allow-Origin": admin, "Access-Control-Allow-Credentials": "true" }, json: { error: "Service unavailable." } })
    : route.fallback(), { times: 2 });
  await dialog.getByRole("button", { name: "Restore 4 changes" }).click();
  await dialog.getByRole("button", { name: "Confirm 4 changes" }).click();
  await dialog.getByText(`Restored 3 of 4. Not restored: ${articles.corp.title} article.`).waitFor();
  const refused = dialog.locator("details").filter({ hasText: "Not restored" });
  assert.equal(await refused.count(), 1);
  await refused.getByText("Service unavailable.").waitFor();
  assert.equal(await env.SITE_CONTENT.get("articles/corp", { type: "json" }), null);
  assert.ok((await env.SITE_CONTENT.get("articles/vinskal", { type: "json" })).value);
  await page.unroute(api + "/admin/articles/corp");
  await elsewhere(page, "/admin/locks", { routes: { about: { note: "Changed after restore" } } });
  const sent = writes(page);
  await dialog.getByRole("button", { name: "Restore 1 change" }).click();
  await dialog.getByRole("button", { name: "Confirm 1 change" }).click();
  await dialog.getByText("Backup restored. Live within a minute.").waitFor();
  assert.deepEqual(sent, [["articles/corp", data.content.articles.corp]]);
});

test("a restore stops when the Worker is out of reach, stays shut while offline, and goes on from what is live", async t => {
  const { page, data } = await withBackup(t);
  await startImport(page);
  const dialog = importer(page);
  await pick(page, data);
  const sent = writes(page);
  await page.route(api + "/admin/articles/**", route => route.abort());
  await dialog.getByRole("button", { name: "Restore 4 changes" }).click();
  await dialog.getByRole("button", { name: "Confirm 4 changes" }).click();
  await dialog.getByText("Restored 2 of 4, then stopped. Couldn’t reach the Worker. Check your connection and try again.").waitFor();
  assert.equal(sent.length, 3);
  assert.ok(await dialog.getByRole("button", { name: "Restore 2 changes" }).isDisabled());
  await page.unroute(api + "/admin/articles/**");
  await dialog.getByRole("button", { name: "Compare again" }).click();
  await dialog.getByText("2 changes to restore").waitFor();
  assert.equal(await dialog.locator("details").count(), 2);
  assert.ok(await dialog.getByRole("button", { name: "Restore 2 changes" }).isEnabled());
});

test("nothing is written once the session has ended, and a restore it cuts short says how far it got", async t => {
  const { page, data } = await withBackup(t);
  const end = () => page.evaluate(url => fetch(url, { method: "POST", credentials: "include" }), api + "/admin/logout");
  await startImport(page);
  await pick(page, data);
  const sent = writes(page);
  await page.route(api + "/admin/articles/corp", async route => { await end(); await route.fallback(); });
  await importer(page).getByRole("button", { name: "Restore 4 changes" }).click();
  await importer(page).getByRole("button", { name: "Confirm 4 changes" }).click();
  await said(page, "Restored 2 of 4, then stopped. Sign in again and import the file once more.");
  await page.getByLabel("Admin passphrase").waitFor();
  assert.deepEqual(sent.map(([path]) => path), ["locks", "locks", "articles/corp"]);
});

test("a session that ended before the confirmation sends no change at all", async t => {
  const { page, data } = await withBackup(t);
  await startImport(page);
  await pick(page, data);
  await importer(page).getByRole("button", { name: "Restore 4 changes" }).waitFor();
  const sent = writes(page);
  await page.evaluate(url => fetch(url, { method: "POST", credentials: "include" }), api + "/admin/logout");
  await importer(page).getByRole("button", { name: "Restore 4 changes" }).click();
  await importer(page).getByRole("button", { name: "Confirm 4 changes" }).click();
  await page.getByLabel("Admin passphrase").waitFor();
  assert.deepEqual(sent, []);
});

/** The backup above, and in it three changed games and a rearranged rack. */
async function withWorld(t, options) {
  const opened = await withBackup(t, options);
  const { page, data } = opened;
  const [first, second, ...rest] = data.content.games;
  const removed = rest.pop();
  data.content.games = [{ ...second, featuredRank: 1 }, { ...first, featuredRank: 2, note: "Restored note" }, ...rest].map((game, order) => ({ ...game, order }));
  data.content.rack = { pinned: ["list2"], hidden: ["list0"], order: ["list2", "list0", "list1"] };
  await startImport(page);
  await pick(page, data);
  const dialog = importer(page);
  await dialog.getByText("10 changes to restore").waitFor();
  const press = async (count, sections = "changes") => {
    await dialog.getByRole("button", { name: `Restore ${count} ${sections}` }).click();
    await dialog.getByRole("button", { name: `Confirm ${count} ${sections}` }).click();
  };
  return { ...opened, dialog, first, second, removed, press, section: name => dialog.getByRole("checkbox", { name }) };
}

test("restoring the edits already in both drafts clears their save bars", async t => {
  const { page, data } = await withBackup(t);
  await show(page, "games");
  await page.getByRole("button", { name: `Move ${games[0].title} down` }).click();
  const [first, second] = data.content.games;
  data.content.games.splice(0, 2, { ...second, order: 0 }, { ...first, order: 1 });
  await show(page, "rack");
  const pins = page.getByRole("button", { name: "Pin", exact: true });
  await pins.nth(1).click();
  await pins.first().click();
  data.content.rack.pinned = ["list0", "list1"];
  assert.equal(await page.locator(".savebar").count(), 2);
  await startImport(page);
  await pick(page, data);
  const dialog = importer(page);
  await dialog.getByRole("button", { name: "Restore 6 changes" }).click();
  await dialog.getByRole("button", { name: "Confirm 6 changes" }).click();
  await dialog.getByRole("button", { name: "Done" }).click();
  assert.equal(await page.locator(".savebar").count(), 0);
});

test("the games and the rack show what changes, and the editors have it as soon as it is restored", async t => {
  const { page, env, data, dialog, first, second, removed, press } = await withWorld(t);
  assert.deepEqual((await rows(page)).slice(4), [[second.title, "1 field"], [first.title, "2 fields"], [removed.title, "Removed"], ["Order", "Reordered"], ["Shelves", "2 playlists"], ["Order", "Reordered"]]);
  const rack = dialog.getByRole("region", { name: "CD Rack" });
  await rack.getByText("Sunday drive · Night shift · After hours").waitFor();
  assert.deepEqual(await rack.locator("dl > div").allTextContents(), ["Sunday driveVisible → Pinned", "Night shiftVisible → Hidden"]);
  await dialog.getByText(`Already the same: 14 pages, 10 articles, and ${games.length - 3} games.`).waitFor();
  const sent = writes(page);
  await press(10);
  await dialog.getByText("Backup restored. Live within a minute.").waitFor();
  assert.deepEqual(sent.slice(-2), [["games", data.content.games], ["playlists", data.content.rack]]);
  assert.deepEqual((await env.SITE_CONTENT.get("games", { type: "json" })).value, data.content.games);
  assert.deepEqual((await env.SITE_CONTENT.get("playlists", { type: "json" })).value, data.content.rack);
  await page.keyboard.press("Enter");
  await dialog.waitFor({ state: "detached" });
  await show(page, "games");
  assert.deepEqual(await page.locator(".entry .item > span:first-of-type").allTextContents(), data.content.games.map(({ title }) => title));
  assert.equal(await page.locator(".ranks select").first().inputValue(), second.id);
  await show(page, "rack");
  assert.deepEqual(await page.locator(".playlist strong").allTextContents(), ["Sunday drive", "Night shift", "After hours"]);
  assert.equal(await page.locator(".playlist").first().getByRole("button", { name: "Pinned" }).getAttribute("aria-pressed"), "true");
  assert.equal(await page.locator(".savebar").count(), 0);
});

test("only the checked sections are restored, and the rest can follow", async t => {
  const { page, dialog, press, section } = await withWorld(t);
  const sent = writes(page);
  const names = ["Pages", "Articles", "World Games", "CD Rack"];
  for (const name of names) assert.ok(await section(name).isChecked(), name);
  for (const name of names) await section(name).uncheck();
  await dialog.getByText("Nothing selected. Check a section to restore it.").waitFor();
  assert.ok(await dialog.getByRole("button", { name: "Restore 0 changes" }).isDisabled());
  assert.equal(await dialog.locator("details").count(), 0);

  await section("Articles").check();
  // An armed button was armed for another selection.
  await dialog.getByRole("button", { name: "Restore 2 changes" }).click();
  await section("CD Rack").focus();
  await page.keyboard.press("Space");
  await dialog.getByRole("button", { name: "Restore 4 changes" }).waitFor();
  assert.deepEqual(sent, []);
  await press(4);
  await dialog.getByText("Selected sections restored. Live within a minute.").waitFor();
  assert.deepEqual(sent.map(([path]) => path), ["articles/corp", "articles/vinskal", "playlists"]);
  assert.equal(await focused(page), "Done");
  assert.ok(await section("Articles").isDisabled());

  // Going back and forth doesn't take the keyboard to the button.
  await section("World Games").focus();
  for (const button of ["Restore 4 changes", "Done"]) {
    await page.keyboard.press("Space");
    await dialog.getByRole("button", { name: button }).waitFor();
    assert.ok(await section("World Games").evaluate(el => el === document.activeElement), button);
  }
  await section("World Games").check();
  await section("Pages").check();
  await elsewhere(page, "/admin/playlists", { pinned: [], hidden: [], order: [] });
  await elsewhere(page, "/admin/games", games.map((game, i) => i ? game : { ...game, note: "A later edit" }));
  sent.length = 0;
  await press(6);
  await dialog.getByText("A later edit").waitFor();
  assert.ok(await section("CD Rack").isDisabled());
  await press(6);
  await dialog.getByText("Selected sections restored. Live within a minute.").waitFor();
  assert.deepEqual(sent.map(([path]) => path), ["locks", "locks", "games"]);
});

test("a game or a rack that changed after the preview needs a new confirmation, unless its section stays as it is", async t => {
  const { page, data, dialog, press, section } = await withWorld(t);
  for (const name of ["Pages", "Articles"]) await section(name).uncheck();
  const newer = games.map((game, i) => i ? game : { ...game, note: "Edited after preview" });
  await elsewhere(page, "/admin/games", newer);
  const sent = writes(page);
  await press(6);
  await dialog.getByText("The site changed. Review the updated preview before restoring.").waitFor();
  await dialog.getByText("Edited after preview").waitFor();
  assert.equal(await section("Pages").isChecked(), false);
  await elsewhere(page, "/admin/playlists", { pinned: ["list1"], hidden: [], order: [] });
  sent.length = 0;
  await press(6);
  await dialog.getByText("Pinned → Visible").waitFor();
  assert.deepEqual(sent, []);

  await section("World Games").uncheck();
  await elsewhere(page, "/admin/games", games);
  sent.length = 0;
  await press(2);
  await dialog.getByText("Selected sections restored. Live within a minute.").waitFor();
  assert.deepEqual(sent, [["playlists", data.content.rack]]);
});

test("a refused games save fails as one, and only it is sent again", async t => {
  const { page, env, data, dialog, press, section } = await withWorld(t);
  await section("Articles").uncheck();
  await page.route(api + "/admin/games", route => route.request().method() === "PUT"
    ? route.fulfill({ status: 503, headers: { "Access-Control-Allow-Origin": admin, "Access-Control-Allow-Credentials": "true" }, json: { error: "Service unavailable." } })
    : route.fallback());
  await press(8);
  await dialog.getByText("Restored 4 of 8. Not restored: World Games.").waitFor();
  assert.equal(await dialog.getByRole("region", { name: "World Games" }).getByText("Not restored").count(), 4);
  assert.equal(await env.SITE_CONTENT.get("games", { type: "json" }), null);
  assert.ok(await section("CD Rack").isDisabled());
  await page.unroute(api + "/admin/games");
  const sent = writes(page);
  await press(4);
  await dialog.getByText("Selected sections restored. Live within a minute.").waitFor();
  assert.deepEqual(sent, [["games", data.content.games]]);
});

test("the sections can't change while a restore is out, and one that loses the Worker goes on from the rack", async t => {
  const { page, data, dialog, press, section } = await withWorld(t);
  await section("Pages").uncheck();
  const pending = Promise.withResolvers();
  await page.route(api + "/admin/playlists", async route => { await pending.promise; await route.abort(); });
  const writing = page.waitForRequest(api + "/admin/playlists");
  await press(8);
  await writing;
  await dialog.getByText("Restored 6 of 8…").waitFor();
  for (const name of ["Pages", "CD Rack"]) assert.ok(await section(name).isDisabled(), name);
  await page.keyboard.press("Escape");
  assert.ok(await dialog.isVisible());
  pending.resolve();
  await dialog.getByText("Restored 6 of 8, then stopped. Couldn’t reach the Worker. Check your connection and try again.").waitFor();
  assert.ok(await dialog.getByRole("button", { name: "Restore 2 changes" }).isDisabled());
  await page.unroute(api + "/admin/playlists");
  // Another tab edited the completed games while the rack was offline.
  await elsewhere(page, "/admin/games", games);
  await dialog.getByRole("button", { name: "Compare again" }).click();
  await dialog.getByText("2 changes to restore").waitFor();
  assert.ok(await section("World Games").isDisabled());
  const sent = writes(page);
  await press(2);
  await dialog.getByText("Selected sections restored. Live within a minute.").waitFor();
  assert.deepEqual(sent, [["playlists", data.content.rack]]);
  await page.keyboard.press("Enter");
  await dialog.waitFor({ state: "detached" });

  // A new import can include both the skipped pages and the later games edit.
  await startImport(page);
  await pick(page, data);
  await dialog.getByText("6 changes to restore").waitFor();
  await section("World Games").uncheck();
  await dialog.getByText("2 changes to restore").waitFor();
  await section("Pages").uncheck();
  await dialog.getByRole("button", { name: "Restore 0 changes" }).waitFor();
  await section("Pages").check();
  await press(2);
  await dialog.getByText("Selected sections restored. Live within a minute.").waitFor();
});

test("the route filters combine with the search, count every page, and never move the bar or the focus", async t => {
  const { page } = await signedIn(t);
  await show(page, "pages");
  const finder = page.locator(".finder");
  const chip = name => finder.getByRole("button", { name: new RegExp("^" + name) });
  const field = page.getByLabel("Find a page");
  const total = finder.getByRole("status");
  const boxes = () => finder.locator("input, button[aria-pressed], [role=status]").evaluateAll(all => all.map(el => JSON.stringify(el.getBoundingClientRect())));
  const before = await boxes();
  const ids = () => page.locator(".route").evaluateAll(all => all.map(row => row.id.slice("pages/".length)).sort());
  for (const [name, query, left, count] of [
    ["Locked", "", ["cyberworlds", "fuhdev", "world"], "3 of 16"],
    ["Locked", "cyber", ["cyberworlds"], "1 of 16"],
    ["Public", "/work/corp", ["corp"], "1 of 16"],
    ["Public", "about", ["about"], "1 of 16"],
    ["Public", "cyberworlds", [], "0 of 16"],
  ]) {
    await field.fill(query);
    await chip(name).click();
    assert.equal((await focused(page)).replace(/\d+$/, ""), name);
    assert.deepEqual(await ids(), left, name + " " + query);
    assert.equal(await total.innerText(), count);
    if (!query) assert.deepEqual(await boxes(), before);
  }
  assert.equal(await total.locator("> span").evaluate(el => getComputedStyle(el).fontVariantNumeric), "tabular-nums");
  await page.getByRole("button", { name: "Show all pages" }).click();
  assert.equal(await focused(page), "Find a page");
  assert.equal(await chip("All").getAttribute("aria-pressed"), "true");
  assert.equal(await total.innerText(), "16");
  assert.deepEqual(await boxes(), before);
  // A page that stops matching stays until the filter is used again.
  await chip("Locked").click();
  await page.getByRole("switch", { name: "Lock World" }).click();
  await said(page, "World is unlocked.");
  assert.equal(await page.locator(".route").count(), 3);
});

const listOf = (page, name) => page.locator(".orders > section").filter({ has: page.getByRole("heading", { name: name + " order", exact: true }) });
const namesIn = list => list.locator("strong").allInnerTexts();

test("Landing and Work are ordered apart, each move is live at once, and a reset or a move back is the default", async t => {
  const { page, env } = await signedIn(t);
  const saved = async () => (await env.SITE_CONTENT.get("locks", { type: "json" })).order;
  const [home, work] = [listOf(page, "Landing"), listOf(page, "Work")];
  await command(page, "reorder");
  await page.waitForFunction(() => document.activeElement.id === "pages/order");
  const titles = projects.map(slug => articles[slug].title);
  assert.deepEqual([await namesIn(home), await namesIn(work)], [titles, titles]);
  assert.ok(await page.getByRole("button", { name: "Reset Landing order" }).isDisabled());
  // A hidden project has a place, but no number.
  assert.deepEqual(await home.locator("li").last().locator("code, div:first-of-type > span > span").allInnerTexts(), ["–", "Hidden", "Locked"]);

  const up = home.getByRole("button", { name: "Move Ridu Station in Landing up" });
  await up.focus();
  await page.keyboard.press("Enter");
  // The next press doesn't wait for the first one's answer.
  await page.keyboard.press("Enter");
  await said(page, "Landing order saved.");
  assert.deepEqual((await namesIn(home)).slice(0, 3), ["Ridu Station", "Vinskal", "Corp"]);
  assert.deepEqual(await namesIn(work), titles);
  while ((await saved()).home[0] !== "ridu-station") await page.waitForTimeout(20);
  assert.deepEqual(await saved(), { home: ["ridu-station", "vinskal", "corp", ...projects.slice(3)], work: [] });

  await work.getByRole("button", { name: "Move kslop in Work up" }).click();
  await said(page, "Work order saved.");
  assert.equal((await saved()).work.indexOf("kslop"), 9);
  await work.getByRole("button", { name: "Move kslop in Work down" }).click();
  await page.waitForFunction(() => [...document.querySelectorAll(".orders button")].find(b => b.textContent === "Reset Work order").disabled);
  while ((await saved()).work.length) await page.waitForTimeout(20);

  // Showing pages again is another reset.
  await page.getByRole("button", { name: "Reset visibility to defaults" }).click();
  await page.getByRole("button", { name: "Confirm reset" }).click();
  await said(page, "Every page is back to its defaults.");
  assert.equal((await saved()).home[0], "ridu-station");
  await page.getByRole("button", { name: "Reset Landing order" }).click();
  await page.getByRole("button", { name: "Confirm reset" }).click();
  await said(page, "Landing is back to its default order.");
  assert.deepEqual(await saved(), { home: [], work: [] });
  assert.deepEqual(await namesIn(home), titles);

  // A refused move is taken back.
  await page.route(api + "/admin/locks", route => route.abort(), { times: 1 });
  await home.getByRole("button", { name: "Move Corp in Landing up" }).click();
  await page.locator(".toast [data-failed]").waitFor();
  assert.deepEqual(await namesIn(home), titles);
});

test("a snapshot brings back both orders after a reset, and shows them as titles first", async t => {
  const { page, env } = await signedIn(t);
  const order = { home: ["kslop", "corp"], work: ["seoulwalk", ...projects.filter(slug => slug !== "seoulwalk")] };
  await elsewhere(page, "/admin/locks", { order });
  await command(page, "refresh");
  await said(page, "Console data refreshed.");
  await show(page, "pages");
  assert.deepEqual((await namesIn(listOf(page, "Landing"))).slice(0, 4), ["kslop", "Corp", "Vinskal", "Ridu Station"]);
  const [file] = await Promise.all([page.waitForEvent("download"), command(page, "export snapshot")]);
  const data = JSON.parse(readFileSync(await file.path(), "utf8"));
  assert.deepEqual(data.locks.order, order);
  await elsewhere(page, "/admin/locks", { order: { home: [], work: [] } });
  await startImport(page);
  await pick(page, data);
  const dialog = importer(page);
  await dialog.getByText("2 changes to restore").waitFor();
  assert.deepEqual(await rows(page), [["Landing order", "Reordered"], ["Work order", "Reordered"]]);
  assert.deepEqual(await dialog.locator("details").first().locator("p").allTextContents(), ["Default order", "kslop · Corp"]);
  await dialog.getByRole("button", { name: "Restore 2 changes" }).click();
  await dialog.getByRole("button", { name: "Confirm 2 changes" }).click();
  await dialog.getByRole("button", { name: "Done" }).click();
  assert.deepEqual((await env.SITE_CONTENT.get("locks", { type: "json" })).order, order);
  assert.equal((await namesIn(listOf(page, "Work")))[0], "SeoulWalk");
});

/** Everything pressable whose own area, measured by what a finger there would hit, is under 44px. */
const small = page => page.evaluate(() => {
  const scope = document.querySelector("dialog[open]") ?? document.querySelector(":popover-open") ?? document;
  return [...scope.querySelectorAll("a[href], button:enabled, summary, input:enabled, select, textarea, [role=option]")].filter(el => el.checkVisibility()).flatMap(el => {
    el.scrollIntoView({ block: "center" });
    const { x, y, width, height } = el.getBoundingClientRect();
    const at = (dx, dy) => {
      const hit = document.elementFromPoint(x + width / 2 + dx, y + height / 2 + dy);
      return !!hit && (el.contains(hit) || !!hit.closest("label")?.contains(el));
    };
    const reach = (dx, dy) => { let n = 0; while (n < 44 && at(dx * (n + 1), dy * (n + 1))) n++; return n; };
    const size = [reach(-1, 0) + reach(1, 0) + 1, reach(0, -1) + reach(0, 1) + 1];
    return Math.min(...size) < 44 ? [`${el.ariaLabel || el.textContent || el.type} ${size.join("x")}`] : [];
  });
});

test("nothing on a phone overflows or is too small for a finger", { timeout: 60000 }, async t => {
  const { page, env, palette } = await open(t, phone);
  const fits = async where => {
    const loose = await page.locator("section section > :first-child").evaluateAll(heads => heads.filter(el => el.scrollWidth > el.clientWidth).map(el => el.textContent));
    assert.deepEqual(loose, [], where + " has a card head wider than its card");
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390, where + " overflows");
    assert.deepEqual(await small(page), [], where);
  };
  await fits("sign-in");
  await page.getByLabel("Admin passphrase").fill(env.ADMIN_SECRET);
  await page.getByRole("button", { name: "Sign in" }).tap();
  await title(page, "Overview").waitFor();
  await page.getByText("Night shift").waitFor({ state: "attached" });
  for (const view of views) {
    await show(page, view);
    await fits(view);
  }
  await show(page, "articles");
  await page.getByLabel("Lead", { exact: true }).fill("x".repeat(4400));
  await page.getByLabel("Section 1 caption", { exact: true }).fill("Edited");
  await page.locator(".changes summary").tap();
  await fits("an edited article");
  for (const [view, label] of [["overview", "Filter pages"], ["access", "Find a passkey"], ["rack", "Find a playlist"]]) {
    await show(page, view);
    const field = page.getByLabel(label);
    const before = await field.boundingBox();
    await field.fill("n");
    assert.equal((await field.boundingBox()).width, before.width);
    await fits("a filter in " + view);
  }

  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  assert.equal((await page.locator(".topbar").boundingBox()).y, 0);
  await page.getByRole("button", { name: "Go to or do" }).tap();
  await fits("palette");
  await palette.getByRole("button", { name: "Close" }).tap();
  await palette.waitFor({ state: "detached" });

  await page.getByRole("button", { name: "Go to or do" }).tap();
  await palette.getByRole("combobox").fill("shortcuts");
  await palette.getByRole("option").tap();
  await page.locator(".shortcuts").waitFor();
  await fits("shortcuts");
  await page.locator(".shortcuts").getByRole("button", { name: "Close" }).tap();
  await page.locator(".shortcuts").waitFor({ state: "detached" });

  await show(page, "overview");
  await page.getByRole("button", { name: "Import backup…" }).tap();
  await importer(page).waitFor();
  await fits("import");
  const locks = Object.fromEntries(["about", "links"].map(route => [route, { locked: true, note: "x".repeat(160) }]));
  await pick(page, { version: 1, exportedAt: "2026-12-01T12:00:00.000Z", locks: { updatedAt: null, routes: locks }, content: {
    updatedAt: null, articles: { corp: { ...articles.corp, lead: "x".repeat(4400) } }, rack: { pinned: ["list0"], hidden: ["x".repeat(64)], order: ["x".repeat(64), "list0"] },
    games: games.map((game, i) => i ? game : { ...game, title: "x".repeat(120), coverUrl: "https://site.test/" + "x".repeat(400) }),
  } }, "a-snapshot-with-quite-a-long-name-that-has-to-wrap-somewhere.json");
  await importer(page).getByText("6 changes to restore").waitFor();
  await fits("an import to restore");
  assert.equal(await importer(page).evaluate(el => [...el.querySelectorAll("*")].some(child => child.scrollWidth > el.clientWidth)), false);
  await importer(page).getByRole("button", { name: "Close" }).tap();
  await importer(page).waitFor({ state: "detached" });

  const drawer = page.getByRole("navigation", { name: "Console" });
  await page.getByRole("button", { name: "Menu" }).tap();
  await drawer.waitFor();
  await fits("drawer");
  await page.keyboard.press("Escape");
  await drawer.waitFor({ state: "hidden" });
  assert.equal(await focused(page), "Menu");
  await page.getByRole("button", { name: "Menu" }).tap();
  await drawer.getByRole("link", { name: "Pages" }).tap();
  await title(page, "Pages").waitFor();
  await drawer.waitFor({ state: "hidden" });

  // Every switch stands at the right of its half of the row.
  const edges = await page.locator(".route").first().getByRole("switch").evaluateAll(all => all.map(el => Math.round(el.getBoundingClientRect().right)));
  assert.equal(new Set(edges).size, 2);
});

test("everything the keyboard reaches shows a ring", async t => {
  const { page } = await signedIn(t);
  for (const view of views) {
    await show(page, view);
    await page.evaluate(() => { document.activeElement.blur(); scrollTo(0, 0); });
    for (let i = 0; i < 40; i++) {
      await page.keyboard.press("Tab");
      const bare = await page.evaluate(() => {
        const el = document.activeElement;
        return el !== document.body && getComputedStyle(el).outlineStyle === "none" ? el.ariaLabel || el.textContent : "";
      });
      assert.equal(bare, "", view);
    }
  }
});

for (const engine of ["chromium", "webkit"]) {
  for (const [label, viewportOpts] of [["desktop 1440x900", undefined], ["mobile 390x844", phone]]) {
    test(`diff, meters, revert, shortcut precedence and secret-free snapshot (${engine}, ${label})`, async t => {
      const { page, env, devices, palette } = await signedIn(t, viewportOpts, { engine });
      const mobile = !!viewportOpts;
      const base = articles.corp;

      // 1. Per-field character-limit meters (normal / >=85% amber / >limit red blocking save).
      await show(page, "articles");
      const headline = page.getByLabel("Headline", { exact: true });
      const headlineMeter = page.locator(".copy").filter({ has: headline }).locator(".meter");
      const summary = page.getByLabel("Summary", { exact: true });
      const caption = page.getByLabel("Section 1 caption", { exact: true });
      const saveBtn = page.getByRole("button", { name: "Save article" });

      let articlePuts = 0;
      await page.route(api + "/admin/articles/corp", async route => {
        if (route.request().method() === "PUT") articlePuts++;
        await route.fallback();
      });

      await headline.fill("a".repeat(169));
      await headlineMeter.getByText("169 / 200", { exact: true }).waitFor();
      assert.equal(await headlineMeter.getAttribute("data-tone"), null);
      assert.equal(await saveBtn.isEnabled(), true);

      await headline.fill("a".repeat(170));
      await headlineMeter.getByText("170 / 200", { exact: true }).waitFor();
      assert.equal(await headlineMeter.getAttribute("data-tone"), "amber");
      assert.equal(await saveBtn.isEnabled(), true);

      await headline.fill("a".repeat(201));
      await headlineMeter.getByText("201 / 200", { exact: true }).waitFor();
      assert.equal(await headlineMeter.getAttribute("data-tone"), "red");
      assert.equal(await saveBtn.isDisabled(), true);
      await page.getByRole("alert").getByText("Shorten the field to 200 characters", { exact: true }).waitFor();
      await page.keyboard.press("Control+s");
      assert.equal(articlePuts, 0);

      // Restore Headline back to repo default, then edit Summary and Section 1 caption.
      await headline.fill(base.title);
      await summary.fill(base.summary + " Extra line.");
      await caption.fill("Updated caption");

      // 2. Collapsible "Changes vs. repo" panel: collapsed mounts zero rows, expanded shows accurate diff.
      const panel = page.locator(".changes");
      await panel.getByText("Changes vs. repo 2", { exact: true }).waitFor();
      assert.equal(await panel.locator("li").count(), 0);

      await panel.locator("summary").click();
      await panel.locator("li").nth(1).waitFor();
      assert.deepEqual(await panel.getByRole("heading").allTextContents(), ["Summary", "Section 1 caption"]);
      const summaryRow = panel.getByRole("listitem").filter({ has: page.getByRole("heading", { name: "Summary", exact: true }) });
      assert.deepEqual(await summaryRow.locator("p").allTextContents(), [base.summary, base.summary + " Extra line."]);
      assert.deepEqual(await summaryRow.locator("mark").allTextContents(), ["", " Extra line."]);

      // Collapsing unmounts diff rows again.
      await panel.locator("summary").click();
      assert.equal(await panel.locator("li").count(), 0);
      await panel.locator("summary").click();
      await panel.locator("li").nth(1).waitFor();

      // 3. Per-field Revert restores only the targeted field while keeping other edits intact.
      await page.getByTitle("Revert Summary", { exact: true }).click();
      await panel.getByText("Changes vs. repo 1", { exact: true }).waitFor();
      assert.equal(await summary.inputValue(), base.summary);
      assert.equal(await caption.inputValue(), "Updated caption");
      assert.deepEqual(await panel.getByRole("heading").allTextContents(), ["Section 1 caption"]);

      // 4. Cmd/Ctrl+S vs ? shortcuts sheet vs Cmd/Ctrl+K palette precedence & mutual exclusion.
      const sheet = page.locator(".shortcuts");
      // Typing '?' inside a textarea must NOT open the shortcuts sheet.
      await caption.focus();
      await page.keyboard.type("?");
      assert.equal(await sheet.count(), 0);
      await caption.fill("Updated caption");

      // Outside a field, '?' opens shortcuts; Cmd/Ctrl+S does not fire while shortcuts is up.
      await page.locator("#article h2").first().click();
      await page.keyboard.press("?");
      await sheet.waitFor();
      await page.keyboard.press("Control+s");
      assert.equal(articlePuts, 0);

      // Cmd/Ctrl+K replaces shortcuts with palette (mutual exclusion: only 1 dialog open).
      await page.keyboard.press("Control+k");
      await palette.waitFor();
      await sheet.waitFor({ state: "detached" });
      assert.equal(await page.locator("dialog[open]").count(), 1);
      // '?' inside palette input does not open shortcuts; Cmd/Ctrl+S does not save while palette is up.
      await page.keyboard.type("?");
      assert.equal(await sheet.count(), 0);
      await page.keyboard.press("Control+s");
      assert.equal(articlePuts, 0);
      await page.keyboard.press("Escape");
      await palette.waitFor({ state: "detached" });

      // With no dialog open, Cmd/Ctrl+S saves the valid draft once.
      const savedReq = page.waitForRequest(req => req.url().endsWith("/admin/articles/corp") && req.method() === "PUT");
      await page.keyboard.press(engine === "webkit" ? "Meta+s" : "Control+s");
      await savedReq;
      await page.locator(".articles .savebar").waitFor({ state: "detached" });
      assert.equal(articlePuts, 1);

      // 5. Secret-free JSON snapshot export payload validation (saved edits included, unsaved draft excluded, zero secrets).
      await summary.fill("Unsaved draft excluded from snapshot");
      await show(page, "overview");
      const [download] = await Promise.all([
        page.waitForEvent("download"),
        page.getByRole("button", { name: "Export snapshot", exact: true }).click(),
      ]);
      const stream = await download.createReadStream();
      const chunks = [];
      for await (const chunk of stream) chunks.push(chunk);
      const text = Buffer.concat(chunks).toString("utf8");
      const data = JSON.parse(text);
      assert.equal(download.suggestedFilename(), `kaush-site-console-snapshot-${data.exportedAt.slice(0, 10)}.json`);
      assert.equal(text, JSON.stringify(data, null, 2));
      assert.deepEqual(Object.keys(data), ["version", "exportedAt", "locks", "content"]);
      assert.deepEqual(Object.keys(data.locks), ["updatedAt", "routes", "order"]);
      assert.deepEqual(Object.keys(data.content), ["updatedAt", "articles", "games", "rack"]);
      assert.equal(data.content.articles.corp.frames[0].caption, "Updated caption");
      assert.equal(data.content.articles.corp.summary, base.summary);
      const cookies = (await page.context().cookies()).map(c => c.value).filter(Boolean);
      assert.ok(cookies.length > 0, "expected session cookie during sign-in");
      for (const secret of [
        env.ADMIN_SECRET,
        ...cookies,
        ...devices.flatMap(({ id, label: devLabel }) => [id, devLabel]),
        "cookie", "authorization", "passkey", "credential", "token", "expiresAt",
      ]) {
        assert.ok(!text.toLowerCase().includes(secret.toLowerCase()), `snapshot leaked ${secret}`);
      }
      if (mobile) {
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390, "mobile overflow");
      }
    });
  }
}

const cors = { "Access-Control-Allow-Origin": admin, "Access-Control-Allow-Credentials": "true" };

const music = "https://api.site.test:8792";
/** Takes the Spotify Worker over. `answer` is a status, "down" or "up", and can change between requests. */
async function spotify(page, answer) {
  const state = { answer, asked: [] };
  await page.route(music + "/**", route => {
    const request = route.request();
    state.asked.push(request.method() + " " + new URL(request.url()).pathname);
    if (state.answer === "up") return route.fallback();
    if (state.answer === "down") return route.abort();
    return route.fulfill({ status: state.answer, headers: { "Access-Control-Allow-Origin": admin }, json: { error: "Playlists unavailable" } });
  });
  return state;
}
const wide = page => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
/** The menu's links, out of their drawer on a phone. */
async function menu(page) {
  const nav = page.getByRole("navigation", { name: "Console" });
  if (!await nav.isVisible()) await page.getByRole("button", { name: "Menu" }).click();
  return nav.getByRole("link");
}

for (const engine of ["chromium", "webkit"]) {
  for (const [label, options] of [["desktop", undefined], ["phone", phone]]) {
    test(`the palette fits short results and scrolls to the keyboard selection (${engine}, ${label})`, async t => {
      const { page, palette, selected } = await signedIn(t, options, { engine });
      await page.keyboard.press("Meta+k");
      const input = palette.getByRole("combobox");
      const list = palette.getByRole("listbox");
      const size = () => list.evaluate(el => [el.clientHeight, el.scrollHeight]);
      const [height, content] = await size();
      assert.ok(height > 400 && height < content, `list shows ${height} of ${content}px`);
      assert.equal(await palette.evaluate(el => el.offsetHeight), 560);
      const box = await list.boundingBox();
      const stationary = () => page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      if (!options) {
        await stationary();
        await page.mouse.move(box.x + box.width / 2, box.y + box.height - 5);
        await page.evaluate(() => new Promise(requestAnimationFrame));
        assert.equal(await list.evaluate(el => el.scrollTop), 0, "hover leaves the item under the pointer");
        await stationary();
      }
      for (const [key, name] of [["End", "Open build history"], ["Home", "Overview"]]) {
        await input.press(key);
        await page.waitForFunction(end => {
          const list = document.querySelector('.palette [role="listbox"]');
          return end ? list.scrollTop + list.clientHeight >= list.scrollHeight : list.scrollTop < 10;
        }, key === "End");
        // WebKit sends a mousemove at the same coordinates when the list scrolls under the pointer.
        if (!options) await stationary();
        assert.equal(await selected.locator("span").first().innerText(), name);
        const row = await selected.boundingBox();
        assert.ok(row.y >= box.y && row.y + row.height <= box.y + box.height);
      }
      if (!options) {
        await list.getByRole("option", { name: "Pages", exact: true }).hover();
        assert.equal(await selected.locator("span").first().innerText(), "Pages");
      }
      await input.fill("refresh");
      assert.equal(await list.getByRole("option").count(), 1);
      const [short, total] = await size();
      assert.ok(short < height && short === total);
      await input.fill("zzz");
      await list.getByText("Nothing matches “zzz”.").waitFor();
      const [empty, message] = await size();
      assert.equal(empty, message);
    });

    test(`Live services tells a healthy Spotify Worker from one that fails or doesn't answer (${engine}, ${label})`, async t => {
      const { page } = await signedIn(t, options, { engine });
      const row = page.locator(".games-up > li").filter({ hasText: "Spotify Worker" });
      const check = page.getByRole("button", { name: "Check again" });
      await row.getByText(/^\d+ ms$/).waitFor();
      const feed = await spotify(page, 502);
      await check.click();
      await row.getByText("502", { exact: true }).waitFor();
      assert.equal(await row.locator("[data-tone]").getAttribute("data-tone"), "red");
      // The Worker refuses HEAD, and tells what is playing at its root alone.
      assert.deepEqual(feed.asked, ["GET /"]);
      assert.equal(await wide(page), 0);
      feed.answer = "down";
      await check.click();
      await row.getByText("No answer", { exact: true }).waitFor();
      feed.answer = "up";
      await check.click();
      await row.getByText(/^\d+ ms$/).waitFor();
      assert.equal(await page.locator(".games-up > li").filter({ hasText: /\d+ ms/ }).count(), 8);
    });

    test(`the services say when a whole round last answered, without moving their card (${engine}, ${label})`, async t => {
      const { page, env } = await open(t, options, { engine });
      const asked = [];
      let held = Promise.withResolvers();
      await page.route("https://kaushrajesh.com/ThorDDD/", async route => {
        asked.push(route.request().method());
        await held.promise;
        await route.fallback();
      });
      // In the past, where no session has ended yet.
      await page.clock.setFixedTime(new Date(2026, 0, 28, 14, 5));
      await page.getByLabel("Admin passphrase").fill(env.ADMIN_SECRET);
      await page.getByRole("button", { name: "Sign in" }).click();
      const rows = page.locator(".games-up > li");
      const head = page.locator(".overview section > :first-child").filter({ has: page.getByRole("heading", { name: "Live services" }) });
      // The note's room and the button's: a narrower note wraps, and moves all below it.
      const size = () => head.evaluate(el => [...el.children].map(half => [half.offsetWidth, half.offsetHeight]));
      await rows.filter({ hasText: /\d+ ms/ }).nth(6).waitFor();
      await rows.filter({ hasText: "ThorDDD" }).getByText("Checking").waitFor();
      assert.equal(await head.getByText(/^Checked/).count(), 0);
      const before = await size();
      held.resolve();
      const first = head.getByText(/^Checked 2:05\sPM$/);
      await first.waitFor();
      assert.deepEqual(await size(), before);
      assert.equal(await first.evaluate(el => getComputedStyle(el).fontVariantNumeric), "tabular-nums");
      // The last row is full, and a phone has one column.
      const edges = await rows.evaluateAll(all => all.map(row => Math.round(row.getBoundingClientRect().right)));
      assert.equal(edges.at(-1), Math.max(...edges));
      assert.equal(new Set(edges).size, options ? 1 : 3);

      held = Promise.withResolvers();
      await page.clock.setFixedTime(new Date(2026, 0, 28, 15, 7));
      const check = page.getByRole("button", { name: "Check again" });
      const again = page.waitForRequest("https://kaushrajesh.com/ThorDDD/");
      await check.click();
      await again;
      assert.equal(await check.getAttribute("aria-busy"), "true");
      assert.equal(await first.count(), 1);
      held.resolve();
      await head.getByText(/^Checked 3:07\sPM$/).waitFor();
      assert.deepEqual(asked, ["HEAD", "HEAD"]);
    });

    test(`a draft shows on its workspace in the menu and the palette until it is saved or dropped (${engine}, ${label})`, async t => {
      const { page, palette } = await signedIn(t, options, { engine });
      const inMenu = async drafts => {
        // An editor tells the menu a moment after it has changed.
        await page.waitForFunction(count => document.querySelectorAll("#console-nav .todo").length === count, drafts);
        const links = await menu(page);
        const marked = links.filter({ has: page.getByRole("img", { name: "Unsaved changes", exact: true }) });
        const found = {
          boxes: await links.evaluateAll(all => all.map(link => JSON.stringify(link.getBoundingClientRect()))),
          marked: await marked.allInnerTexts(),
          inks: await marked.getByRole("img").evaluateAll(all => all.map(dot => getComputedStyle(dot).backgroundColor)),
          current: await links.and(page.locator("[aria-current=page]")).allInnerTexts(),
        };
        if (options) await page.keyboard.press("Escape");
        return found;
      };
      /** What the palette marks, and what each word finds. */
      const inPalette = async () => {
        await page.keyboard.press("Control+k");
        const all = palette.getByRole("option");
        const label = "> span:first-of-type";
        const found = [await all.filter({ has: page.locator("code", { hasText: /^Unsaved$/ }) }).locator(label).allInnerTexts()];
        for (const word of ["unsaved", "draft"]) {
          await palette.getByRole("combobox").fill(word);
          found.push(await all.locator(label).allInnerTexts());
        }
        await page.keyboard.press("Escape");
        await palette.waitFor({ state: "detached" });
        return found;
      };
      const clean = await inMenu(0);
      assert.deepEqual(clean.marked, []);
      assert.deepEqual(await inPalette(), [[], [], []]);

      await show(page, "pages");
      await page.getByLabel("Cyberworlds lock note").fill("Back soon");
      await show(page, "articles");
      await page.getByLabel("Summary", { exact: true }).fill("A draft.");
      const both = ["Pages", "Articles"];
      assert.deepEqual(await inMenu(2), { boxes: clean.boxes, marked: both, inks: both.map(() => "rgb(245, 165, 36)"), current: ["Articles"] });
      assert.deepEqual(await inPalette(), [both, both, both]);

      await command(page, "draft");
      await title(page, "Pages").waitFor();
      await page.locator('[id="pages/cyberworlds"]').getByRole("button", { name: "Save", exact: true }).click();
      await said(page, "Lock note saved.");
      assert.deepEqual((await inMenu(1)).marked, ["Articles"]);
      assert.deepEqual(await inPalette(), [["Articles"], ["Articles"], ["Articles"]]);
      await command(page, "unsaved");
      await title(page, "Articles").waitFor();
      await page.getByRole("button", { name: "Discard" }).click();
      await page.getByRole("button", { name: "Confirm discard" }).click();
      await page.locator(".articles .savebar").waitFor({ state: "detached" });
      assert.deepEqual((await inMenu(0)).marked, []);
      assert.deepEqual(await inPalette(), [[], [], []]);
    });

    test(`arrows, Home and End move between the menu's links, and only Enter goes there (${engine}, ${label})`, async t => {
      const { page, palette, selected } = await signedIn(t, options, { engine });
      const links = await menu(page);
      const names = await links.allInnerTexts();
      assert.equal(names.length, views.length);
      await links.first().focus();
      const walk = [...names.slice(1), names[0]];
      for (const [key, name] of [...walk.map(name => ["ArrowDown", name]), ["ArrowUp", "CD Rack"], ["ArrowUp", "World Games"], ["Home", "Overview"], ["End", "CD Rack"], ["Home", "Overview"]]) {
        await page.keyboard.press(key);
        assert.equal(await focused(page), name, key);
      }
      for (const modifier of ["Alt", "Control", "Meta", "Shift"]) {
        await page.keyboard.press(modifier + "+ArrowDown");
        assert.equal(await focused(page), "Overview", modifier);
      }
      await links.first().dispatchEvent("keydown", { key: "ArrowDown", isComposing: true });
      assert.equal(await focused(page), "Overview");
      const current = links.and(page.locator("[aria-current=page]"));
      assert.deepEqual([await current.allInnerTexts(), await page.evaluate(() => location.hash)], [["Overview"], ""]);

      // The palette has the arrows while it is up.
      await page.keyboard.press("Control+k");
      await palette.waitFor();
      await page.keyboard.press("ArrowDown");
      assert.equal(await selected.locator("span").first().innerText(), "Pages");
      assert.equal(await focused(page), "Go to or do");
      await page.keyboard.press("Escape");
      await palette.waitFor({ state: "detached" });

      await (await menu(page)).first().focus();
      await page.keyboard.press("ArrowDown");
      await page.keyboard.press("Enter");
      await title(page, "Pages").waitFor();
      assert.equal(await page.evaluate(() => location.hash), "#pages");
      assert.equal(await page.locator("#console-nav [aria-current=page]").textContent(), "Pages");

      // A field keeps its own.
      const field = page.getByLabel("Find a page");
      await field.fill("about");
      await field.press("Home");
      assert.equal(await field.evaluate(el => el.selectionStart), 0);
      await field.press("ArrowDown");
      assert.equal(await focused(page), "Find a page");
    });

    test(`the Edited filter follows the live overrides, and Back finds the row again (${engine}, ${label})`, async t => {
      const { page } = await signedIn(t, options, { engine });
      await show(page, "pages");
      const chip = page.getByRole("group", { name: "Filter" }).getByRole("button", { name: /^Edited/ });
      const counts = n => chip.getByText(String(n), { exact: true }).waitFor();
      const ids = () => page.locator(".route").evaluateAll(all => all.map(row => row.id.slice("pages/".length)).sort());
      await counts(0);
      await chip.click();
      await page.getByText("No edited page matches").waitFor();
      await page.getByRole("button", { name: "Show all pages" }).click();
      assert.equal((await ids()).length, 16);

      for (const slug of ["corp", "kslop"]) await elsewhere(page, "/admin/articles/" + slug, { ...articles[slug], summary: "Saved on the site" });
      await command(page, "refresh");
      await counts(2);
      await chip.click();
      assert.deepEqual(await ids(), ["corp", "kslop"]);
      assert.equal(await wide(page), 0);
      const field = page.getByLabel("Find a page");
      await field.fill("corp");
      assert.deepEqual(await ids(), ["corp"]);
      await field.fill("");

      // A row under the hand that edits it stays, also once its override is gone.
      await page.getByRole("switch", { name: "Lock Corp", exact: true }).click();
      await said(page, "Corp is locked.");
      await elsewhere(page, "/admin/articles/corp", null);
      await command(page, "refresh");
      await counts(1);
      assert.deepEqual(await ids(), ["corp", "kslop"]);

      const back = async () => {
        await page.goBack();
        await title(page, "Pages").waitFor();
        await page.waitForFunction(() => document.activeElement.id === "pages/kslop");
      };
      await page.getByRole("link", { name: "Edit kslop article" }).click();
      await title(page, "Articles").waitFor();
      await back();
      assert.equal(await chip.getAttribute("aria-pressed"), "true");
      assert.deepEqual(await ids(), ["corp", "kslop"]);
      // Its reset takes it out of the filter, which gives way.
      await page.goForward();
      await title(page, "Articles").waitFor();
      await page.getByRole("button", { name: "Reset to Default" }).click();
      await page.getByRole("button", { name: "Confirm reset" }).click();
      await page.getByRole("button", { name: "Undo reset" }).waitFor();
      await back();
      await counts(0);
      assert.equal((await ids()).length, 16);
    });

    test(`however a passkey's rename ends, the focus goes back to its row (${engine}, ${label})`, async t => {
      const { page, devices } = await signedIn(t, options, { engine });
      await show(page, "access");
      const row = page.locator('[id="access/bbbbbbbb2222"]');
      const rename = row.getByRole("button", { name: "Rename" });
      const field = page.getByLabel("Passkey name");
      const cancel = page.getByRole("button", { name: "Cancel" });
      const returned = async () => {
        await rename.waitFor();
        assert.ok(await rename.evaluate(el => el === document.activeElement), "the focus is somewhere else");
      };
      /** Enter, held long enough to repeat after what it pressed has gone. */
      const hold = async () => {
        await page.keyboard.down("Enter");
        await returned();
        for (let i = 0; i < 3; i++) await page.keyboard.down("Enter");
        await page.keyboard.up("Enter");
        await returned();
      };
      const sent = [];
      let slow;
      await page.route(api + "/admin/passkeys/*", async route => {
        if (route.request().method() !== "PATCH") return route.fallback();
        const { label } = route.request().postDataJSON();
        sent.push(label);
        await slow?.promise;
        await route.fulfill({ headers: cors, json: { passkeys: devices.map(item => item.id === "bbbbbbbb2222" ? { ...item, label } : item) } });
      });

      await rename.click();
      await field.fill("Travel phone");
      // One of these belongs to the browser, and one to what is still being composed.
      for (const modifier of ["Alt", "Control", "Meta", "Shift"]) await page.keyboard.press(modifier + "+Escape");
      await field.evaluate(el => { el.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, isComposing: true })); });
      assert.equal(await field.inputValue(), "Travel phone");
      await page.keyboard.press("Escape");
      await returned();
      assert.equal(await row.locator("strong").innerText(), "iPhone");
      await rename.click();
      await cancel.click();
      await returned();
      await rename.press("Enter");
      await cancel.focus();
      await hold();
      assert.deepEqual(sent, []);

      await rename.press("Enter");
      await field.fill("Travel phone");
      await hold();
      assert.equal(await row.locator("strong").innerText(), "Travel phone");
      assert.deepEqual(sent, ["Travel phone"]);
      // Whoever moved on during a slow save keeps their place, on the page too.
      const save = async meanwhile => {
        slow = Promise.withResolvers();
        await rename.press("Enter");
        const out = page.waitForRequest(request => request.method() === "PATCH");
        await field.press("Enter");
        await out;
        await meanwhile();
        slow.resolve();
        await rename.waitFor();
      };
      await save(() => page.getByLabel("Find a passkey").focus());
      assert.equal(await focused(page), "Find a passkey");
      await page.setViewportSize({ width: page.viewportSize().width, height: 300 });
      await save(() => page.evaluate(() => { document.activeElement.blur(); scrollTo(0, 0); }));
      await returned();
      assert.deepEqual(await rename.evaluate(el => [scrollY, el.getBoundingClientRect().top > innerHeight]), [0, true]);
    });

    test(`the CD rack stays editable by ID while Spotify fails, and gets its names back (${engine}, ${label})`, async t => {
      const { page, env } = await signedIn(t, options, { engine });
      // Spotify no longer lists this one, and it is as long as an ID can be.
      const gone = "g".repeat(64);
      const saved = { pinned: ["list1"], hidden: [gone], order: ["list2", gone] };
      await elsewhere(page, "/admin/playlists", saved);
      const kept = async () => (await env.SITE_CONTENT.get("playlists", { type: "json" })).value;
      const feed = await spotify(page, 502);
      await page.reload();
      await title(page, "Overview").waitFor();
      await show(page, "rack");
      const banner = page.locator(".rack .banner");
      await banner.getByText("Playlists unavailable · Follow-up check (502)", { exact: true }).waitFor();
      const names = () => page.locator(".playlist strong").allInnerTexts();
      assert.deepEqual(await names(), ["list2", gone, "list1"]);
      assert.equal(await page.locator(".playlist").nth(1).getAttribute("data-hidden"), "true");
      assert.equal(await page.getByRole("link", { name: gone }).getAttribute("href"), "https://open.spotify.com/playlist/" + gone);
      assert.equal(await wide(page), 0);
      if (options && engine === "chromium") assert.deepEqual(await small(page), []);

      // An edit saves with every ID that was there.
      await page.getByRole("button", { name: "Move list1 up" }).click();
      await page.getByRole("button", { name: "Save rack" }).click();
      await said(page, "Saved. Live within a minute.");
      assert.deepEqual(await kept(), { pinned: ["list1"], hidden: [gone], order: ["list2", "list1", gone] });

      // A retry that fails says so. A draft outlives it, and the names that come back.
      await page.getByRole("button", { name: "Pin", exact: true }).first().click();
      const retry = banner.getByRole("button", { name: "Retry" });
      const line = banner.getByRole("status");
      feed.answer = "down";
      await retry.press("Enter");
      await line.getByText("No answer", { exact: true }).waitFor();
      assert.equal(await focused(page), "Retry");
      // One that is still out holds up nothing else. Failing the same way again is told again.
      const slow = Promise.withResolvers();
      await page.route(music + "/**", async route => { await slow.promise; await route.fallback(); }, { times: 1 });
      await retry.press("Enter");
      await line.getByText("Checking", { exact: true }).waitFor();
      await page.keyboard.press("Control+s");
      await page.locator(".rack .savebar").waitFor({ state: "detached" });
      assert.deepEqual((await kept()).pinned, ["list2", "list1"]);
      await page.getByRole("button", { name: "Move list1 up" }).click();
      assert.ok(await page.getByRole("button", { name: "Save rack" }).isEnabled());
      slow.resolve();
      await line.getByText("No answer", { exact: true }).waitFor();
      feed.answer = "up";
      await retry.press("Enter");
      await said(page, "Playlists loaded from Spotify.");
      await banner.waitFor({ state: "detached" });
      assert.equal(await focused(page), "CD Rack");
      assert.deepEqual(await names(), ["After hours", "Sunday drive", "Night shift"]);
      assert.equal(await page.getByRole("button", { name: "Pinned", exact: true }).count(), 2);
      assert.ok(await page.locator(".rack .savebar").isVisible());
    });

    test(`the article list narrows by search and pill, keeps the open one through its edits, and gives way to a link (${engine}, ${label})`, async t => {
      const { page } = await signedIn(t, options, { engine });
      const count = Object.keys(articles).length;
      await elsewhere(page, "/admin/articles/kslop", { ...articles.kslop, summary: "Saved on the site" });
      await command(page, "refresh");
      await said(page, "Console data refreshed.");
      await show(page, "articles");
      const list = page.locator(".articles .split > :first-child");
      const pill = name => list.getByRole("group", { name: "Filter" }).getByRole("button", { name, exact: true });
      const shown = () => list.locator(".item > :first-child").allInnerTexts();
      const total = list.getByRole("status").filter({ hasText: /^\d+( of \d+)?$/ });
      const field = page.getByLabel("Find an article");
      const summary = page.getByLabel("Summary", { exact: true });
      const corp = articles.corp.title, kslop = articles.kslop.title;
      const titles = await shown();
      assert.equal(titles.length, count);
      assert.equal(await total.innerText(), String(count));
      for (const name of [`All ${count}`, "Edited 1", "Unsaved 0", "Pics only 2"]) assert.equal(await pill(name).count(), 1, name);
      assert.equal(await wide(page), 0);
      if (options && engine === "chromium") assert.deepEqual(await small(page), []);

      // The title and the slug both answer.
      for (const [query, slug] of [["TYCOON", "fuhdev"], ["fuhdev", "fuhdev"], ["rr-custom", "rr-custom-homes"]]) {
        await field.fill(query);
        assert.deepEqual(await shown(), [articles[slug].title], query);
        assert.equal(await total.innerText(), `1 of ${count}`);
      }
      await pill("Edited 1").click();
      await list.getByText("No edited article matches “rr-custom”.", { exact: true }).waitFor();
      await field.fill("");
      assert.deepEqual(await shown(), [kslop]);

      // Picking a row leaves the filter alone. Its reset takes it out of Edited, but not from under the hand.
      await list.getByRole("button", { name: kslop }).click();
      await page.locator("#article").getByRole("heading", { level: 2, name: kslop }).waitFor();
      await page.getByRole("button", { name: "Reset to Default" }).click();
      await page.getByRole("button", { name: "Confirm reset" }).click();
      await pill("Edited 0").waitFor();
      assert.deepEqual(await shown(), [kslop]);
      await pill("Edited 0").click();
      await list.getByText("No edited article matches.", { exact: true }).waitFor();
      assert.equal(await page.evaluate(() => location.hash), "#articles");

      // A link to an article that the filter leaves out shows the whole list, also when it is the one already open.
      await command(page, "edit kslop article");
      await pill(`All ${count}`).and(page.locator("[aria-pressed=true]")).waitFor();
      assert.deepEqual(await shown(), titles);
      await field.fill("vinskal");
      assert.deepEqual(await shown(), [articles.vinskal.title]);
      await show(page, "pages");
      await page.getByRole("link", { name: "Edit Corp article" }).click();
      await list.getByRole("button", { name: corp, pressed: true }).waitFor();
      assert.equal(await field.inputValue(), "");
      assert.deepEqual(await shown(), titles);

      // A draft stays listed through its save, and goes once the filter is used again.
      await summary.fill("A draft");
      await pill("Unsaved 1").click();
      assert.deepEqual(await shown(), [corp]);
      await page.keyboard.press("Control+s");
      await pill("Unsaved 0").waitFor();
      assert.deepEqual(await shown(), [corp]);
      await summary.fill("Another draft");
      await summary.fill("A draft");
      await pill("Unsaved 0").waitFor();
      assert.deepEqual(await shown(), [corp]);
      // A link that the filter already shows leaves it on.
      await command(page, "edit corp article");
      assert.equal(await pill("Unsaved 0").getAttribute("aria-pressed"), "true");

      await pill("Pics only 2").click();
      assert.deepEqual(await shown(), [articles["wirt-dash"].title, articles.fuhdev.title].sort((a, b) => titles.indexOf(a) - titles.indexOf(b)));
      await list.getByRole("button", { name: articles.fuhdev.title }).click();
      await page.locator(".mode").getByRole("button", { name: "Article", exact: true }).click();
      await pill("Pics only 1").waitFor();
      assert.equal((await shown()).length, 2);
      assert.equal(await wide(page), 0);
    });

    test(`the rack narrows by pill, keeps a row that was just toggled, and only reorders whole (${engine}, ${label})`, async t => {
      const { page } = await signedIn(t, options, { engine });
      await elsewhere(page, "/admin/playlists", { pinned: ["list0"], hidden: ["list2"], order: [] });
      await command(page, "refresh");
      await said(page, "Console data refreshed.");
      const narrows = async ([pinned, hidden, visible]) => {
        const pane = page.locator(".rack");
        const pill = name => pane.getByRole("group", { name: "Filter" }).getByRole("button", { name, exact: true });
        const names = () => pane.locator(".playlist strong").allInnerTexts();
        const arrows = pane.locator(".order");
        const field = page.getByLabel("Find a playlist");
        await pane.locator(".playlist").nth(2).waitFor();
        for (const name of ["All 3", "Pinned 1", "Hidden 1", "Visible 2"]) assert.equal(await pill(name).count(), 1, name);
        assert.equal(await arrows.count(), 3);
        assert.equal(await wide(page), 0);
        if (options && engine === "chromium") assert.deepEqual(await small(page), []);
        await pill("Visible 2").click();
        assert.deepEqual(await names(), [pinned, visible]);
        assert.equal(await arrows.count(), 0);

        // Hiding a row leaves it, and the keyboard, where they were.
        const row = pane.locator(".playlist").filter({ hasText: visible });
        await row.getByRole("button", { name: "Visible", exact: true }).press("Enter");
        await pill("Hidden 2").waitFor();
        assert.deepEqual(await names(), [pinned, visible]);
        assert.equal(await focused(page), "Hidden");
        await pill("Hidden 2").click();
        assert.deepEqual((await names()).sort(), [hidden, visible].sort());
        await row.getByRole("button", { name: "Pin", exact: true }).click();
        assert.equal((await names()).length, 2);
        await field.fill(hidden.toUpperCase());
        assert.deepEqual(await names(), [hidden]);
        await pill("Pinned 2").click();
        await pane.getByText(`No pinned playlist matches “${hidden.toUpperCase()}”.`, { exact: true }).waitFor();
        await field.fill("");
        assert.deepEqual((await names()).sort(), [pinned, visible].sort());
        assert.equal(await arrows.count(), 0);
        await pill("All 3").click();
        assert.equal(await arrows.count(), 3);
        await page.getByRole("button", { name: "Discard" }).click();
        await page.getByRole("button", { name: "Confirm discard" }).click();
        await page.locator(".rack .savebar").waitFor({ state: "detached" });
      };
      await show(page, "rack");
      await narrows(["Night shift", "Sunday drive", "After hours"]);

      // The saved IDs narrow the same way while Spotify is down.
      await elsewhere(page, "/admin/playlists", { pinned: ["list0"], hidden: ["list2"], order: ["list0", "list1", "list2"] });
      await spotify(page, 502);
      await page.reload();
      await page.locator(".rack .banner").waitFor();
      await narrows(["list0", "list2", "list1"]);
      assert.equal(await page.locator(".rack .banner").count(), 1);
    });

    test(`the games narrow by pill, a changed slot keeps its row, and Add game starts at an empty Title (${engine}, ${label})`, async t => {
      const { page } = await signedIn(t, options, { engine });
      await show(page, "games");
      const list = page.locator(".games .split > :first-child");
      const pill = name => list.getByRole("group", { name: "Filter" }).getByRole("button", { name, exact: true });
      const names = () => list.locator(".item > span:nth-child(2)").allInnerTexts();
      const arrows = list.locator(".order");
      const slot = page.locator(".ranks select").first();
      const all = await names();
      const front = games.filter(game => game.featuredRank).map(game => game.title);
      const [first, second] = [1, 2].map(rank => games.find(game => game.featuredRank === rank));
      const other = games.findLast(game => !game.featuredRank);
      assert.equal(await arrows.count(), all.length);
      assert.equal(await wide(page), 0);
      if (options && engine === "chromium") assert.deepEqual(await small(page), []);

      await pill(`Featured ${front.length}`).click();
      assert.deepEqual((await names()).sort(), front.toSorted());
      assert.equal(await arrows.count(), 0);
      // The one that gives up its slot stays beside the one that takes it.
      await slot.selectOption(other.id);
      assert.deepEqual((await names()).sort(), [...front, other.title].sort());
      await pill(`Featured ${front.length}`).click();
      assert.deepEqual((await names()).sort(), [second.title, ...front.filter(name => ![first.title, second.title].includes(name)), other.title].sort());
      await pill(`Unfeatured ${all.length - front.length}`).click();
      await slot.selectOption(first.id);
      assert.ok((await names()).includes(first.title));
      // Picking a row only takes the keyboard to the row.
      await list.getByRole("button", { name: other.title }).press("Enter");
      await page.locator(".games .split > :last-child").getByRole("heading", { name: other.title }).waitFor();
      assert.ok((await focused(page)).includes(other.title));

      // A new title no longer answers to the search, but its row stays.
      const field = page.getByLabel("Find a game");
      const name = page.getByLabel("Title", { exact: true });
      await field.fill(other.title);
      await name.fill("Renamed");
      assert.deepEqual(await names(), ["Renamed"]);
      await field.fill("zzz");
      await list.getByText("No unfeatured game matches “zzz”.", { exact: true }).waitFor();

      await page.getByRole("button", { name: "Add game" }).click();
      assert.equal(await name.evaluate(el => el === document.activeElement), true);
      await page.keyboard.type("Brand new");
      assert.equal(await name.inputValue(), "Brand new");
      const { y } = await name.boundingBox();
      assert.ok(y > 0 && y < page.viewportSize().height, `Title at ${y}`);
      assert.equal(await field.inputValue(), "");
      assert.equal(await pill(`All ${all.length + 1}`).getAttribute("aria-pressed"), "true");
      assert.equal((await names()).at(-1), "Brand new");
      assert.equal(await arrows.count(), all.length + 1);
    });

    test(`the shortcuts sheet names every shortcut for its keyboard and fits (${engine}, ${label})`, async t => {
      for (const [userAgent, meta, shift] of [["Macintosh; Intel Mac OS X 10_15_7", "⌘", "⌘⇧."], ["Windows NT 10.0; Win64; x64", "Ctrl ", "Ctrl Shift ."]]) {
        const { page } = await signedIn(t, { ...options, userAgent: `Mozilla/5.0 (${userAgent})` }, { engine });
        await page.keyboard.press("?");
        const sheet = page.locator(".shortcuts");
        await sheet.waitFor();
        assert.deepEqual(await sheet.locator("dl > div").evaluateAll(rows => rows.map(row => [...row.querySelectorAll("dt, dd > *")].map(el => el.textContent))), [
          ["Command palette", meta + "K"], ["Save active editor", meta + "S"], ["Sidebar links", "↑", "↓", "Home", "End"],
          ["Open Console from site", shift], ["Keyboard shortcuts", "?"], ["Close dialog", "Esc"],
        ]);
        assert.deepEqual(await sheet.evaluate(el => [el.scrollWidth - el.clientWidth, el.scrollHeight - el.clientHeight,
          new Set([...el.querySelectorAll("dl > div")].map(row => row.offsetHeight)).size]), [0, 0, 1]);
        assert.equal(await wide(page), 0);
      }
    });

    test(`a project's row opens its article, Back returns to the row, and a live override shows (${engine}, ${label})`, async t => {
      const { page, palette, selected } = await signedIn(t, options, { engine });
      await elsewhere(page, "/admin/articles/kslop", { ...articles.kslop, summary: "Saved on the site" });
      await command(page, "refresh");
      await said(page, "Console data refreshed.");
      await show(page, "pages");
      const row = page.locator('[id="pages/kslop"]');
      await row.getByText("Edited", { exact: true }).waitFor();
      assert.equal(await page.locator(".route").getByText("Edited", { exact: true }).count(), 1);
      assert.equal(await wide(page), 0);

      const jump = row.getByRole("link", { name: "Edit kslop article" });
      const box = await jump.boundingBox();
      assert.ok(Math.min(box.width, box.height) >= (options ? 44 : 36), JSON.stringify(box));
      await jump.press("Enter");
      await title(page, "Articles").waitFor();
      await page.locator("#article").getByRole("heading", { level: 2, name: "kslop" }).waitFor();
      assert.equal(await page.evaluate(() => location.hash), "#articles/kslop");
      await page.goBack();
      await title(page, "Pages").waitFor();
      await page.waitForFunction(() => document.activeElement.id === "pages/kslop");
      const { top, bottom } = await row.evaluate(el => el.getBoundingClientRect());
      assert.ok(top >= 0 && bottom <= (options ?? { viewport: { height: 900 } }).viewport.height, `row at ${top} to ${bottom}`);
      await page.goForward();
      await title(page, "Articles").waitFor();

      // A list that was narrowed stays so on the way back, unless it would leave out the page a link points at.
      await show(page, "pages");
      const work = page.getByRole("group", { name: "Filter" }).getByRole("button", { name: /^Work/ });
      await work.click();
      await jump.click();
      await title(page, "Articles").waitFor();
      await page.goBack();
      await page.waitForFunction(() => document.activeElement.id === "pages/kslop");
      assert.equal(await work.getAttribute("aria-pressed"), "true");
      assert.equal(await page.locator(".route").count(), 12);
      await page.evaluate(() => { location.hash = "pages/about"; });
      await page.waitForFunction(() => document.activeElement.id === "pages/about");
      assert.equal(await page.locator(".route").count(), 16);
      await show(page, "pages");

      // Opening it in a new tab leaves this one alone.
      if (!options) {
        const tab = page.context().waitForEvent("page");
        await jump.click({ modifiers: ["ControlOrMeta"] });
        await (await tab).close();
        assert.equal(await page.evaluate(() => location.hash), "#pages");
      }

      await page.keyboard.press("Control+k");
      await page.keyboard.type("edited");
      assert.match(await selected.textContent(), /^Edit kslop articleEdited/);
      await page.keyboard.press("Enter");
      await palette.waitFor({ state: "detached" });
      await title(page, "Articles").waitFor();
      assert.equal(await page.evaluate(() => location.hash), "#articles/kslop");
    });
  }

  test(`Escape and a pending save cancel an armed reset (${engine})`, async t => {
    const { page } = await signedIn(t, undefined, { engine });
    await show(page, "articles");
    await page.getByLabel("Summary").fill("A draft");
    const reset = page.getByRole("button", { name: /Reset to Default|Confirm reset/ });
    await reset.click();
    await page.keyboard.press("Control+s");
    await said(page, "Saved. Live within a minute.");
    assert.equal(await reset.textContent(), "Reset to Default");
    await reset.press("Enter");
    await page.keyboard.press("Escape");
    assert.equal(await reset.textContent(), "Reset to Default");
  });

  test(`discard needs a separate press (${engine})`, async t => {
    const { page } = await signedIn(t, undefined, { engine });
    await show(page, "articles");
    const summary = page.getByLabel("Summary");
    await summary.fill("Keep this draft");
    const discard = page.locator(".articles .savebar button").first();
    await discard.focus();
    await page.keyboard.down("Enter");
    await page.keyboard.down("Enter");
    await page.keyboard.up("Enter");
    assert.deepEqual(await discard.allTextContents(), ["Confirm discard"]);
    assert.equal(await summary.inputValue(), "Keep this draft");
    await page.keyboard.press("Enter");
    await discard.waitFor({ state: "detached" });
  });

  for (const reopen of [false, true]) test(`a late rename keeps a newer edit in the ${reopen ? "reopened" : "same"} form (${engine})`, async t => {
    const { page, devices } = await signedIn(t, undefined, { engine });
    await show(page, "access");
    const held = Promise.withResolvers();
    await page.route(api + "/admin/passkeys/*", async route => {
      if (route.request().method() !== "PATCH") return route.fallback();
      await held.promise;
      await route.fulfill({ headers: cors, json: { passkeys: [{ ...devices[0], label: "First name" }] } });
    });
    const rename = page.getByRole("button", { name: "Rename" }).first();
    const field = page.getByLabel("Passkey name");
    await rename.click();
    await field.fill("First name");
    await Promise.all([page.waitForRequest(r => r.method() === "PATCH"), field.press("Enter")]);
    if (reopen) {
      await field.press("Escape");
      await rename.click();
    }
    await field.fill("Second name");
    held.resolve();
    await said(page, "Passkey renamed.");
    assert.equal(await focused(page), "Passkey name");
    assert.equal(await field.inputValue(), "Second name");
    await field.press("Escape");
    assert.equal(await page.locator(".passkey strong").first().innerText(), "First name");
  });

  test(`a refused rename keeps the attempted name for retry (${engine})`, async t => {
    const { page } = await signedIn(t, undefined, { engine });
    await show(page, "access");
    await page.route(api + "/admin/passkeys/*", route => route.request().method() === "PATCH"
      ? route.fulfill({ headers: cors, status: 500, json: { error: "Rename refused" } }) : route.fallback());
    await page.getByRole("button", { name: "Rename" }).first().click();
    const field = page.getByLabel("Passkey name");
    await field.fill("New name");
    await field.press("Enter");
    await said(page, "Rename refused");
    await page.locator(".passkey [data-pending]").waitFor({ state: "detached" });
    assert.equal(await field.inputValue(), "New name");
  });

  test(`a slow check can't overwrite a newer one, and leaving stops it (${engine})`, async t => {
    const { page, env } = await open(t, undefined, { engine });
    const held = Promise.withResolvers();
    const second = Promise.withResolvers();
    let asked = 0;
    // WebKit doesn't report a stopped request, so its signal is asked instead.
    await page.evaluate(url => {
      const { fetch } = window;
      window.checks = [];
      window.fetch = (to, options) => {
        if (to === url) window.checks.push(options.signal);
        return fetch(to, options);
      };
    }, music);
    const stopped = () => page.evaluate(() => window.checks.map(signal => signal.aborted));
    await page.route(music + "/", async route => {
      if (++asked === 2) {
        await second.promise;
        return route.fallback();
      }
      await held.promise;
      // Its page has stopped listening by now.
      await route.fulfill({ status: 502, headers: { "Access-Control-Allow-Origin": admin }, body: "" }).catch(() => {});
    });
    await page.getByLabel("Admin passphrase").fill(env.ADMIN_SECRET);
    await page.getByRole("button", { name: "Sign in" }).click();
    const row = page.locator(".games-up > li").filter({ hasText: "Spotify Worker" });
    await row.getByText("Checking").waitFor();
    await page.getByRole("button", { name: "Check again" }).click();
    await page.waitForFunction(() => window.checks.length === 2);
    assert.deepEqual(await stopped(), [true, false]);
    // One that was stopped has nothing to say.
    assert.match(await row.innerText(), /Checking/);
    second.resolve();
    await row.getByText(/^\d+ ms$/).waitFor();
    // The third one is still out when the session ends.
    const third = page.waitForRequest(music + "/");
    await page.getByRole("button", { name: "Check again" }).click();
    await third;
    assert.match(await row.innerText(), /\d+ ms/);
    assert.equal(await page.getByRole("button", { name: "Check again" }).getAttribute("aria-busy"), "true");
    assert.deepEqual(await stopped(), [true, true, false]);
    await page.getByRole("button", { name: "Sign out" }).click();
    await page.getByLabel("Admin passphrase").waitFor();
    assert.deepEqual(await stopped(), [true, true, true]);
    held.resolve();
  });
}

test("a pending service check cannot keep a refused lock looking locked", async t => {
  const { page } = await signedIn(t);
  const held = Promise.withResolvers();
  const started = page.waitForRequest(music + "/");
  await page.route(music + "/", async route => { await held.promise; await route.fallback(); });
  await page.getByRole("button", { name: "Check again" }).click();
  await started;
  await show(page, "pages");
  await page.route(api + "/admin/locks", route => route.request().method() === "PUT"
    ? route.fulfill({ status: 500, headers: cors, json: { error: "Lock refused" } }) : route.fallback());
  const lock = page.getByRole("switch", { name: "Lock About" });
  await lock.click();
  await said(page, "Lock refused");
  try {
    await page.getByRole("switch", { name: "Lock About", checked: false }).waitFor({ timeout: 2000 });
  } finally {
    held.resolve();
  }
});

test("a malformed save receipt keeps the article draft", async t => {
  const { page } = await signedIn(t);
  await page.route(api + "/admin/articles/corp", route => route.request().method() === "PUT"
    ? route.fulfill({ headers: cors, json: {} }) : route.fallback());
  await show(page, "articles");
  await page.getByLabel("Summary").fill("Keep this");
  await page.keyboard.press("Control+s");
  await page.locator(".toast > div").waitFor();
  assert.equal(await page.getByLabel("Summary").inputValue(), "Keep this");
  assert.ok(await page.locator(".articles .savebar").isVisible());
  assert.ok(await page.locator(".toast [data-failed]").isVisible());
});

test("a malformed passkey refresh leaves the workspace intact", async t => {
  const { page } = await signedIn(t);
  await page.route(api + "/admin/passkeys", route => route.fulfill({ headers: cors, json: { passkeys: [{}] } }));
  await command(page, "refresh");
  await page.locator(".toast [data-failed]").waitFor({ timeout: 2000 });
  await show(page, "access");
  assert.equal(await page.locator(".passkey").count(), 3);
});

test("a discarded game draft stays discarded when its cover upload finishes", async t => {
  const { page } = await signedIn(t);
  await show(page, "games");
  const release = Promise.withResolvers();
  const started = Promise.withResolvers();
  const deleted = [];
  await page.route(api + "/admin/media/*", async route => {
    const request = route.request();
    if (request.method() === "PUT") {
      started.resolve();
      await release.promise;
    }
    if (request.method() === "DELETE") deleted.push(request.url());
    await route.fallback();
  });
  const title = page.getByLabel("Title", { exact: true });
  const original = await title.inputValue();
  await title.fill("Temporary");
  await uploadCover(page);
  await started.promise;
  await page.getByRole("button", { name: "Discard" }).click();
  await page.getByRole("button", { name: "Confirm discard" }).click();
  await page.locator(".games .savebar").waitFor({ state: "detached" });
  release.resolve();
  await page.locator('.games input[type=file]:enabled').first().waitFor();
  assert.equal(await title.inputValue(), original);
  assert.equal(await page.locator(".games .savebar").count(), 0);
  assert.equal(deleted.length, 1);
});

test("a trailing space in a saved lock note does not mark Pages unsaved", async t => {
  const { page } = await signedIn(t);
  await show(page, "pages");
  const note = page.getByLabel("World lock note");
  await note.fill(await note.inputValue() + " ");
  assert.equal(await page.locator('#console-nav [aria-label="Unsaved changes"]').count(), 0);
  await elsewhere(page, "/admin/locks", { routes: { world: { note: "From another tab" } } });
  await command(page, "refresh");
  await said(page, "Console data refreshed.");
  assert.equal(await note.inputValue(), "From another tab");
});

test("reverting a lock note while its save is pending keeps the unsaved warning", async t => {
  const { page } = await signedIn(t);
  await show(page, "pages");
  const note = page.getByLabel("World lock note");
  const original = await note.inputValue();
  const dot = page.locator('#console-nav [href="#pages"] [aria-label="Unsaved changes"]');
  const held = Promise.withResolvers();
  await page.route(api + "/admin/locks", async route => {
    if (route.request().method() === "PUT") await held.promise;
    await route.fallback();
  });
  await note.fill("Back soon");
  await dot.waitFor();
  await Promise.all([page.waitForRequest(r => r.method() === "PUT"), note.press("Enter")]);
  await note.fill(original);
  const warned = await dot.isVisible();
  held.resolve();
  await said(page, "Lock note saved.");
  assert.ok(warned);
  assert.equal(await note.inputValue(), original);
  assert.ok(await dot.isVisible());
});

test("a refresh releases a matching lock note for later updates", async t => {
  const { page, palette } = await signedIn(t);
  await show(page, "pages");
  const note = page.getByLabel("World lock note");
  const dot = page.locator('#console-nav [href="#pages"] [aria-label="Unsaved changes"]');
  await note.fill("Back soon");
  await dot.waitFor();
  await elsewhere(page, "/admin/locks", { routes: { world: { note: "Back soon" } } });
  await command(page, "refresh");
  await said(page, "Console data refreshed.");
  await page.keyboard.press("Control+k");
  await palette.getByRole("combobox").fill("draft");
  assert.deepEqual(await palette.getByRole("option").allInnerTexts(), []);
  await page.keyboard.press("Escape");
  await palette.waitFor({ state: "detached" });
  await elsewhere(page, "/admin/locks", { routes: { world: { note: "Later" } } });
  await command(page, "refresh");
  await said(page, "Console data refreshed.");
  assert.equal(await note.inputValue(), "Later");
});

test("Edited keeps a row while its lock note is being edited", async t => {
  const { page } = await signedIn(t);
  await elsewhere(page, "/admin/articles/cyberworlds", articles.cyberworlds);
  await command(page, "refresh");
  await show(page, "pages");
  const edited = page.getByRole("button", { name: /^Edited/ });
  await edited.click();
  const note = page.getByLabel("Cyberworlds lock note");
  await note.fill("New draft");
  await elsewhere(page, "/admin/articles/cyberworlds", null);
  await command(page, "refresh");
  await edited.getByText("0").waitFor();
  assert.ok(await note.isVisible());
  assert.equal(await note.inputValue(), "New draft");
  await edited.click();
  await page.getByText("No edited page matches").waitFor();
});

test("filtering Pages keeps an unsaved lock note until it is saved", async t => {
  const { page } = await signedIn(t);
  await show(page, "pages");
  const note = page.getByLabel("World lock note");
  await note.fill("Unsubmitted note");
  const filter = page.getByLabel("Find a page");
  await filter.fill("about");
  await filter.fill("");
  assert.equal(await note.inputValue(), "Unsubmitted note");
  await page.locator("form").filter({ has: note }).getByRole("button", { name: "Save" }).click();
  await said(page, "Lock note saved.");
  await elsewhere(page, "/admin/locks", { routes: { world: { note: "Remote note" } } });
  await command(page, "refresh");
  await said(page, "Console data refreshed.");
  assert.equal(await note.inputValue(), "Remote note");
});

const uploadCover = page => page.locator('.games input[type=file]').first()
  .setInputFiles({ name: "cover.png", mimeType: "image/png", buffer: Buffer.from("cover") });

test("a late upload attaches to the saved game without undoing a rename", async t => {
  const { page } = await signedIn(t);
  await show(page, "games");
  const release = Promise.withResolvers();
  await page.route(api + "/admin/media/*", async route => { await release.promise; await route.fallback(); });
  await uploadCover(page);
  const name = page.getByLabel("Title", { exact: true });
  await name.fill("Saved during upload");
  await page.keyboard.press("Control+s");
  await said(page, "Saved. Live within a minute.");
  release.resolve();
  await said(page, "Uploaded. Save the games to keep it.");
  assert.equal(await name.inputValue(), "Saved during upload");
});

async function reauthenticate(page, env) {
  await page.getByLabel("Admin passphrase").fill(env.ADMIN_SECRET);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.locator(".console:visible").waitFor();
}

test("closing Import stops its pending playlist lookup", async t => {
  const { page } = await signedIn(t);
  await page.evaluate(url => {
    const { fetch } = window;
    window.fetch = (to, options) => {
      if (to === url) window.lookup = options.signal;
      return fetch(to, options);
    };
  }, music + "/playlists");
  const held = Promise.withResolvers();
  await page.route(music + "/playlists", async route => { await held.promise; await route.fallback(); });
  await startImport(page);
  await page.waitForFunction(() => window.lookup);
  await page.keyboard.press("Escape");
  await importer(page).waitFor({ state: "detached" });
  const aborted = await page.evaluate(() => window.lookup.aborted);
  held.resolve();
  assert.ok(aborted);
});

test("a failed playlist request and its follow-up can disagree without signing anyone out", async t => {
  const { page } = await signedIn(t);
  const feed = await spotify(page, 401);
  await page.route(music + "/playlists", route => route.fulfill({ status: 502, headers: cors, json: { error: "Bad gateway" } }), { times: 1 });
  await page.reload();
  await title(page, "Overview").waitFor();
  await show(page, "rack");
  const status = page.locator(".rack .banner [role=status]");
  await status.getByText(/401/).waitFor();
  assert.equal(await status.innerText(), "Bad gateway · Follow-up check (401)");
  feed.answer = 500;
  await page.route(music + "/playlists", route => route.fulfill({ headers: cors, body: "{" }), { times: 1 });
  await page.getByRole("button", { name: "Retry" }).click();
  await status.getByText(/500/).waitFor();
  assert.equal(await status.innerText(), "The answer wasn’t a list of playlists. · Follow-up check (500)");
  assert.ok(await title(page, "CD Rack").isVisible());
});

test("a slow Spotify recovery cannot dismiss a rack save error", async t => {
  const { page } = await signedIn(t);
  await elsewhere(page, "/admin/playlists", { order: ["list0"], pinned: [], hidden: [] });
  const feed = await spotify(page, "down");
  await page.reload();
  await title(page, "Overview").waitFor();
  await show(page, "rack");
  const held = Promise.withResolvers();
  await page.locator(".rack .banner").waitFor();
  feed.answer = "up";
  await page.route(music + "/playlists", async route => { await held.promise; await route.fallback(); });
  await page.route(api + "/admin/playlists", route => route.abort());
  await page.getByRole("button", { name: "Retry" }).click();
  await page.getByRole("button", { name: "Pin", exact: true }).click();
  await page.keyboard.press("Control+s");
  const failure = page.locator(".toast [data-failed]");
  await failure.waitFor();
  held.resolve();
  await page.getByText("Night shift").waitFor();
  assert.ok(await failure.isVisible());
  assert.ok(await page.getByRole("button", { name: "Save rack" }).isEnabled());
});

test("a restored rack keeps IDs found only on a shelf when Spotify is down", async t => {
  const { page, data, env } = await withBackup(t);
  await spotify(page, 502);
  await page.reload();
  await title(page, "Overview").waitFor();
  data.content.rack = { order: ["one"], pinned: ["two"], hidden: ["three"] };
  await startImport(page);
  await pick(page, data);
  const dialog = importer(page);
  await dialog.getByRole("button", { name: "Restore 6 changes" }).click();
  await dialog.getByRole("button", { name: "Confirm 6 changes" }).click();
  await dialog.getByRole("button", { name: "Done" }).click();
  await show(page, "pages");
  assert.equal(await page.locator(".route").getByText("Edited", { exact: true }).count(), 2);
  await show(page, "rack");
  await page.getByRole("button", { name: "Pinned", exact: true }).press("Enter");
  const held = Promise.withResolvers();
  await page.route(api + "/admin/playlists", async route => { await held.promise; await route.fallback(); }, { times: 1 });
  const writing = page.waitForRequest(request => request.method() === "PUT" && request.url() === api + "/admin/playlists");
  await page.keyboard.press("Control+s");
  await writing;
  await page.getByRole("button", { name: "Hidden", exact: true }).press("Enter");
  held.resolve();
  await said(page, "Saved. Live within a minute.");
  await page.getByRole("button", { name: "Dismiss" }).click();
  await page.getByRole("button", { name: "Save rack" }).click();
  await said(page, "Saved. Live within a minute.");
  assert.deepEqual((await env.SITE_CONTENT.get("playlists", { type: "json" })).value,
    { order: ["one", "two", "three"], pinned: [], hidden: [] });
});

test("an empty Spotify feed leaves saved IDs available to edit", async t => {
  const { page } = await signedIn(t);
  await elsewhere(page, "/admin/playlists", { order: ["one"], pinned: [], hidden: [] });
  await page.route(music + "/playlists", route => route.fulfill({ headers: cors, json: { playlists: [] } }));
  await page.reload();
  await title(page, "Overview").waitFor();
  await show(page, "rack");
  await page.getByText("Loading playlists from Spotify…").waitFor({ state: "detached" });
  assert.deepEqual(await page.locator(".playlist strong").allInnerTexts(), ["one"]);
});

test("signing back in while Spotify is down keeps the names it had and every saved ID", async t => {
  const { page, env } = await signedIn(t);
  await elsewhere(page, "/admin/playlists", { pinned: [], hidden: ["gone1"], order: ["list0", "gone1", "list1", "list2"] });
  await show(page, "rack");
  await command(page, "refresh");
  await said(page, "Console data refreshed.");
  assert.equal(await page.locator(".playlist").count(), 3);
  await spotify(page, 502);
  const held = Promise.withResolvers();
  await page.route(music + "/playlists", async route => { await held.promise; await route.fallback(); }, { times: 1 });
  await page.route(api + "/admin/passkeys", route => route.fulfill({ headers: cors, status: 401, json: {} }), { times: 1 });
  await command(page, "refresh");
  await reauthenticate(page, env);
  await page.getByRole("button", { name: "Pin", exact: true }).first().click();
  await page.keyboard.press("Control+s");
  await said(page, "Saved. Live within a minute.");
  held.resolve();
  assert.deepEqual((await env.SITE_CONTENT.get("playlists", { type: "json" })).value, { pinned: ["list0"], hidden: ["gone1"], order: ["list0", "gone1", "list1", "list2"] });
  await page.locator(".rack .banner").getByText(/502/).waitFor();
  assert.deepEqual(await page.locator(".playlist strong").allInnerTexts(), ["Night shift", "gone1", "After hours", "Sunday drive"]);
});

test("an expired session keeps editor drafts in memory through sign-in", async t => {
  const { page, env } = await signedIn(t);
  await show(page, "articles");
  await page.getByLabel("Summary").fill("Pending article");
  await show(page, "games");
  await page.getByLabel("Title", { exact: true }).fill("Pending game");
  await page.context().clearCookies();
  await page.keyboard.press("Control+s");
  await reauthenticate(page, env);
  assert.equal(await page.getByLabel("Title", { exact: true }).inputValue(), "Pending game");
  await show(page, "articles");
  assert.equal(await page.getByLabel("Summary").inputValue(), "Pending article");
});

test("an upload rejected after signing back in cannot end the new session", async t => {
  const { page, env } = await signedIn(t);
  await show(page, "games");
  const started = Promise.withResolvers(), release = Promise.withResolvers();
  await page.route(api + "/admin/media/*", async route => {
    started.resolve();
    await release.promise;
    await route.fulfill({ headers: cors, status: 401, json: {} });
  });
  await uploadCover(page);
  await started.promise;
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await reauthenticate(page, env);
  await page.getByLabel("Title", { exact: true }).fill("New session draft");
  const response = page.waitForResponse(res => res.status() === 401);
  release.resolve();
  await response;
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  assert.equal(await page.getByLabel("Title", { exact: true }).inputValue(), "New session draft");
});

test("a refresh releases matching drafts in inactive articles too", async t => {
  const { page } = await signedIn(t);
  await show(page, "articles");
  await page.getByLabel("Summary").fill("First revision");
  await page.locator(".articles .item").getByText(articles.vinskal.title).click();
  for (const summary of ["First revision", "Later revision"]) {
    await elsewhere(page, "/admin/articles/corp", { ...articles.corp, summary });
    await command(page, "refresh");
    await said(page, "Console data refreshed.");
    await page.getByLabel("Dismiss").click();
  }
  await page.locator(".articles .item").getByText(articles.corp.title).click();
  await title(page, "Articles").waitFor();
  assert.equal(await page.getByLabel("Summary").inputValue(), "Later revision");
});

test("a late passkey rename cannot restore a revoked row", async t => {
  const { page, devices } = await signedIn(t);
  await show(page, "access");
  const started = Promise.withResolvers(), release = Promise.withResolvers();
  const renamed = [{ ...devices[0], label: "Renamed" }, ...devices.slice(1)];
  await page.route(api + "/admin/passkeys/*", async route => {
    const rename = route.request().method() === "PATCH";
    if (rename) { started.resolve(); await release.promise; }
    await route.fulfill({ headers: cors, json: { passkeys: rename ? renamed : renamed.slice(0, 2) } });
  });
  const buttons = name => page.getByRole("button", { name, exact: true });
  await buttons("Rename").first().click();
  await page.getByLabel("Passkey name").fill("Renamed");
  await buttons("Save").click();
  await started.promise;
  await buttons("Revoke").last().click();
  await buttons("Confirm").click();
  await said(page, "Passkey revoked.");
  release.resolve();
  await said(page, "Passkey renamed.");
  assert.equal(await page.locator(".passkey").count(), 2);
  assert.equal(await page.locator(".passkey strong").first().innerText(), "Renamed");
});

test("restore checks the next lock again after each write", async t => {
  const { page, data } = await withBackup(t);
  data.locks.routes.links.note = "From backup";
  await startImport(page);
  await pick(page, data);
  const dialog = importer(page);
  await dialog.getByRole("button", { name: "Restore 4 changes" }).click();
  let writes = 0;
  await page.route(api + "/admin/locks", async route => {
    if (route.request().method() === "PUT" && ++writes === 1) {
      await elsewhere(page, "/admin/locks", { routes: { links: { note: "Newer edit" } } });
    }
    await route.fallback();
  });
  await dialog.getByRole("button", { name: "Confirm 4 changes" }).click();
  await dialog.getByText(/The site changed/).waitFor({ timeout: 3000 });
  await dialog.getByText("Newer edit").waitFor();
  // The other tab wrote once. About conflicted, retried, then Links stopped at review.
  assert.equal(writes, 3);
});

test("a refresh cannot resurrect an article saved and reset while it was loading", async t => {
  const { page } = await signedIn(t);
  await show(page, "articles");
  const read = Promise.withResolvers(), release = Promise.withResolvers();
  await page.route(api + "/admin/content", async route => {
    await read.promise;
    await route.fallback();
  });
  await page.route(api + "/admin/passkeys", async route => {
    await release.promise;
    await route.fallback();
  });
  await command(page, "refresh");
  const summary = page.getByLabel("Summary");
  await summary.fill("Temporary");
  await page.keyboard.press("Control+s");
  await said(page, "Saved. Live within a minute.");
  const snapshot = page.waitForResponse(api + "/admin/content");
  read.resolve();
  await snapshot;
  await page.getByRole("button", { name: "Reset to Default" }).click();
  await page.getByRole("button", { name: "Confirm reset" }).click();
  await page.getByRole("button", { name: "Undo reset" }).waitFor();
  release.resolve();
  await said(page, "Console data refreshed.");
  assert.equal(await summary.inputValue(), articles.corp.summary);
});

test("discarding an upload detects session expiry during cleanup", async t => {
  const { page } = await signedIn(t);
  await show(page, "games");
  await uploadCover(page);
  await said(page, "Uploaded. Save the games to keep it.");
  await page.context().clearCookies();
  await page.getByRole("button", { name: "Discard", exact: true }).click();
  await page.getByRole("button", { name: "Confirm discard" }).click();
  await page.getByLabel("Admin passphrase").waitFor();
});

test("a malformed publish receipt cannot announce a build", async t => {
  const { page } = await signedIn(t);
  await page.route(api + "/admin/publish", route => route.fulfill({ headers: cors, json: { configured: "false" } }));
  await page.getByRole("button", { name: "Trigger Site Publish" }).click();
  await said(page, "Request failed.");
  await page.getByText("The last request failed").waitFor();
});
