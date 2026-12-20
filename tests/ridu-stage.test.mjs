import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { after, before, test } from "node:test";
import { chromium } from "playwright-core";
import { serve } from "../scripts/serve-export.mjs";

let browser, server;
before(async () => {
  browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" });
  server = await serve(resolve(import.meta.dirname, "../out"));
});
after(async () => {
  await browser?.close();
  server?.close();
});

async function supportRanges(page) {
  // The static export helper serves whole files. Chrome needs byte ranges for MP4 seeking.
  await page.route("**/*.mp4", async route => {
    const response = await route.fetch();
    const bytes = await response.body();
    const start = Number(route.request().headers().range?.match(/^bytes=(\d+)-/)?.[1] ?? 0);
    await route.fulfill({
      status: 206,
      headers: {
        "Content-Type": "video/mp4",
        "Accept-Ranges": "bytes",
        "Content-Range": `bytes ${start}-${bytes.length - 1}/${bytes.length}`,
      },
      body: bytes.subarray(start),
    });
  });
}

async function article(t, slug, mobile = false) {
  const page = await browser.newPage({
    viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
    deviceScaleFactor: 2, isMobile: mobile, hasTouch: mobile,
    reducedMotion: mobile ? "reduce" : "no-preference",
  });
  const errors = [];
  page.setDefaultTimeout(8000);
  page.on("pageerror", error => errors.push(error.message));
  page.on("response", response => { if (response.status() >= 400) errors.push(response.url()); });
  t.after(async () => {
    await page.close();
    assert.deepEqual(errors, []);
  });
  if (!mobile && slug === "ridu-station") await supportRanges(page);
  await page.goto(`http://127.0.0.1:${server.address().port}/projects/${slug}/`);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  return page;
}

test("the exported walkthrough loops, pauses on each chapter and keeps position across fullscreen", async t => {
  const page = await article(t, "ridu-station");
  const host = page.locator("#demo");
  const button = name => host.getByRole("button", { name, exact: true });
  await host.evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
  await button("Pause").waitFor();
  const video = host.locator("video");
  assert.deepEqual(await video.evaluate(v => [v.loop, v.muted, v.playsInline]), [true, true, true]);
  for (const [name, start] of [["Today", 3], ["Medium drawer", 6], ["Expanded drawer", 9], ["Pull planner", 12],
    ["Refunds", 16], ["Agent preview", 18.5], ["Yixuan", 20], ["Boss dossier", 23], ["Launch visor", 0]]) {
    await button(name).click();
    await page.waitForFunction(time => {
      const v = document.querySelector("#demo video");
      return v.paused && !v.seeking && v.readyState >= 2 && Math.abs(v.currentTime - time) < .05;
    }, start);
    assert.equal(await button(name).getAttribute("aria-current"), "step");
  }
  await host.getByRole("slider").press("ArrowRight");
  await button("Expand ↗").click();
  await button("Exit fullscreen").waitFor();
  await page.keyboard.press("Escape");
  await button("Expand ↗").waitFor();
  assert.equal(await video.evaluate(v => v.currentTime), .1);
  await button("Play").click();
  await page.waitForFunction(() => document.querySelector("#demo video").currentTime > .2);
});

test("mobile reduced motion keeps the poster still and supports chapters without byte ranges or native fullscreen", async t => {
  const page = await article(t, "ridu-station", true);
  const host = page.locator("#demo");
  await host.evaluate(el => { el.requestFullscreen = undefined; el.scrollIntoView({ block: "center", behavior: "instant" }); });
  await page.waitForFunction(() => document.querySelector("#demo video").readyState >= 1);
  assert.equal(await host.locator("video").evaluate(v => v.paused), true);
  await host.getByText("Expanded drawer").tap();
  await page.waitForFunction(() => {
    const video = document.querySelector("#demo video");
    return video.paused && video.currentTime === 9 && video.readyState >= 2 && !video.seeking;
  });
  await host.getByText("Expand ↗").tap();
  await host.getByText("Exit fullscreen").waitFor();
  assert.ok(await page.locator("article > header").evaluate(el => el.inert));
  assert.ok(await host.evaluate(el => el.scrollWidth <= innerWidth && el.scrollHeight <= innerHeight + 1));
  await page.keyboard.press("Escape");
  await host.getByText("Expand ↗").waitFor();
  assert.equal(await host.locator("video").evaluate(v => v.currentTime), 9);
  assert.equal(await page.locator("article > header").evaluate(el => el.inert), false);
});

test("Wirt Dash gallery clips play inline, keep their posters and stop for reduced motion", async t => {
  const page = await article(t, "wirt-dash");
  assert.equal(await page.locator("#demo video:not([controls])").count(), 1);
  const clips = page.locator("article video:not(#demo video)");
  assert.equal(await clips.count(), 3);
  for (const video of await clips.all()) {
    await video.evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
    await page.waitForFunction(el => !el.paused && el.currentTime > 0, await video.elementHandle());
    assert.ok(await video.evaluate(v => v.muted && v.playsInline && v.loop && v.controls && v.poster.endsWith(".webp")));
  }
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.waitForFunction(() => [...document.querySelectorAll("article video")].every(el => el.paused));
});

test("all seven exported articles match their editable copy and frame order", () => {
  for (const slug of ["vinskal", "corp", "ridu-station", "thorddd", "rr-custom-homes", "thock-co", "wirt-dash"]) {
    const copy = JSON.parse(readFileSync(new URL(`../src/content/projects/${slug}/copy.json`, import.meta.url)));
    const html = readFileSync(new URL(`../out/projects/${slug}/index.html`, import.meta.url), "utf8")
      .replaceAll("&#x27;", "'").replaceAll("&amp;", "&").replaceAll("&quot;", '"');
    let at = 0;
    for (const text of [copy.title, copy.summary, copy.lead, ...copy.frames.flatMap(f => [f.heading, ...f.paragraphs, f.caption]),
      ...(copy.closing ? [copy.closing.heading, ...copy.closing.paragraphs] : [])]) {
      at = html.indexOf(text, at);
      assert.ok(at >= 0, `${slug}: ${text}`);
    }
  }
});
