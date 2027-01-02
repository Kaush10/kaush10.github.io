// Silent headless Playwright E2E & Core Web Vitals regression guard against the static export.
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { after, before, describe, test } from "node:test";
import { launchChrome } from "../scripts/launch-chrome.mjs";
import { serve } from "../scripts/serve-export.mjs";

const ROUTES = ["/", "/work/", "/work/vinskal/", "/work/corp/", "/work/ridu-station/", "/about/", "/links/", "/world/", "/admin/"];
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

async function openTracked(t, route, options = DESKTOP, init) {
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
  if (init) await page.addInitScript(init);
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
          const imgsMissingHints = imgs
            .filter((img) => !img.hasAttribute("width") || !img.hasAttribute("height") || img.getAttribute("decoding") !== "async")
            .map((img) => img.getAttribute("src"));
          return {
            overflow: document.documentElement.scrollWidth - window.innerWidth,
            cls: window.__e2e.cls,
            brokenImgs,
            brokenVideos,
            imgsMissingHints,
          };
        });

        assert.deepEqual(errors, [], `${mode} ${route} errors`);
        assert.equal(state.overflow, 0, `${mode} ${route} horizontal overflow: ${state.overflow}px`);
        assert.ok(state.cls <= 0.01, `${mode} ${route} CLS ${state.cls} exceeded 0.01`);
        assert.deepEqual(state.brokenImgs, [], `${mode} ${route} broken images`);
        assert.deepEqual(state.brokenVideos, [], `${mode} ${route} broken videos`);
        assert.deepEqual(state.imgsMissingHints, [], `${mode} ${route} images missing width/height/decoding=async`);

        if (route === "/about/") {
          const footerImg = await page.locator(".frame-boba img").getAttribute("loading");
          const bobaPreload = await page.locator('link[rel="preload"][href*="boba"]').count();
          assert.equal(footerImg, "lazy", "/about/ footer mark should lazy-load");
          assert.equal(bobaPreload, 0, "/about/ should not preload below-the-fold footer image");
        }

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
  // Scroll out and back before the browser delivers a batch of intersections.
  function batchedVisibility() {
    window.IntersectionObserver = class extends IntersectionObserver {
      constructor(callback, options) {
        super((entries, observer) => {
          const last = entries.at(-1);
          if (last.target.matches(".hero, #about, video")) {
            entries.unshift({ target: last.target, isIntersecting: !last.isIntersecting });
          }
          callback(entries, observer);
        }, options);
      }
    };
  }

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

  async function loseContext(canvas) {
    return canvas.evaluate(el => new Promise(resolve => {
      window.loss = el.getContext("webgl2").getExtension("WEBGL_lose_context");
      el.addEventListener("webglcontextlost", e => resolve(e.defaultPrevented), { once: true });
      window.loss.loseContext();
    }));
  }

  test("Horizon keeps the CSS light through a lost-context resize and rebuilds on restore", async t => {
    const { page, errors } = await openTracked(t, "/");
    const canvas = page.locator("canvas.horizon-light");
    await canvas.waitFor();
    const recoverable = await loseContext(canvas);
    await page.locator("[data-css-light]").waitFor();
    await page.setViewportSize({ width: 1100, height: 720 });
    await page.keyboard.press("End");
    await page.waitForFunction(() => getComputedStyle(document.querySelector('[data-act="3"]')).opacity === "1");
    assert.equal(await canvas.getAttribute("data-live"), "false");
    assert.ok(recoverable);
    await page.evaluate(() => window.loss.restoreContext());
    await canvas.waitFor();
    assert.ok(await canvas.evaluate(el => {
      const gl = el.getContext("webgl2");
      return el.width === el.clientWidth && !!gl.getParameter(gl.CURRENT_PROGRAM);
    }));
    assert.deepEqual(errors, []);
  });

  test("restoring before the first reduced-motion frame starts just one renderer", async t => {
    const { page } = await openTracked(t, "/");
    const canvas = page.locator("canvas.horizon-light");
    await canvas.waitFor();
    await loseContext(canvas);
    const now = Date.now();
    await page.clock.install({ time: now });
    await page.clock.pauseAt(now + 1000);
    await canvas.evaluate(el => {
      const gl = el.getContext("webgl2");
      const create = gl.createProgram.bind(gl);
      window.programs = 0;
      gl.createProgram = () => { window.programs++; return create(); };
    });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.waitForFunction(() => window.dispatchEvent(new WheelEvent("wheel", { deltaY: 100, cancelable: true })));
    await canvas.evaluate(el => new Promise(resolve => {
      el.addEventListener("webglcontextrestored", () => resolve(), { once: true });
      window.loss.restoreContext();
    }));
    await page.clock.runFor(50);
    await page.clock.resume();
    assert.equal(await page.evaluate(() => window.programs), 1);
  });

  for (const resource of ["Program", "Shader", "Buffer", "Texture"]) {
    test(`Horizon keeps the CSS light and releases partial resources without a WebGL ${resource}`, async t => {
      const { page, errors } = await openTracked(t, "/", DESKTOP, `{
        const gl = WebGL2RenderingContext.prototype;
        const create = gl.createProgram, remove = gl.deleteProgram;
        window.programs = 0;
        gl.createProgram = function() { window.programs++; return create.call(this); };
        gl.deleteProgram = function(p) { window.programs--; remove.call(this, p); };
        gl.create${resource} = () => { window.denied = true; return null; };
      }`);
      assert.deepEqual(await page.evaluate(() => [window.denied, window.programs, !!document.querySelector("[data-css-light]")]), [true, 0, true]);
      assert.deepEqual(errors, []);
    });
  }

  test("an intersection queued before blur cannot restart the old film", async t => {
    const { page } = await openTracked(t, "/work/", DESKTOP, () => {
      window.IntersectionObserver = class extends IntersectionObserver {
        constructor(callback, options) {
          super((entries, observer) => {
            if (entries[0].target.matches("video")) window.deliver = () => callback(entries, observer);
            else callback(entries, observer);
          }, options);
        }
      };
    });
    const row = page.locator(".specimen-label").first();
    await row.focus();
    await page.waitForFunction(() => window.deliver);
    await row.blur();
    await page.evaluate(() => window.deliver());
    assert.equal(await page.locator(".specimens video[src]").count(), 0);
  });

  test("leaving home releases the preview even during its fade-out", async t => {
    const { page } = await openTracked(t, "/");
    await page.keyboard.press("End");
    const card = page.locator('.preview-link[href="/work/vinskal/"]');
    await card.hover();
    await page.waitForFunction(() => (window.film = document.querySelector(".previews video[src]")) && !window.film.paused);
    await page.locator('header a[href="/about/"]').click();
    await page.locator(".hero-scene").waitFor();
    await page.waitForFunction(() => window.film.paused && window.film.networkState === HTMLMediaElement.NETWORK_EMPTY
      && !window.film.hasAttribute("src"));
  });

  test("/ PreviewStrip rests on prints, plays cleanly on hover/focus, and releases decoders when unhovered, scrolled away or hidden", async (t) => {
    const { page, errors } = await openTracked(t, "/", DESKTOP, batchedVisibility);

    // Act 2 (Eclipse) sleeps the horizon RAF loop once the scroll and rail spring settle.
    await page.keyboard.press("PageDown");
    await page.waitForFunction(() => {
      const act2 = Number(getComputedStyle(document.querySelector('[data-act="2"]')).opacity) === 1;
      const rail = document.querySelector("[data-scroll-rail]").getBoundingClientRect();
      const pill = document.querySelector("[data-rail-thumb]");
      const { top, height } = pill.getBoundingClientRect();
      // The pill can already be square in the last fraction of the landing spring.
      const atMid = (top + height / 2 - rail.top) / rail.height === 0.5;
      const rested = getComputedStyle(pill).clipPath === "inset(3.5px 0px round 1px)";
      const named = document.querySelector(".horizon-name").innerText === "kaush rajesh";
      return act2 && atMid && rested && named;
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

  test("a lost hero hands off to the still and recovers without two scenes", async t => {
    const { page, errors } = await openTracked(t, "/about/");
    const hero = page.locator(".hero-scene[data-ready] canvas");
    await hero.waitFor();
    await loseContext(hero);
    await page.locator(".hero-fallback").waitFor({ timeout: 1500 });
    const reload = page.waitForEvent("request", req => req.url().includes("hero-scene.json"));
    const { promise, resolve } = Promise.withResolvers();
    await page.route("**/hero-scene.json*", async route => { await promise; await route.continue(); });
    await page.evaluate(() => window.loss.restoreContext());
    await reload;
    const still = await page.locator(".hero-fallback").isVisible();
    resolve();
    assert.ok(still);
    await hero.waitFor();
    assert.equal(await page.evaluate(() => window.UnicornStudio.scenes.length), 1);
    assert.deepEqual(errors, []);
  });

  test("a background tab does not time out a healthy hero before its first paint", async t => {
    const { page } = await openTracked(t, "/about/", DESKTOP, () => {
      Object.defineProperty(document, "hidden", { configurable: true, value: true });
      const timeout = window.setTimeout;
      window.setTimeout = (fn, ms, ...args) => timeout(fn, ms === 10000 ? 100 : ms, ...args);
      window.UnicornStudio = {
        addScene: () => new Promise(resolve => { window.ready = () => resolve({ destroy() {} }); }),
      };
    });
    await setHidden(page, false);
    await page.evaluate(() => window.ready());
    await page.locator(".hero-scene[data-ready]").waitFor({ timeout: 1500 });
  });

  test("the landed paper draws again after WebGL restoration without replaying the fall", async t => {
    const { page, errors } = await openTracked(t, "/about/", { ...DESKTOP, reducedMotion: "reduce" });
    await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
    await page.locator(".resume-beam").waitFor();
    const canvas = page.locator(".resume-canvas");
    assert.ok(await loseContext(canvas));
    await canvas.evaluate(el => {
      const gl = el.getContext("webgl2");
      const draw = gl.drawElements;
      gl.drawElements = function (...args) { window.redrawn = true; draw.apply(this, args); };
      window.loss.restoreContext();
    });
    await page.waitForFunction(() => window.redrawn, null, { timeout: 2000 });
    assert.equal(await canvas.evaluate(el => el.style.filter), "");
    assert.deepEqual(errors, []);
  });

  for (const [route, selector] of [["/", "canvas.horizon-light"], ["/about/", ".resume-canvas"]]) {
    test(`${route} matches a new display density without a layout resize`, async t => {
      const { page } = await openTracked(t, route, { ...DESKTOP, reducedMotion: "reduce" });
      if (route === "/about/") {
        await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
        await page.locator(".resume-beam").waitFor();
      }
      const canvas = page.locator(selector);
      await canvas.waitFor();
      const cdp = await page.context().newCDPSession(page);
      await cdp.send("Emulation.setDeviceMetricsOverride", { ...DESKTOP.viewport, deviceScaleFactor: 2, mobile: false });
      // CDP changes devicePixelRatio silently until Chrome reevaluates media queries.
      await page.emulateMedia({ colorScheme: "dark" });
      await page.waitForFunction(el => el.width === el.clientWidth * 2, await canvas.elementHandle(), { timeout: 1500 });
    });
  }

  test("the history section wakes without a shove from a pointer that stopped on the hero", async t => {
    const { page } = await openTracked(t, "/about/");
    const entry = page.locator("#history .entry-dim > div").first();
    await entry.evaluate(el => {
      const { left, width } = el.getBoundingClientRect();
      const clientX = left + width / 2;
      for (const x of [clientX + 650, clientX]) {
        window.dispatchEvent(new PointerEvent("pointermove", { clientX: x, clientY: innerHeight / 2 }));
      }
    });
    await page.waitForTimeout(1000);
    await entry.evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
    await page.waitForFunction(el => !!el.style.transform, await entry.elementHandle());
    await page.waitForTimeout(250);
    const x = await entry.evaluate(el => new DOMMatrix(getComputedStyle(el).transform).m41);
    assert.ok(Math.abs(x) < 10, `entry drifted ${x}px`);
  });

  test("/about/ responds to live motion changes in the hero, bio, rail and history", async t => {
    const { page, errors } = await openTracked(t, "/about/", DESKTOP, batchedVisibility);
    await page.waitForFunction(() => window.UnicornStudio?.scenes[0]?.paused === false);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.waitForFunction(() => window.UnicornStudio.scenes[0].paused);
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.waitForFunction(() => !window.UnicornStudio.scenes[0].paused);
    await page.locator("#about").evaluate(el => el.scrollIntoView({ behavior: "instant" }));
    await page.mouse.move(1200, 400);
    await page.waitForFunction(() => document.querySelector(".spot-lean").style.transform.startsWith("rotate(-"));
    await page.locator("#history").evaluate(el => el.scrollIntoView({ behavior: "instant" }));
    const floating = "#history [style*='will-change: transform']";
    await page.locator(floating).first().waitFor();
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.locator(floating).first().waitFor({ state: "detached" });
    assert.equal(await page.locator(".spot-lean").evaluate(el => el.style.transform), "");
    assert.ok(await page.locator(".entry-dim").evaluateAll(all => all.every(el => !el.style.translate && !el.style.opacity)));
    await page.getByRole("button", { name: "Bio", exact: true }).click();
    assert.ok(await page.locator("#about").evaluate(el => el.getBoundingClientRect().top < innerHeight));
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.locator("#history").evaluate(el => el.scrollIntoView({ behavior: "instant" }));
    await page.locator(floating).first().waitFor();
    assert.deepEqual(errors, []);
  });

  async function interruptShader(page, reject) {
    await page.evaluate(reject => {
      const gl = WebGL2RenderingContext.prototype;
      const read = gl.getProgramParameter;
      const remove = gl.deleteProgram;
      gl.deleteProgram = function(program) {
        if (this.canvas.matches(".resume-canvas")) window.released = true;
        remove.call(this, program);
      };
      gl.getProgramParameter = function(program, key) {
        // Hold COMPLETION_STATUS_KHR only for the paper.
        if (this.canvas.matches(".resume-canvas") && key === 0x91b1 && !window.releasePaper) {
          window.compiling = true;
          if (reject) throw new Error("Shader unavailable");
          return false;
        }
        return read.call(this, program, key);
      };
      scrollTo({ top: document.body.scrollHeight, behavior: "instant" });
    }, reject);
    await page.waitForFunction(() => window.compiling);
  }

  test("a failed compile releases the paper's programs and leaves the resume available", async t => {
    const { page, errors } = await openTracked(t, "/about/");
    await interruptShader(page, true);
    await page.locator(".resume-link[data-open]").waitFor();
    assert.ok(await page.evaluate(() => window.released));
    assert.deepEqual(errors, []);
  });

  test("crossing home releases an unfinished paper without waiting for the shader", async t => {
    const { page, errors } = await openTracked(t, "/about/");
    await interruptShader(page, false);
    await page.locator('.site-header a[href="/"]').click();
    await page.locator(".acts").waitFor();
    await page.waitForFunction(() => window.released);
    assert.deepEqual(errors, []);
  });

  test("a stalled shader cannot hide the resume, and a late first frame uses the rotated canvas", async t => {
    const { page, errors } = await openTracked(t, "/about/");
    await interruptShader(page, false);
    await page.setViewportSize({ width: 800, height: 600 });
    await page.locator(".resume-link[data-open]").waitFor();
    await page.evaluate(() => { window.releasePaper = true; });
    await page.waitForFunction(() => {
      const canvas = document.querySelector(".resume-canvas");
      const apex = document.querySelector(".resume-lamp").style.getPropertyValue("--apex");
      return canvas.width === canvas.clientWidth && parseFloat(apex) === canvas.clientWidth / 2;
    });
    assert.deepEqual(errors, []);
  });

  test("a late shader cannot extend the resume deadline by a second fall", async t => {
    const { page } = await openTracked(t, "/about/");
    await interruptShader(page, false);
    await page.waitForTimeout(2700);
    await page.evaluate(() => { window.releasePaper = true; });
    await page.locator(".resume-link[data-open]").waitFor({ timeout: 1100 });
  });

  test("the falling paper pauses offscreen and settles immediately when motion is reduced", async t => {
    const { page, errors } = await openTracked(t, "/about/");
    await page.evaluate(() => scrollTo({ top: document.body.scrollHeight, behavior: "instant" }));
    await page.waitForFunction(() => document.querySelector(".resume-canvas").style.filter);
    await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
    await page.locator(".resume-drop[data-visible]").waitFor({ state: "detached" });
    const filter = () => page.locator(".resume-canvas").evaluate(el => el.style.filter);
    const paused = await filter();
    await page.waitForTimeout(500);
    assert.equal(await filter(), paused);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.locator(".resume-link[data-open]").waitFor();
    assert.equal(await filter(), "");
    assert.deepEqual(errors, []);
  });

  test("a jump to the end reveals the resume after rotating to a short viewport", async t => {
    const { page } = await openTracked(t, "/about/", { ...MOBILE, reducedMotion: "reduce" });
    await page.setViewportSize({ width: 844, height: 320 });
    await page.evaluate(() => scrollTo({ top: document.body.scrollHeight, behavior: "instant" }));
    await page.locator(".resume-link[data-open]").waitFor();
    assert.equal(await page.locator(".resume-link").evaluate(el => getComputedStyle(el).pointerEvents), "auto");
  });

  test("/about/ keeps timeline fluid idle above the fold and /work/ridu-station/ pauses on tab hide", async (t) => {
    const about = await openTracked(t, "/about/", DESKTOP);
    await about.page.waitForTimeout(300);
    const transformedAtTop = await about.page.locator("#history [style*='transform-origin']").evaluateAll((els) =>
      els.filter((el) => el.style.transform && el.style.transform !== "").length,
    );
    assert.equal(transformedAtTop, 0, "off-screen timeline entries should stay untransformed at top of /about/");
    assert.deepEqual(about.errors, []);

    const ridu = await openTracked(t, "/work/ridu-station/", DESKTOP, batchedVisibility);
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
