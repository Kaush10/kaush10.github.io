// Exercise the production export made by npm run build.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { after, before, test } from "node:test";
import { launchChrome } from "../scripts/launch-chrome.mjs";
import { serve } from "../scripts/serve-export.mjs";

const slugs = ["vinskal", "corp", "ridu-station", "thorddd", "rr-custom-homes", "thock-co", "cyberworlds", "nightline-90", "wirt-dash", "fuhdev"];
const out = resolve(import.meta.dirname, "../out");
let browser, server;
before(async () => {
  browser = await launchChrome();
  server = await serve(out);
});
after(async () => {
  await browser?.close();
  server?.close();
});

// Covers already show their print, so a second still is a wasted download.
const secondStills = requests => requests.filter(path => path.endsWith("-alt.webp"));

async function open(t, path, options = {}, requests = []) {
  const page = await browser.newPage(options);
  t.after(() => page.close());
  page.setDefaultTimeout(8000);
  page.on("request", request => requests.push(new URL(request.url()).pathname));
  await page.goto(`http://127.0.0.1:${server.address().port}${path}`, { waitUntil: "networkidle" });
  return page;
}

async function checkPlayback(video, slug) {
  await video.page().waitForFunction(v => v.currentTime > 0 && !v.paused && getComputedStyle(v).opacity === "1",
    await video.elementHandle());
  assert.ok(await video.evaluate((v, slug) =>
    v.muted && v.loop && v.playsInline && v.preload === (v.poster ? "none" : "metadata") &&
    v.currentSrc.endsWith(`/previews/${slug}.mp4`) &&
    v.duration >= 4 && v.duration <= 12 && v.videoWidth >= 1200, slug), slug);
}

test("2× jackets on the index play only the selected film", async t => {
  const requests = [];
  const page = await open(t, "/projects/", {}, requests);
  const covers = page.locator(".specimens .project-cover");
  assert.equal(await covers.count(), slugs.length);
  // Every print is in before anyone points at it.
  assert.ok(await covers.locator("img").evaluateAll(images => images.every(img => img.complete && img.naturalWidth > 0)));
  assert.equal(await covers.locator("video[src]").count(), 0);
  for (const [i, slug] of slugs.entries()) {
    const cover = covers.nth(i);
    const img = cover.locator("img");
    assert.equal(await img.getAttribute("src"), `/prints/${slug}.webp`);
    assert.deepEqual(await img.evaluate(img => [img.naturalWidth, img.naturalHeight]), [1760, 1696]);
    await page.locator(".specimen-label").nth(i).hover();
    if (["thorddd", "fuhdev"].includes(slug)) {
      assert.equal(await cover.locator("video").count(), 0);
      continue;
    }
    const movie = readFileSync(resolve(out, "previews", slug + ".mp4"));
    assert.ok(movie.length < 3_000_000 && movie.includes("avc1"), slug);
    assert.ok(movie.indexOf("moov") > 0 && movie.indexOf("moov") < movie.indexOf("mdat"), slug);
    await checkPlayback(cover.locator("video"), slug);
    assert.equal(await page.locator('video[data-playing="true"]').count(), 1);
  }
  await page.mouse.move(1, 1);
  await page.waitForFunction(() => [...document.querySelectorAll("video")].every(v => v.paused));
  assert.deepEqual(secondStills(requests), []);
});

test("the Experiments category keeps project numbers and plays game previews from the keyboard", async t => {
  const requests = [];
  const page = await open(t, "/projects/", {}, requests);
  const listed = page.locator(".specimens li[aria-hidden=false]");
  const covers = listed.locator(".project-cover");
  await page.getByRole("button", { name: "Category: All" }).press("ArrowDown");
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => document.querySelectorAll(".specimens li[aria-hidden=false]").length === 5);
  assert.equal(await listed.locator(".specimen-number").first().textContent(), "02");
  await page.keyboard.press("Tab");
  await checkPlayback(covers.first().locator("video"), "corp");
  await page.keyboard.press("ArrowDown");
  await checkPlayback(covers.nth(1).locator("video"), "cyberworlds");
  await page.keyboard.press("ArrowDown");
  await checkPlayback(covers.nth(2).locator("video"), "nightline-90");
  assert.deepEqual(secondStills(requests), []);
});

