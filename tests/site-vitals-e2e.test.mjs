// Silent headless Playwright E2E & Core Web Vitals regression guard against the static export.
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { after, before, describe, test } from "node:test";
import { launchChrome } from "../scripts/launch-chrome.mjs";
import { serve } from "../scripts/serve-export.mjs";

const ROUTES = ["/", "/work/", "/work/vinskal/", "/work/corp/", "/work/ridu-station/", "/about/", "/links/", "/admin/"];
const DESKTOP = { viewport: { width: 1440, height: 900 } };
const MOBILE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };

let browser, server, origin;
before(async () => {
  browser = await launchChrome();
  server = await serve(resolve(import.meta.dirname, "../out"));
  origin = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  await browser?.close();
  server?.close();
});

async function openTracked(t, route, options = DESKTOP) {
  const page = await browser.newPage(options);
  page.setDefaultTimeout(10000);
  const errors = [];
  const requests = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(`console.error: ${msg.text()}`);
  });
  page.on("pageerror", (err) => errors.push(`pageerror: ${err.message}`));
  page.on("response", (res) => {
    if (res.status() >= 400) errors.push(`HTTP ${res.status()}: ${res.url()}`);
  });
  page.on("request", (req) => requests.push(req.url()));
  await page.addInitScript(() => {
    const origRaf = window.requestAnimationFrame.bind(window);
    window.__e2e = { cls: 0, rafCount: 0, rafCounting: false, origRaf };
    window.requestAnimationFrame = (cb) => origRaf((ts) => {
      if (window.__e2e.rafCounting) window.__e2e.rafCount++;
      cb(ts);
    });
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        if (!entry.hadRecentInput) window.__e2e.cls += entry.value;
      }
    }).observe({ type: "layout-shift", buffered: true });
  });
  t.after(async () => {
    await page.close();
  });
  await page.goto(`${origin}${route}`, { waitUntil: "load" });
  await page.waitForLoadState("networkidle", { timeout: 4000 }).catch(() => {});
  return { page, errors, requests };
}

describe("Route health, overflow, CLS and media integrity", { concurrency: 3 }, () => {
  for (const [mode, options] of [["desktop", DESKTOP], ["mobile", MOBILE]]) {
    for (const route of ROUTES) {
      test(`${mode} ${route} loads cleanly with zero overflow, CLS <= 0.01 and valid media`, async (t) => {
        const { page, errors } = await openTracked(t, route, options);
        await page.waitForTimeout(300);

        const state = await page.evaluate(() => {
          const imgs = [...document.images];
          const brokenImgs = imgs
            .filter((img) => (img.loading !== "lazy" ? !img.complete || img.naturalWidth === 0 : img.complete && img.naturalWidth === 0))
            .map((img) => img.getAttribute("src"));
          const brokenVideos = [...document.querySelectorAll("video")]
            .filter((v) => v.error !== null)
            .map((v) => v.getAttribute("src"));
          return {
            overflow: document.documentElement.scrollWidth - window.innerWidth,
            cls: window.__e2e.cls,
            brokenImgs,
            brokenVideos,
          };
        });

        assert.deepEqual(errors, [], `${mode} ${route} errors`);
        assert.equal(state.overflow, 0, `${mode} ${route} horizontal overflow: ${state.overflow}px`);
        assert.ok(state.cls <= 0.01, `${mode} ${route} CLS ${state.cls} exceeded 0.01`);
        assert.deepEqual(state.brokenImgs, [], `${mode} ${route} broken images`);
        assert.deepEqual(state.brokenVideos, [], `${mode} ${route} broken videos`);

        if (route === "/work/corp/" && mode === "mobile") {
          const posterSrc = await page.locator("#demo img").evaluate((img) => new URL(img.currentSrc).pathname);
          assert.equal(posterSrc, "/stages/corp-1000.webp", "mobile /work/corp/ uses responsive 1000w poster");
        }
        if (route === "/work/vinskal/" || route === "/work/corp/") {
          const lazyCount = await page.locator(".plate img[loading='lazy']").count();
          assert.ok(lazyCount >= 3, `${route} lazy-loads below-the-fold article screens`);
        }
      });
    }
  }
});

