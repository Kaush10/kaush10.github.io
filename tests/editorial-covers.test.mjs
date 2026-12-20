// Exercise the production export made by npm run build.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { after, before, test } from "node:test";
import { chromium } from "playwright-core";
import { serve } from "../scripts/serve-export.mjs";

const slugs = ["vinskal", "corp", "ridu-station", "thorddd", "rr-custom-homes", "thock-co", "wirt-dash"];
const out = resolve(import.meta.dirname, "../out");
let browser, server;
before(async () => {
  browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" });
  server = await serve(out);
});
after(async () => {
  await browser?.close();
  server?.close();
});

async function open(t, path, options = {}) {
  const page = await browser.newPage(options);
  t.after(() => page.close());
  page.setDefaultTimeout(8000);
  await page.goto(`http://127.0.0.1:${server.address().port}${path}`, { waitUntil: "networkidle" });
  return page;
}

async function checkPlayback(video, slug) {
  await video.page().waitForFunction(v => v.currentTime > 0 && !v.paused && getComputedStyle(v).opacity === "1",
    await video.elementHandle());
  assert.ok(await video.evaluate((v, slug) =>
    v.muted && v.loop && v.playsInline && v.preload === "metadata" &&
    v.currentSrc.endsWith(`/previews/${slug}.mp4`) && v.poster.endsWith(`/prints/${slug}-alt.webp`) &&
    v.duration >= 4 && v.duration <= 8 && v.videoWidth >= 1200, slug), slug);
}

test("seven 2× jackets on the index play only the selected film and keep filtering by keyboard", async t => {
  const page = await open(t, "/projects/");
  const covers = page.locator(".specimens .project-cover");
  assert.equal(await covers.count(), slugs.length);
  assert.equal(await covers.locator("video[src]").count(), 0);
  for (const [i, slug] of slugs.entries()) {
    const movie = readFileSync(resolve(out, "previews", slug + ".mp4"));
    assert.ok(movie.length < 1_500_000 && movie.includes("avc1"), slug);
    assert.ok(movie.indexOf("moov") > 0 && movie.indexOf("moov") < movie.indexOf("mdat"), slug);
    const cover = covers.nth(i);
    const img = cover.locator("img");
    assert.equal(await img.getAttribute("src"), `/prints/${slug}.webp`);
    assert.deepEqual(await img.evaluate(async img => {
      img.loading = "eager";
      await img.decode();
      return [img.naturalWidth, img.naturalHeight];
    }), [1700, 1096]);
    await page.locator(".specimen-label").nth(i).hover();
    await checkPlayback(cover.locator("video"), slug);
    assert.equal(await page.locator('video[data-playing="true"]').count(), 1);
  }
  await page.mouse.move(1, 1);
  await page.waitForFunction(() => [...document.querySelectorAll("video")].every(v => v.paused));
  await page.getByRole("button", { name: "All", exact: true }).press("End");
  assert.equal(await covers.count(), 1);
  assert.equal(await page.locator(".specimen-label span").first().textContent(), "07");
  await page.keyboard.press("Tab");
  await checkPlayback(covers.locator("video"), "wirt-dash");
});

test("the strip keeps keyboard navigation and stops playback on a motion preference change", async t => {
  const page = await open(t, "/");
  const links = page.locator(".preview-link");
  assert.deepEqual(await links.locator("img").evaluateAll(images => images.map(img => img.getAttribute("src"))),
    slugs.map(slug => `/prints/${slug}.webp`));
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  await links.first().hover();
  await checkPlayback(links.first().locator("video"), "vinskal");
  await links.first().press("ArrowRight");
  await checkPlayback(links.nth(1).locator("video"), "corp");
  assert.equal(await links.locator('video[data-playing="true"]').count(), 1);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.waitForFunction(() => [...document.querySelectorAll("video")].every(v => v.paused && getComputedStyle(v).opacity === "0"));
  await links.nth(2).hover();
  assert.equal(await links.nth(2).locator("video").getAttribute("src"), null);
});

for (const [slug, href, label] of [
  ["wirt-dash", "/wirt-dash/", "Play Wirt Dash ↗"],
  ["thorddd", "https://github.com/Kaush10/ThorDDD", "Open ThorDDD ↗"],
]) {
  test(`${slug} has one launch action, a static reduced-motion poster and no embedded controls`, async t => {
    const page = await open(t, `/projects/${slug}/`, {
      viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: "reduce",
    });
    const hero = page.locator("#demo");
    const video = hero.locator("video");
    await video.scrollIntoViewIfNeeded();
    assert.equal(await hero.locator("iframe, button, video[controls], video[src]").count(), 0);
    assert.equal(await page.locator(`article a[href="${href}"]:visible`).count(), 1);
    assert.equal(await hero.getByRole("link", { name: label }).getAttribute("href"), href);
    assert.ok(await video.evaluate(async v => {
      const image = new Image();
      image.src = v.poster;
      await image.decode();
      return v.paused && image.naturalWidth >= 1200 && image.naturalHeight < image.naturalWidth;
    }));
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await checkPlayback(video, slug);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.waitForFunction(() => !document.querySelector("#demo video").src);
  });
}
