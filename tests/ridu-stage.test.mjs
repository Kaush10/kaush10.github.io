import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { after, before, test } from "node:test";
import { launchChrome } from "../scripts/launch-chrome.mjs";
import { serve } from "../scripts/serve-export.mjs";
import { routeDefaults } from "../src/content/locks.mjs";

let browser, server;
before(async () => {
  browser = await launchChrome();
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

// The player asks for the walkthrough as media. Only the seekable local copy comes from fetch().
function localCopies(page) {
  const copies = [];
  page.on("request", request => {
    if (request.resourceType() === "fetch" && request.url().endsWith("/ridu-iphone-walkthrough.mp4")) copies.push(request.url());
  });
  return copies;
}

// Keep the local copy downloading until the test delivers it with true or fails it with false.
async function holdCopy(page) {
  let settle;
  const pending = new Promise(done => { settle = done; });
  await page.route("**/ridu-iphone-walkthrough.mp4", async route => {
    if (route.request().resourceType() !== "fetch") return route.fallback();
    return await pending ? route.fallback() : route.abort();
  });
  return settle;
}

async function article(t, slug, { mobile = false, ranges = !mobile && slug === "ridu-station", failStream = false } = {}) {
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
    // A range request can still be in flight when the test ends.
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await page.close();
    assert.deepEqual(errors, []);
  });
  if (ranges) await supportRanges(page);
  if (failStream) await page.route("**/ridu-iphone-walkthrough.mp4", route =>
    route.request().resourceType() === "media" ? route.abort() : route.fallback());
  await page.goto(`http://127.0.0.1:${server.address().port}/work/${slug}/`);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  return page;
}

test("crossing the viewport under reduced motion preserves autoplay and manual pause separately", async t => {
  const page = await article(t, "ridu-station");
  const video = page.locator("#demo video");
  const cycle = async () => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.waitForFunction(() => document.querySelector("#demo video").paused);
    await page.evaluate(() => scrollTo({ top: document.body.scrollHeight, behavior: "instant" }));
    await video.evaluate(v => new Promise(resolve => {
      const observer = new IntersectionObserver(([entry]) => {
        if (entry.isIntersecting) return;
        observer.disconnect();
        resolve();
      });
      observer.observe(v);
    }));
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await video.scrollIntoViewIfNeeded();
  };
  await video.scrollIntoViewIfNeeded();
  await page.waitForFunction(() => document.querySelector("#demo video").currentTime > 0);
  await cycle();
  await page.waitForFunction(() => !document.querySelector("#demo video").paused);
  await page.getByRole("button", { name: "Pause walkthrough" }).click();
  await cycle();
  await page.waitForTimeout(200);
  assert.ok(await video.evaluate(v => v.paused));
});

