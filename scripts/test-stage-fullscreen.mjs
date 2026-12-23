// Run against the static export produced by npm run build.
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { after, before, test } from "node:test";
import { chromium } from "playwright-core";
import { serve } from "./serve-export.mjs";

let browser, server;
before(async () => {
  browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" });
  server = await serve(resolve(import.meta.dirname, "../out"));
});
after(async () => {
  await browser?.close();
  server?.close();
});

async function openStage(t, reducedMotion = "no-preference") {
  const page = await browser.newPage({ reducedMotion });
  page.setDefaultTimeout(8000);
  const errors = [];
  const films = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("request", request => {
    const path = new URL(request.url()).pathname;
    if (path.startsWith("/previews/")) films.push(path);
  });
  t.after(async () => {
    await page.close();
    assert.deepEqual(errors, []);
  });
  await page.goto(`http://127.0.0.1:${server.address().port}/projects/wirt-dash/`, { waitUntil: "networkidle" });
  const stage = page.locator("#demo");
  const video = stage.locator("video");
  await video.scrollIntoViewIfNeeded();
  return { page, stage, video, films };
}

test("Wirt Dash previews silently in view and the keyboard reaches its playback and launch controls", async t => {
  const { page, stage, video } = await openStage(t);
  assert.equal(await stage.locator("iframe, canvas, select, video[controls]").count(), 0);
  assert.deepEqual(await stage.getByRole("button").allTextContents(), ["Pause"]);
  assert.equal(await stage.getByRole("link").count(), 1);
  const launch = stage.getByRole("link", { name: "Play Wirt Dash ↗", exact: true });
  assert.equal(await launch.getAttribute("href"), "/wirt-dash/");
  await page.waitForFunction(() => document.querySelector("#demo video").currentTime > 0);
  assert.deepEqual(await video.evaluate(v => [new URL(v.currentSrc).pathname, v.muted, v.loop, v.playsInline, v.paused]),
    ["/previews/wirt-dash.mp4", true, true, true, false]);

  await launch.press("Tab");
  assert.ok(await stage.evaluate(el => !el.contains(document.activeElement)));
  await page.keyboard.press("Shift+Tab");
  assert.ok(await launch.evaluate(el => el === document.activeElement));
  await page.keyboard.press("Shift+Tab");
  assert.ok(await stage.getByRole("button").evaluate(el => el === document.activeElement));
  await page.evaluate(() => scrollTo({ top: document.body.scrollHeight, behavior: "instant" }));
  await page.waitForFunction(() => document.querySelector("#demo video").paused);
  await video.scrollIntoViewIfNeeded();
  await page.waitForFunction(() => !document.querySelector("#demo video").paused);
});

test("Wirt Dash reduced motion loads the full poster without requesting the preview", async t => {
  const { stage, video, films } = await openStage(t, "reduce");
  await stage.hover();
  await stage.getByRole("link").focus();
  assert.equal(await video.getAttribute("poster"), "/prints/wirt-dash-alt.webp");
  const dimensions = await video.evaluate(async v => {
    const poster = new Image();
    poster.src = v.poster;
    await poster.decode();
    return [poster.naturalWidth, poster.naturalHeight];
  });
  assert.deepEqual(dimensions, [1280, 720]);
  assert.ok(await video.evaluate(v => v.paused && v.readyState === v.HAVE_NOTHING && v.currentTime === 0));
  assert.deepEqual(films, []);
});

test("Play Wirt Dash opens the standalone game in the same tab", async t => {
  const { page, stage } = await openStage(t);
  await stage.getByRole("link", { name: "Play Wirt Dash ↗" }).press("Enter");
  await page.waitForURL(`http://127.0.0.1:${server.address().port}/wirt-dash/`);
  await page.locator("canvas").first().waitFor({ state: "attached" });
});