test("the strip keeps keyboard navigation and stops playback on a motion preference change", async t => {
  const requests = [];
  const page = await open(t, "/", {}, requests);
  const links = page.locator(".preview-link");
  assert.deepEqual(await links.locator("img").evaluateAll(images => images.map(img => img.getAttribute("src"))),
    slugs.map(slug => `/prints/${slug}.webp`));
  // Every print is in while the strip is still two acts away.
  assert.equal(await page.evaluate(() => scrollY), 0);
  assert.ok(await links.locator("img").evaluateAll(images => images.every(img => img.complete && img.naturalWidth > 0)));
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  await links.first().hover();
  await checkPlayback(links.first().locator("video"), "vinskal");
  await links.first().press("ArrowRight");
  await checkPlayback(links.nth(1).locator("video"), "corp");
  assert.equal(await links.locator('video[data-playing="true"]').count(), 1);
  assert.deepEqual(secondStills(requests), []);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.waitForFunction(() => [...document.querySelectorAll("video")].every(v => v.paused && getComputedStyle(v).opacity === "0"));
  await links.nth(2).hover();
  assert.equal(await links.nth(2).locator("video").getAttribute("src"), null);
});

test("a reduced-motion visit shows all static prints in the strip", async t => {
  const requests = [];
  const page = await open(t, "/", { reducedMotion: "reduce" }, requests);
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  await page.locator(".preview-link").first().hover();
  const opacity = await page.locator(".previews li").evaluateAll(items => items.map(item => getComputedStyle(item).opacity));
  assert.deepEqual(opacity, slugs.map(() => "1"));
  assert.equal(await page.locator(".previews video[src]").count(), 0);
  assert.deepEqual(requests.filter(path => path.endsWith(".mp4")), []);
  assert.deepEqual(secondStills(requests), []);
});

for (const [path, selector] of [["/", ".preview-link"], ["/projects/", ".specimen-label"]]) {
  test(`ThorDDD stays static on hover and keyboard focus on ${path}`, async t => {
    const page = await open(t, path);
    const requests = [];
    page.on("request", request => {
      const { pathname } = new URL(request.url());
      if (pathname === "/previews/thorddd.mp4" || pathname === "/prints/thorddd-alt.webp") requests.push(pathname);
    });
    if (path === "/") await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
    const link = page.locator(selector + '[href="/projects/thorddd/"]');
    await link.hover();
    await page.mouse.move(1, 1);
    await link.press("Tab");
    await page.keyboard.press("Shift+Tab");
    assert.ok(await link.evaluate(el => el.matches(":focus-visible")));
    await page.waitForLoadState("networkidle");
    assert.deepEqual(requests, []);
  });
}

test("Wirt Dash has one launch action, a static reduced-motion poster and no embedded player", async t => {
  const page = await open(t, "/projects/wirt-dash/", {
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: "reduce",
  });
  const hero = page.locator("#demo");
  const video = hero.locator("video");
  await video.scrollIntoViewIfNeeded();
  assert.equal(await hero.locator("iframe, video[controls]").count(), 0);
  assert.equal(await video.evaluate(v => v.readyState), 0);
  assert.equal(await page.locator('article a[href="/wirt-dash/"]:visible').count(), 1);
  assert.equal(await hero.getByRole("link", { name: "Play Wirt Dash ↗" }).getAttribute("href"), "/wirt-dash/");
  assert.ok(await video.evaluate(async v => {
    const image = new Image();
    image.src = v.poster;
    await image.decode();
    return v.paused && image.naturalWidth >= 1200 && image.naturalHeight < image.naturalWidth;
  }));
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await checkPlayback(video, "wirt-dash");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.waitForFunction(() => document.querySelector("#demo video").paused);
});
