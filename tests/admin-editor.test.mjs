import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { after, before, test } from "node:test";
import { chromium } from "playwright-core";
import ts from "typescript";
import { serve } from "../scripts/serve-export.mjs";

const repo = "https://api.github.com/repos/Kaush10/kaush10.github.io";
const path = slug => repo + "/contents/src/content/projects/" + slug + "/copy.json";
const encode = value => Buffer.from(JSON.stringify(value)).toString("base64");
const decode = body => JSON.parse(Buffer.from(body.content, "base64").toString("utf8"));
const sample = {
  title: "ThorDDD", summary: "The latest summary.", lead: "From main.",
  frames: [
    { heading: "Setup", paragraphs: ["First.", "Second."], caption: "Two screens." },
    { heading: "Profiles", paragraphs: ["Saved."], caption: "Saved setup." },
    { heading: "Checks", paragraphs: ["Ready."], caption: "Pre-flight." },
  ],
  closing: { heading: "Finish", paragraphs: ["Stop."] },
};

const source = readFileSync(new URL("../src/components/admin/github-publish.ts", import.meta.url), "utf8");
const client = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
});
function github(fetch) {
  const api = {};
  new Function("exports", "fetch", client.outputText)(api, fetch);
  return api;
}

test("only boolean push permission unlocks, and credentials never follow redirects", async () => {
  for (const push of [false, null, undefined, "true", 1, true]) {
    const api = github(async (url, init) => {
      assert.equal(url, repo);
      assert.equal(init.redirect, "error");
      assert.equal(init.cache, "no-store");
      assert.equal(init.credentials, "omit");
      return Response.json({ permissions: { push } });
    });
    const result = api.verifyToken("test-only", new AbortController().signal);
    if (push === true) await result;
    else await assert.rejects(result, /push access/);
  }
});

test("stored drafts must be text-only revisions and writes reject path or token injection", async () => {
  const api = github(() => assert.fail("unexpected fetch"));
  const revision = { copy: sample, sha: "abc1234" };
  assert.deepEqual(api.readDraft(JSON.stringify(revision)), revision);
  assert.equal(api.readDraft(null), null);
  for (const raw of ["{", "{}", JSON.stringify({ ...revision, sha: 2 }),
    JSON.stringify({ ...revision, copy: { ...sample, links: [] } }),
    JSON.stringify({ ...revision, copy: { ...sample, frames: [{ ...sample.frames[0], paragraphs: [null] }] } })]) {
    assert.throws(() => api.readDraft(raw));
  }
  const { signal } = new AbortController();
  for (const slug of ["", "..", "corp/../../main", "a%2fb", "corp?ref=test"]) {
    await assert.rejects(api.publishCopy(slug, "test-only", revision, signal), /Invalid project/);
  }
  await assert.rejects(api.publishCopy("thorddd", sample.title, revision, signal), /Remove the token/);
});

let browser, server, origin;
before(async () => {
  browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" });
  server = await serve(resolve(import.meta.dirname, "../out"));
  origin = "http://127.0.0.1:" + server.address().port;
});
after(async () => {
  await browser?.close();
  server?.close();
});

async function setup(t, mobile = false) {
  const page = await browser.newPage({
    viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
    deviceScaleFactor: 2, isMobile: mobile, hasTouch: mobile,
  });
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  t.after(async () => {
    await page.close();
    assert.deepEqual(errors, []);
  });
  const api = { push: true, file: null, sha: "abc1234", failure: 0, requests: [], puts: [] };
  await page.route("https://api.github.com/**", async route => {
    const req = route.request();
    const body = req.postDataJSON();
    api.requests.push([req.method(), req.url(), req.headers().authorization]);
    if (req.url() === repo) return route.fulfill({ json: { permissions: { push: api.push } } });
    if (req.method() === "GET") {
      if (api.failure === 500) return route.fulfill({ status: 500 });
      if (!api.file) return route.fulfill({ status: 404 });
      return route.fulfill({ json: { sha: api.sha, encoding: "base64", content: encode(api.file) } });
    }
    api.puts.push(body);
    if (api.failure) return route.fulfill({ status: api.failure });
    api.file = decode(body);
    api.sha = "def5678";
    return route.fulfill({ json: { content: { sha: api.sha }, commit: { sha: "acdc12345678" } } });
  });
  const button = name => page.getByRole("button", { name, exact: true });
  const field = name => page.getByRole("textbox", { name, exact: true });
  const unlock = async () => {
    await page.getByLabel("Personal access token").fill("test-only");
    await button("Unlock editor →").click();
  };
  const lock = async () => {
    await button("Lock & Clear Token").click();
    await page.locator(".admin-bar").waitFor({ state: "detached" });
  };
  const visit = (slug, suffix = "") => page.goto(origin + "/projects/" + slug + "/" + suffix);
  const storage = key => page.evaluate(k => localStorage.getItem(k), key);
  return { page, api, button, field, unlock, lock, visit, storage };
}

