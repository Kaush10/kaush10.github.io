// The Site Console from its own source and stylesheets, against the real Worker code with its storage in memory.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { after, before, test } from "node:test";
import ts from "typescript";
import { launchChrome } from "../scripts/launch-chrome.mjs";
import { admin, api, localWorker, serve } from "../scripts/site-admin-harness.mjs";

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
const json = value => JSON.stringify(value).replaceAll("<", "\\u003c");
const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, viewport-fit=cover"><style>${css}</style>
<body class="console_scope"><script>
  const modules = ${json(modules)}, loaded = {};
  const process = { env: { NEXT_PUBLIC_SITE_ADMIN_API_URL: ${json(api)}, NEXT_PUBLIC_SPOTIFY_API_URL: "https://api.site.test:8792" } };
  function load(id) {
    if (!loaded[id]) new Function("exports", "require", "process", modules[id])(loaded[id] = {}, load, process);
    return loaded[id];
  }
  load("react-dom/client").createRoot(document.body).render(load("react").createElement(load(${json(studio)}).Studio));
</script></body></html>`;

const phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const views = ["overview", "pages", "access", "articles", "games", "rack"];
const device = (id, label, lastUsedAt = null) => ({ id, label, createdAt: "2026-09-01T12:00:00.000Z", lastUsedAt });

let browser;
before(async () => { browser = await launchChrome(); });
after(() => browser?.close());

/** Opens the sign-in. `devices` is what the Worker says is registered. */
async function open(t, options) {
  const env = localWorker();
  const devices = [device("aaaaaaaa1111", "Desk PC", "2026-12-01T12:00:00.000Z"), device("bbbbbbbb2222", "iPhone", "2026-12-20T12:00:00.000Z"), device("cccccccc3333", "Backup key")];
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce", permissions: ["clipboard-read", "clipboard-write"], ...options });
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

async function signedIn(t, options) {
  const opened = await open(t, options);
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
  await page.keyboard.press("Control+a");
  await page.keyboard.type("zzz");
  await palette.getByText("Nothing matches “zzz”.").waitFor();
  assert.equal(await palette.getByRole("status").innerText(), "0 found");
  await page.keyboard.press("Enter");
  assert.equal(await palette.isVisible(), true);
  await page.keyboard.press("Control+a");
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

test("diagnostics are copied without the names or ids of passkeys", async t => {
  const { page } = await signedIn(t);
  await page.keyboard.press("Control+k");
  await page.keyboard.type("diag");
  await page.keyboard.press("Enter");
  await said(page, "Diagnostics copied.");
  const text = await page.evaluate(() => navigator.clipboard.readText());
  assert.match(text, /^Section: overview$/m);
  assert.match(text, /^Locks: 3 of 15, saved never$/m);
  assert.match(text, /^Passkeys: 3$/m);
  assert.match(text, /^Unsaved: none$/m);
  assert.doesNotMatch(text, /Desk PC|iPhone|Backup|aaaaaaaa/);
});

test("signing out from the palette asks again only when it would drop a draft", async t => {
  const { page, palette, selected } = await signedIn(t);
  await show(page, "articles");
  await page.getByLabel("Summary").fill("A draft.");
  await page.keyboard.press("Control+k");
  await page.keyboard.type("sign out");
  await page.keyboard.press("Enter");
  await selected.getByText("Drop drafts and sign out").waitFor();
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

test("each filter narrows at once, counts what is left, and clears back into its field", async t => {
  const { page } = await signedIn(t);
  const cases = [
    { view: "overview", label: "Filter pages", rows: ".routes > li", total: 15, query: "locked", left: 3, count: "3 of 15", none: "No page matches “zzz”." },
    { view: "pages", label: "Find a page", rows: ".route", total: 15, query: "locked", left: 3, count: "2 of 11", none: "No page matches “zzz”. Show all pages" },
    { view: "access", label: "Find a passkey", rows: ".passkey", total: 3, query: "never used", left: 1, count: "1 of 3", none: "No passkey matches “zzz”." },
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
  assert.equal(await page.locator(".route").count(), 15);
  assert.equal(await focused(page), "Find a page");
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