test("the exported walkthrough loops, pauses on each chapter and keeps position across fullscreen", async t => {
  const page = await article(t, "ridu-station");
  const copies = localCopies(page);
  const host = page.locator("#demo");
  const button = name => host.getByRole("button", { name, exact: true });
  await host.evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
  await button("Pause").waitFor();
  const video = host.locator("video");
  assert.deepEqual(await video.evaluate(v => [v.loop, v.muted, v.playsInline]), [true, true, true]);
  assert.equal(await host.locator(".ridu-chapters button").count(), 4);
  for (const [name, start] of [["Yixuan's discs", 5], ["Remielle's discs", 10], ["W-Engines", 15], ["Top Drawer", 0]]) {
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
  assert.equal(await video.evaluate(v => v.currentTime), 1);
  await button("Play").click();
  await page.waitForFunction(() => document.querySelector("#demo video").currentTime > 1.2);
  assert.deepEqual(copies, []);
});

test("without byte ranges, jumps share one local copy and Play starts at the latest chapter", async t => {
  const page = await article(t, "ridu-station", { ranges: false });
  const copies = localCopies(page);
  const settle = await holdCopy(page);
  const host = page.locator("#demo");
  const button = name => host.getByRole("button", { name, exact: true });
  await host.evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
  await button("Pause").waitFor();
  await page.waitForFunction(() => document.querySelector("#demo video").currentTime > .5);
  await button("Yixuan's discs").click();
  // Every position the walkthrough shows while it runs, from the first jump on.
  await host.locator("video").evaluate(el => {
    window.shown = [];
    el.addEventListener("timeupdate", () => { if (!el.paused) window.shown.push(el.currentTime); });
  });
  await button("Play").click();
  await button("Pause").waitFor();
  await button("Remielle's discs").click();
  await button("Play").click();
  await button("Pause").waitFor();
  // No playhead loop while Play is waiting for the copy.
  const frames = await page.evaluate(async () => {
    const raf = window.requestAnimationFrame.bind(window);
    await new Promise(resolve => raf(() => raf(resolve)));
    let count = 0;
    window.requestAnimationFrame = callback => { count++; return raf(callback); };
    await new Promise(resolve => setTimeout(resolve, 800));
    window.requestAnimationFrame = raf;
    return count;
  });
  assert.equal(frames, 0);
  assert.equal(await button("Remielle's discs").getAttribute("aria-current"), "step");
  assert.deepEqual(await page.evaluate(() => window.shown), []);
  settle(true);
  await page.waitForFunction(() => {
    const v = document.querySelector("#demo video");
    return !v.paused && v.currentTime > 10.2;
  });
  await button("Pause").waitFor();
  assert.deepEqual(await page.evaluate(() => window.shown.filter(time => time < 10)), []);
  assert.equal(copies.length, 1);
});

test("an initial media failure offers a working retry even when it precedes hydration", async t => {
  const page = await article(t, "ridu-station", { ranges: false, failStream: true });
  await page.getByRole("button", { name: "Retry walkthrough" }).click();
  await page.waitForFunction(() => document.querySelector("#demo video").currentTime > 0);
  assert.equal(await page.locator("#demo [role=alert]").count(), 0);
});

test("a failed local copy stops the walkthrough and offers a retry", async t => {
  const page = await article(t, "ridu-station", { ranges: false });
  const settle = await holdCopy(page);
  const host = page.locator("#demo");
  const button = name => host.getByRole("button", { name, exact: true });
  await host.evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
  await button("Pause").waitFor();
  await button("Remielle's discs").click();
  await button("Play").click();
  await button("Pause").waitFor();
  settle(false);
  await host.getByRole("alert").waitFor();
  await button("Retry walkthrough").waitFor();
  assert.deepEqual(await host.evaluate(el => {
    const play = el.querySelector(".stage-bar button");
    return [play.textContent, play.disabled, el.querySelector("video").paused];
  }), ["Retry", false, true]);
});

test("mobile reduced motion keeps the poster still and supports chapters without byte ranges or native fullscreen", async t => {
  const page = await article(t, "ridu-station", { mobile: true });
  const host = page.locator("#demo");
  await host.evaluate(el => { el.requestFullscreen = undefined; el.scrollIntoView({ block: "center", behavior: "instant" }); });
  await page.waitForFunction(() => document.querySelector("#demo video").readyState >= 1);
  assert.equal(await host.locator("video").evaluate(v => v.paused), true);
  await host.getByText("W-Engines").tap();
  await page.waitForFunction(() => {
    const video = document.querySelector("#demo video");
    return video.paused && Math.abs(video.currentTime - 15) < .05 && video.readyState >= 2 && !video.seeking;
  });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await host.getByText("Expand ↗").tap();
  await host.getByText("Exit fullscreen").waitFor();
  assert.ok(await page.locator("article > header").evaluate(el => el.inert));
  assert.ok(await host.evaluate(el => el.scrollWidth <= innerWidth && el.scrollHeight <= innerHeight + 1));
  await page.keyboard.press("Escape");
  await host.getByText("Expand ↗").waitFor();
  assert.ok(await host.locator("video").evaluate(v => v.paused && Math.abs(v.currentTime - 15) < .05));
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
  await clips.last().evaluate(async video => {
    await video.play();
    video.pause();
  });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.waitForTimeout(150);
  assert.ok(await clips.last().evaluate(video => video.paused));
});

test("all exported articles match their editable copy and frame order, and unwritten ones leave the prose out", () => {
  for (const slug of ["vinskal", "corp", "ridu-station", "thorddd", "rr-custom-homes", "thock-co", "seoulwalk", "nightline-90", "kslop", "cyberworlds", "wirt-dash", "fuhdev"]) {
    const copy = JSON.parse(readFileSync(new URL(`../src/content/projects/${slug}/copy.json`, import.meta.url)));
    const page = readFileSync(new URL(`../out/work/${slug}/index.html`, import.meta.url), "utf8")
      .replaceAll("&#x27;", "'").replaceAll("&amp;", "&").replaceAll("&quot;", '"');
    assert.ok(page.includes(`name="description" content="${copy.summary}"`), slug);
    const html = page.match(/<article.*<\/article>/s)[0].replace(/<[^>]+>/g, "");
    const { unwritten } = routeDefaults("project:" + slug);
    const lead = copy.lead.split("\n\n");
    const prose = [...lead, ...[...copy.frames, ...(copy.closing ? [copy.closing] : [])].flatMap(f => [f.heading, ...f.paragraphs])].filter(Boolean);
    if (unwritten) for (const text of prose) assert.ok(!html.includes(text), `${slug}: ${text}`);
    let at = 0;
    for (const text of [copy.title, ...(copy.closing?.heading === "" ? [] : [copy.summary]), ...lead, ...copy.frames.flatMap(f => [f.heading, ...f.paragraphs, f.caption]),
      ...(copy.closing ? [copy.closing.heading, ...copy.closing.paragraphs] : [])].filter(text => text && (!unwritten || !prose.includes(text)))) {
      at = html.indexOf(text.replaceAll("`", "").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1"), at);
      assert.ok(at >= 0, `${slug}: ${text}`);
    }
  }
});