test("locked pages are quiet, reject missing push access, and restore the public DOM on lock", async t => {
  const { page, api, field, unlock, lock, visit, storage } = await setup(t);
  await visit("corp");
  await page.waitForLoadState("networkidle");
  assert.deepEqual(api.requests, []);
  assert.equal(await page.locator(".admin-modal,.admin-bar,[contenteditable]").count(), 0);
  const original = await page.locator("article").innerText();
  await page.keyboard.press("Control+Shift+e");
  api.push = false;
  await unlock();
  await page.locator(".admin-modal").getByRole("alert").waitFor();
  assert.equal(await storage("paper.admin.token"), null);
  assert.equal(api.requests.length, 1);
  api.push = true;
  await unlock();
  await field("Title").fill("Draft title");
  assert.equal(await storage("paper.admin.token"), "test-only");
  assert.equal(await page.content().then(html => html.includes("test-only")), false);
  await lock();
  assert.equal(JSON.parse(await storage("paper.draft.corp")).copy.title, "Draft title");
  assert.equal(await storage("paper.admin.token"), null);
  assert.equal(await page.locator("[contenteditable]").count(), 0);
  assert.equal(await page.locator("article").innerText(), original);
  const calls = api.requests.length;
  await page.reload({ waitUntil: "networkidle" });
  assert.equal(api.requests.length, calls);
});

test("draft survives reload, preserves UTF-8, and publishes only copy.json using successive blob SHAs", async t => {
  const { page, api, field, button, unlock, visit, storage } = await setup(t);
  api.file = sample;
  await visit("thorddd", "?admin=1");
  await unlock();
  assert.equal(await field("Lead").innerText(), sample.lead);
  assert.equal(page.url(), origin + "/projects/thorddd/");
  const edits = {
    Title: "Two screens", Summary: "Δ café 📝", Lead: "I use this every day.",
    "Section 1 heading": "Connect", "Section 1 caption": "Docked.",
    "Section 1 paragraph 1": "Plug in.", "Closing heading": "Unplug", "Closing paragraph 1": "Done.",
  };
  for (const [label, text] of Object.entries(edits)) await field(label).fill(text);
  await button("Delete Section 1 paragraph 2").click();
  await button("+ Add paragraph").first().click();
  await field("Section 1 paragraph 2").fill("Play.");
  await page.getByText("Unsaved changes").waitFor();
  await button("Save Draft").click();
  await page.getByText("Local Draft Saved").waitFor();
  const draft = JSON.parse(await storage("paper.draft.thorddd"));
  assert.equal(draft.sha, "abc1234");
  assert.deepEqual(draft.copy, {
    title: edits.Title, summary: edits.Summary, lead: edits.Lead,
    frames: [
      { heading: "Connect", caption: "Docked.", paragraphs: ["Plug in.", "Play."] },
      sample.frames[1],
      sample.frames[2],
    ],
    closing: { heading: "Unplug", paragraphs: ["Done."] },
  });
  await page.reload();
  await page.getByText("Local Draft Saved").waitFor();
  assert.equal(await field("Title").innerText(), edits.Title);
  await button("Publish Live →").click();
  await page.getByText("acdc123").waitFor();
  assert.equal(await storage("paper.draft.thorddd"), null);
  assert.deepEqual(api.requests.slice(-3), [
    ["GET", repo, "Bearer test-only"],
    ["GET", path("thorddd") + "?ref=main", "Bearer test-only"],
    ["PUT", path("thorddd"), "Bearer test-only"],
  ]);
  assert.equal(api.puts[0].branch, "main");
  assert.equal(api.puts[0].sha, "abc1234");
  assert.deepEqual(decode(api.puts[0]), draft.copy);
  assert.ok(await page.locator('a[href$="/actions/workflows/deploy.yml"]').isVisible());
  await field("Lead").fill("Another change.");
  await button("Publish Live →").click();
  await page.getByText("Committed", { exact: true }).waitFor();
  assert.equal(api.puts[1].sha, "def5678");
  const calls = api.requests.length;
  await visit("thorddd", "?admin=0");
  await page.waitForLoadState("networkidle");
  assert.equal(await page.locator(".admin-bar").count(), 0);
  assert.equal(api.requests.length, calls);
});

test("409 and stale drafts block overwrite, keep local edits and reset from the latest main", async t => {
  const { page, api, button, field, unlock, visit, storage } = await setup(t);
  api.file = sample;
  api.failure = 409;
  await visit("thorddd", "?admin=1");
  await unlock();
  await field("Lead").fill("Local.");
  await button("Publish Live →").click();
  await page.getByText(/GitHub changed/).waitFor();
  assert.ok(await button("Publish Live →").isDisabled());
  await button("Save Draft").click();
  api.sha = "fed4321";
  api.file = { ...sample, lead: "A new version." };
  await page.reload();
  await page.getByText(/GitHub changed/).waitFor();
  assert.equal(await field("Lead").innerText(), "Local.");
  assert.ok(await button("Publish Live →").isDisabled());
  page.once("dialog", dialog => dialog.accept());
  await button("Reset Draft").click();
  await page.getByText("A new version.", { exact: true }).waitFor();
  assert.equal(await storage("paper.draft.thorddd"), null);
  assert.equal(api.puts.length, 1);
});