describe("PreviewStrip and lifecycle leak guards", { concurrency: 2 }, () => {
  const countRafs = (page, ms = 350) => page.evaluate(async (ms) => {
    // Let any in-flight frame settle before opening the measurement window.
    await new Promise((r) => window.__e2e.origRaf(() => window.__e2e.origRaf(r)));
    window.__e2e.rafCount = 0;
    window.__e2e.rafCounting = true;
    await new Promise((r) => setTimeout(r, ms));
    window.__e2e.rafCounting = false;
    return window.__e2e.rafCount;
  }, ms);

  const setHidden = (page, hidden) => page.evaluate((hidden) => {
    Object.defineProperty(document, "hidden", { get: () => hidden, configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
  }, hidden);

  test("/ PreviewStrip rests on prints, plays cleanly on hover/focus, and releases decoders when unhovered, scrolled away or hidden", async (t) => {
    const { page, errors } = await openTracked(t, "/", DESKTOP);

    // Act 2 (Eclipse) sleeps the horizon RAF loop once the scroll and rail spring settle.
    await page.keyboard.press("PageDown");
    await page.waitForFunction(() => {
      const act2 = Number(getComputedStyle(document.querySelector('[data-act="2"]')).opacity) === 1;
      const rail = document.querySelector("[data-scroll-rail]").getBoundingClientRect();
      const pill = document.querySelector("[data-rail-thumb]");
      const { top, height } = pill.getBoundingClientRect();
      const atMid = Math.abs((top + height / 2 - rail.top) / rail.height - 0.5) < 0.002;
      const rested = getComputedStyle(pill).clipPath === "inset(3.5px 0px round 1px)";
      return act2 && atMid && rested;
    }, null, { polling: 50 });
    const eclipseRafs = await countRafs(page, 350);
    assert.equal(eclipseRafs, 0, `expected 0 RAFs during eclipse, got ${eclipseRafs}`);

    // Move to Act 3 and verify PreviewStrip rests on editorial print thumbnails with zero stage videos loaded.
    await page.keyboard.press("End");
    await page.waitForFunction(() => Number(getComputedStyle(document.querySelector('[data-act="3"]')).opacity) === 1);
    const atRest = await page.locator(".preview-link").evaluateAll((cards) => cards.map((card) => {
      const print = card.querySelector(".preview-print");
      const stage = card.querySelector(".project-cover");
      const video = card.querySelector("video");
      return {
        printOk: Boolean(print?.getAttribute("src")?.startsWith("/prints/") && print.complete && print.naturalWidth > 0 && print.checkVisibility({ opacityProperty: true })),
        stageHidden: !stage || getComputedStyle(stage).opacity === "0",
        videoIdle: !video || (!video.getAttribute("src") && video.paused),
      };
    }));
    assert.ok(atRest.length > 0 && atRest.every((c) => c.printOk && c.stageHidden && c.videoIdle), `unexpected rest state: ${JSON.stringify(atRest)}`);

    // Hover starts playback cleanly, unhover pauses immediately and releases the decoder after fade-out.
    const vinskal = page.locator('.preview-link[href="/work/vinskal/"]');
    await vinskal.hover();
    await page.waitForFunction((card) => {
      const video = card.querySelector("video");
      return getComputedStyle(card.querySelector(".project-cover")).opacity === "1" && !video.paused && video.currentTime > 0;
    }, await vinskal.elementHandle());
    assert.equal(await page.locator('.previews video[data-playing="true"]').count(), 1);

    await page.mouse.move(2, 2);
    await page.waitForFunction((card) => card.querySelector("video").paused && getComputedStyle(card.querySelector(".project-cover")).opacity === "0", await vinskal.elementHandle());
    await page.waitForFunction((card) => !card.querySelector("video").getAttribute("src"), await vinskal.elementHandle());

    // Keyboard focus plays the focused card and releases on blur.
    await vinskal.focus();
    await page.keyboard.press("ArrowRight");
    const corp = page.locator('.preview-link[href="/work/corp/"]');
    await page.waitForFunction((card) => {
      const video = card.querySelector("video");
      return getComputedStyle(card.querySelector(".project-cover")).opacity === "1" && !video.paused && video.currentTime > 0;
    }, await corp.elementHandle());
    await corp.blur();
    await page.waitForFunction((card) => card.querySelector("video").paused && !card.querySelector("video").getAttribute("src"), await corp.elementHandle());

    // Hovering a card then scrolling back to Act 1 stops and releases playback (no invisible background decoder).
    await vinskal.hover();
    await page.waitForFunction((card) => !card.querySelector("video").paused, await vinskal.elementHandle());
    await page.keyboard.press("Home");
    await page.waitForFunction(() => Number(getComputedStyle(document.querySelector('[data-act="3"]')).opacity) === 0);
    await page.waitForFunction(() => [...document.querySelectorAll(".previews video")].every((v) => v.paused && !v.getAttribute("src")));

    // Hiding the tab pauses active stage playback and halts the HorizonCanvas RAF loop.
    await page.keyboard.press("End");
    await page.waitForFunction(() => Number(getComputedStyle(document.querySelector('[data-act="3"]')).opacity) === 1);
    await vinskal.hover();
    // Finish the End-key rail spring before measuring frames from the hidden page.
    await page.waitForFunction((card) => !card.querySelector("video").paused
      && getComputedStyle(document.querySelector("[data-rail-thumb]")).clipPath === "inset(3.5px 0px round 1px)",
    await vinskal.elementHandle(), { polling: 50 });
    await setHidden(page, true);
    await page.waitForFunction((card) => card.querySelector("video").paused, await vinskal.elementHandle(), { polling: 50 });
    const hiddenRafs = await countRafs(page, 350);
    assert.equal(hiddenRafs, 0, `expected 0 RAFs while tab is hidden, got ${hiddenRafs}`);
    await setHidden(page, false);
    await page.waitForFunction((card) => !card.querySelector("video").paused, await vinskal.elementHandle());
    assert.deepEqual(errors, []);
  });

  test("/about/ keeps timeline fluid idle above the fold and /work/ridu-station/ pauses on tab hide", async (t) => {
    const about = await openTracked(t, "/about/", DESKTOP);
    await about.page.waitForTimeout(300);
    const transformedAtTop = await about.page.locator("#archive [style*='transform-origin']").evaluateAll((els) =>
      els.filter((el) => el.style.transform && el.style.transform !== "").length,
    );
    assert.equal(transformedAtTop, 0, "off-screen timeline entries should stay untransformed at top of /about/");
    assert.deepEqual(about.errors, []);

    const ridu = await openTracked(t, "/work/ridu-station/", DESKTOP);
    await ridu.page.locator("#demo").evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
    await ridu.page.waitForFunction(() => {
      const v = document.querySelector("#demo video");
      return v && !v.paused && v.currentTime > 0;
    });
    await setHidden(ridu.page, true);
    await ridu.page.waitForFunction(() => document.querySelector("#demo video").paused, null, { polling: 50 });
    const hiddenRiduRafs = await countRafs(ridu.page, 300);
    assert.equal(hiddenRiduRafs, 0, `expected 0 RAFs on hidden /work/ridu-station/, got ${hiddenRiduRafs}`);
    await setHidden(ridu.page, false);
    await ridu.page.waitForFunction(() => !document.querySelector("#demo video").paused);
    assert.deepEqual(ridu.errors, []);
  });
});
