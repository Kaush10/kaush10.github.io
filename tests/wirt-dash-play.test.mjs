import assert from "node:assert/strict";
import { resolve } from "node:path";
import { after, before, test } from "node:test";
import { chromium } from "playwright-core";
import { serve } from "../scripts/serve-export.mjs";

let browser, server;
before(async () => {
  const chrome = process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" };
  browser = await chromium.launch({ ...chrome, args: ["--mute-audio"] });
  server = await serve(resolve(import.meta.dirname, "../out"));
});
after(async () => {
  await browser?.close();
  server?.close();
});

// Open the published game. Any failed file or console error fails the test.
// The kslop API answers as it does to someone with no account, unless the test brings one.
async function open(t, options, save, api = { signedIn: false }) {
  const context = await browser.newContext(options);
  await context.route("https://kslop-api.kaushrajesh.com/**", route => {
    const request = route.request();
    const { pathname, origin } = new URL(request.url());
    const headers = {
      "Access-Control-Allow-Origin": new URL(page.url()).origin, "Access-Control-Allow-Credentials": "true",
      "Access-Control-Allow-Headers": "Content-Type, If-Match", "Access-Control-Allow-Methods": "GET, PUT, POST",
    };
    const answer = (status, json) => route.fulfill({ status, headers, ...(json && { contentType: "application/json", body: JSON.stringify(json) }) });
    if (request.method() === "OPTIONS") return answer(204);
    if (pathname === "/auth/session") return answer(200, api.signedIn ? { authenticated: true, user: { id: "1", name: "Player One", email: "player@example.com", avatarUrl: null } } : { authenticated: false });
    if (pathname === "/api/stats/wirt-dash") return answer(200, request.postDataJSON());
    assert.equal(origin + pathname, "https://kslop-api.kaushrajesh.com/api/saves/wirt-dash");
    if (request.method() === "PUT") api.save = { ...request.postDataJSON(), etag: `v${(api.sent = (api.sent ?? 0) + 1)}`, updatedAt: Date.now(), bytes: request.postData().length };
    return api.save ? answer(200, api.save) : answer(204);
  });
  const page = await context.newPage();
  const problems = [];
  page.on("pageerror", error => problems.push(error.message));
  page.on("console", message => message.type() === "error" && problems.push(message.text()));
  page.on("response", response => response.status() >= 400 && problems.push(`${response.status()} ${response.url()}`));
  t.after(async () => {
    await context.close();
    assert.deepEqual(problems, []);
  });
  await page.addInitScript(save => {
    if (save) localStorage.setItem("night-shift.set.3", JSON.stringify(save));
    const draw = CanvasRenderingContext2D.prototype.fillText;
    window.words = new Set();
    CanvasRenderingContext2D.prototype.fillText = function (text, ...at) {
      words.add(String(text));
      return draw.call(this, text, ...at);
    };
  }, save);
  await page.goto(`http://127.0.0.1:${server.address().port}/wirt-dash/`);
  // Wait for words painted since the last step.
  const sees = async (...labels) => {
    await page.evaluate(() => words.clear());
    await page.waitForFunction(want => want.every(label => words.has(label)), labels);
  };
  return { page, sees };
}

test("Wirt Dash opens on Play and one key starts the first track", async t => {
  const { page, sees } = await open(t, { viewport: { width: 1440, height: 900 } });
  await sees("PLAY", "01 AFTER HOURS", "TRACK SELECT", "LESSONS", "SETTINGS");
  await page.keyboard.press("Enter");
  await sees("After Hours");
  await page.keyboard.press("Escape");
  await sees("PAUSED", "RESUME", "RESTART TRACK", "TRACK SELECT", "LESSONS", "SETTINGS");
  for (const key of ["ArrowDown", "ArrowDown", "Enter"]) await page.keyboard.press(key);
  await sees("GOLD LINE", "00:42.158", "AFTER HOURS");
  await page.keyboard.press("Escape");
  await sees("PLAY", "01 AFTER HOURS");
});

test("Track select loads the music and art for all ten tracks", async t => {
  const scores = Object.fromEntries(Array.from({ length: 9 }, (_, i) => [i + 1, 50]));
  const { page, sees } = await open(t, { viewport: { width: 1440, height: 900 } }, { last: 1, scores });
  await sees("CONTINUE", "10 DAYBREAK");
  for (const key of ["ArrowDown", "Enter"]) await page.keyboard.press(key);
  // Track 01 plays from inside the page. The other nine are files.
  for (let id = 2; id <= 10; id++) {
    const music = page.waitForResponse(response => response.url().includes(`/wirt-dash/music/${String(id).padStart(2, "0")}.mp3`));
    await page.keyboard.press("ArrowDown");
    assert.equal((await music).status(), 200);
  }
  await sees("DAYBREAK", "GOLD LINE");
});

test("Wirt Dash menus work on an upright phone and Play asks for landscape", async t => {
  const { page } = await open(t, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const button = name => page.getByRole("button", { name });
  for (const door of ["Lessons", "Settings", "Track select"]) {
    await button(door).tap();
    await page.getByRole("heading", { name: door }).waitFor();
    await button("‹ Back").tap();
  }
  await button("Play. 01 After Hours").tap();
  await page.getByRole("heading", { name: "Turn sideways" }).waitFor();
  await page.setViewportSize({ width: 844, height: 390 });
  await page.getByRole("heading", { name: "Turn sideways" }).waitFor({ state: "hidden" });
});

test("Wirt Dash sends its records to a kslop account and brings them to another device", async t => {
  const save = { last: 2, best: { 1: 61.5 }, scores: { 1: 30 }, mute: true };
  const api = { signedIn: false };
  const guest = await open(t, { viewport: { width: 1440, height: 900 } }, save, api);
  await guest.page.getByRole("button", { name: "Sign in" }).waitFor();
  assert.equal(api.save, undefined);

  api.signedIn = true;
  const laptop = await open(t, { viewport: { width: 1440, height: 900 } }, save, api);
  await laptop.page.getByRole("button", { name: "Player One" }).waitFor();
  await laptop.page.waitForFunction(() => localStorage.getItem("kslop.sync.night-shift.set.3"));
  assert.deepEqual(api.save.payload, { best: { 1: 61.5 }, scores: { 1: 30 } });

  const phone = await open(t, { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true }, undefined, api);
  await phone.page.waitForFunction(() => JSON.parse(localStorage.getItem("night-shift.set.3") ?? "{}").best?.[1] === 61.5);
  assert.notEqual(await phone.page.evaluate(() => JSON.parse(localStorage.getItem("night-shift.set.3")).mute), true);
  await phone.page.getByRole("button", { name: "Player One" }).tap();
  await phone.page.getByText("Signed in as").or(phone.page.getByRole("button", { name: "Sign out" })).first().waitFor();
});