test("a missing file uses rendered text and create semantics, 422 blocks an intervening creation", async t => {
  const { page, api, field, button, unlock, visit } = await setup(t);
  api.failure = 422;
  await visit("corp", "?admin=1");
  const heading = await page.locator(".chapter-copy h2").first().evaluate(h => h.lastChild.textContent);
  await unlock();
  await field("Title").fill("My Corp");
  await button("Publish Live →").click();
  await page.getByText(/GitHub changed/).waitFor();
  assert.equal(Object.hasOwn(api.puts[0], "sha"), false);
  assert.equal(decode(api.puts[0]).frames[0].heading, heading);
  assert.equal(api.requests.at(-1)[1], path("corp"));
});

test("network errors and malformed copy never authorize a blind write", async t => {
  const { page, api, unlock, visit } = await setup(t);
  api.failure = 500;
  await visit("corp", "?admin=1");
  await unlock();
  await page.getByText("Unavailable").waitFor();
  api.failure = 0;
  api.file = { title: "Incomplete" };
  await page.reload();
  await page.getByText("Unavailable").waitFor();
  assert.equal(await page.locator("[contenteditable]").count(), 0);
  assert.deepEqual(api.puts, []);
});

test("each exported article round-trips its copy.json through mobile drafts and publishing", async t => {
  const { page, api, button, field, unlock, visit, storage } = await setup(t, true);
  await page.goto(origin + "/projects/?admin=1");
  await unlock();
  await page.getByText("Open a project to edit").waitFor();
  assert.equal(api.requests.length, 1);
  const root = resolve(import.meta.dirname, "../out/projects");
  const projects = readdirSync(root, { withFileTypes: true });
  for (const dir of projects.filter(entry => existsSync(resolve(root, entry.name, "index.html")))) {
    const copy = JSON.parse(readFileSync(resolve(import.meta.dirname, "../src/content/projects", dir.name, "copy.json"), "utf8"));
    api.file = copy;
    api.sha = "abc1234";
    await visit(dir.name);
    await field("Title").waitFor();
    assert.equal(api.requests.at(-1)[1], path(dir.name) + "?ref=main");
    assert.equal(await page.locator('a[href="/projects/"]:visible').count(), 1);
    assert.equal(await page.locator(".chapter-copy h2 .admin-field").count(), await page.locator(".chapter").count());
    assert.equal(await page.locator("figcaption .admin-field").count(), await page.locator("figcaption").count());
    assert.equal(await field("Lead").innerText(), copy.lead);
    assert.equal(await field("Summary").innerText(), copy.summary);
    assert.equal(await field("Title").innerText(), copy.title);
    assert.deepEqual(await page.locator("figcaption .admin-field").allTextContents(), copy.frames.map(frame => frame.caption));
    const sections = copy.closing ? [...copy.frames, copy.closing] : copy.frames;
    assert.deepEqual(await page.locator(".chapter-copy h2 .admin-field").allTextContents(), sections.map(section => section.heading));
    assert.deepEqual(await page.locator(".chapter-copy p .admin-field").allTextContents(), sections.flatMap(section => section.paragraphs));
    assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
    if (dir.name === "wirt-dash") assert.equal(await page.locator('.article-header a[href="/wirt-dash/"]:visible').count(), 0);
    if (dir.name === "vinskal") assert.equal(await page.locator(".article-header a[target=_blank]:visible").count(), 1);
    const edited = { ...copy, summary: "Draft for " + dir.name };
    await field("Summary").fill(edited.summary);
    await button("Save Draft").click();
    await page.getByText("Local Draft Saved").waitFor();
    assert.deepEqual(JSON.parse(await storage("paper.draft." + dir.name)), { sha: api.sha, copy: edited });
    await button("Publish Live →").click();
    await page.getByText("Committed", { exact: true }).waitFor();
    assert.deepEqual(api.requests.at(-1), ["PUT", path(dir.name), "Bearer test-only"]);
    const payload = api.puts.at(-1);
    assert.equal(payload.branch, "main");
    assert.equal(payload.sha, "abc1234");
    assert.deepEqual(decode(payload), edited);
  }
});

for (const mobile of [false, true]) {
  test((mobile ? "mobile" : "desktop") + " has one article back link and opens the full workspace from a poster", async t => {
    const { page, visit, api } = await setup(t, mobile);
    await visit("corp");
    assert.equal(await page.locator('a[href="/projects/"]:visible').count(), 1);
    assert.equal(await page.locator("iframe").count(), 0);
    const launch = page.getByRole("link", { name: "Open Corp Workspace ↗" });
    assert.equal(await launch.getAttribute("href"), "/projects/corp/demo/");
    await launch.click();
    await page.frameLocator("#demo iframe").locator("textarea[data-say]").waitFor();
    assert.equal(page.url(), origin + "/projects/corp/demo/");
    assert.deepEqual(api.requests, []);
  });
}
