// Exercise the case-study stages, index and inspector in the export made by npm run build.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { after, before, describe, test } from "node:test";
import { launchChrome } from "../scripts/launch-chrome.mjs";
import { serve } from "../scripts/serve-export.mjs";
import { routeDefaults } from "../src/content/locks.mjs";

const out = resolve(import.meta.dirname, "../out");
const slugs = ["vinskal", "corp", "ridu-station", "thorddd", "rr-custom-homes", "thock-co", "seoulwalk", "cyberworlds", "nightline-90", "wirt-dash", "kslop"];
/** This one has an article, and is in no list until the Console says otherwise. */
const articles = [...slugs, "fuhdev"];
const copy = Object.fromEntries(articles.map(slug =>
  [slug, JSON.parse(readFileSync(resolve(import.meta.dirname, `../src/content/projects/${slug}/copy.json`), "utf8"))]));

let browser, server;
before(async () => {
  browser = await launchChrome();
  server = await serve(out);
});
after(async () => {
  await browser?.close();
  server?.close();
});

async function open(t, path, { mobile = false, reduced = false, copies } = {}) {
  const page = await browser.newPage({
    viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
    isMobile: mobile, hasTouch: mobile, reducedMotion: reduced ? "reduce" : "no-preference",
  });
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  t.after(async () => {
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await page.close();
    assert.deepEqual(errors, []);
  });
  if (copies) await page.route("**/ridu-iphone-walkthrough.mp4", async route => {
    if (route.request().resourceType() === "fetch") return copies(route);
    if (route.request().resourceType() !== "media") return route.fallback();
    const headers = { ...route.request().headers() };
    delete headers.range;
    const response = await route.fetch({ headers });
    const responseHeaders = { ...response.headers() };
    delete responseHeaders["accept-ranges"];
    await route.fulfill({ status: 200, headers: responseHeaders, body: await response.body() });
  });
  await page.goto(`http://127.0.0.1:${server.address().port}${path}`);
  return page;
}

async function ridu(t, options) {
  const page = await open(t, "/work/ridu-station/", options);
  const stage = page.locator("#demo");
  await stage.evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
  await page.waitForFunction(() => document.querySelector("#demo video").readyState >= 1);
  const at = seconds => page.waitForFunction(seconds => {
    const v = document.querySelector("#demo video");
    return v.paused && !v.seeking && v.readyState >= 2 && Math.abs(v.currentTime - seconds) < .05;
  }, seconds);
  return { page, stage, at, chapters: stage.locator(".ridu-chapters button"), slider: stage.getByRole("slider") };
}

const focused = locator => locator.evaluate(el => el === document.activeElement);
const paused = page => page.waitForFunction(() => document.querySelector("#demo video").paused);
const playing = page => page.waitForFunction(() => {
  const v = document.querySelector("#demo video");
  return !v.paused && v.currentTime > 0;
});

// WCAG contrast between an element's text and the first opaque background behind it.
const contrast = locator => locator.evaluate(el => {
  const channels = color => color.match(/[\d.]+/g).map(Number);
  const luminance = color => channels(color).slice(0, 3)
    .map(c => (c /= 255) <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4)
    .reduce((sum, c, i) => sum + c * [.2126, .7152, .0722][i], 0);
  let behind = el;
  while (behind && (channels(getComputedStyle(behind).backgroundColor)[3] ?? 1) < 1) behind = behind.parentElement;
  const tones = [getComputedStyle(el).color, document.fullscreenElement && !document.fullscreenElement.contains(behind)
    ? "rgb(0, 0, 0)" : getComputedStyle(behind).backgroundColor].map(luminance).sort();
  return (tones[1] + .05) / (tones[0] + .05);
});

describe("Ridu Station walkthrough", { concurrency: 3 }, () => {
  test("a rejected fullscreen exit leaves the controls usable for a retry", async t => {
    const { page, stage } = await ridu(t);
    await stage.getByRole("button", { name: "Expand ↗" }).click();
    const exit = stage.getByRole("button", { name: "Exit fullscreen" });
    await page.evaluate(() => {
      document.exitFullscreen = () => {
        delete document.exitFullscreen;
        return Promise.reject(new TypeError("Exit interrupted"));
      };
    });
    await exit.click();
    assert.ok(await page.evaluate(() => !!document.fullscreenElement));
    await exit.click();
    await stage.getByRole("button", { name: "Expand ↗" }).waitFor();
    await page.waitForFunction(() => !document.querySelector(".article-header").inert);
  });

  test("fullscreen keeps the toolbar readable", async t => {
    const { page, stage } = await ridu(t);
    await stage.getByRole("button", { name: "Expand ↗" }).click();
    const exit = stage.getByRole("button", { name: "Exit fullscreen" });
    await exit.waitFor();
    assert.ok(await page.evaluate(() => document.fullscreenElement?.id === "demo"));
    await page.mouse.move(700, 400);
    // The buttons fade to their new colors.
    await stage.evaluate(el => Promise.allSettled(el.getAnimations({ subtree: true }).map(a => a.finished)));
    for (const control of [exit, stage.locator(".stage-bar button").first(), stage.locator(".stage-bar span").first()])
      assert.ok(await contrast(control) >= 7, await control.innerText());
    assert.ok(await stage.evaluate(el => el.scrollHeight <= innerHeight + 1));
  });

  test("a phone without element fullscreen fills the screen and returns to the same scroll position", async t => {
    const { page, stage } = await ridu(t, { mobile: true, reduced: true });
    await stage.evaluate(el => { el.requestFullscreen = undefined; });
    const top = await page.evaluate(() => scrollY);
    await stage.getByRole("button", { name: "Expand ↗" }).tap();
    const exit = stage.getByRole("button", { name: "Exit fullscreen" });
    await exit.waitFor();
    assert.deepEqual(await stage.evaluate(el => {
      const box = el.getBoundingClientRect();
      return [box.left, box.top, box.width, box.height];
    }), [0, 0, 390, 844]);
    assert.ok(await stage.evaluate(el => el.scrollHeight <= innerHeight + 1));
    await exit.tap();
    await stage.getByRole("button", { name: "Expand ↗" }).waitFor();
    assert.equal(await page.evaluate(() => scrollY), top);
  });

  test("Escape exits fallback fullscreen after focus leaves the toolbar", async t => {
    const { page, stage } = await ridu(t, { reduced: true });
    await stage.evaluate(el => { el.requestFullscreen = undefined; });
    await stage.getByRole("button", { name: "Expand ↗" }).click();
    await stage.locator(".ridu-theater").click({ position: { x: 4, y: 4 } });
    await page.keyboard.press("Escape");
    await stage.getByRole("button", { name: "Expand ↗" }).waitFor({ timeout: 1200 });
    assert.ok(await focused(stage.getByRole("button", { name: "Expand ↗" })));
  });

  test("chapters are one tab stop and arrow keys jump between them", async t => {
    const { page, at, chapters, slider } = await ridu(t, { reduced: true });
    assert.equal(await chapters.evaluateAll(items => items.filter(item => item.tabIndex === 0).length), 1);
    await chapters.first().press("ArrowDown");
    await at(5);
    assert.ok(await focused(chapters.nth(1)));
    assert.equal(await chapters.nth(1).getAttribute("aria-current"), "step");
    for (const [key, index, seconds] of [["End", 3, 15], ["ArrowDown", 0, 0], ["ArrowUp", 3, 15], ["Home", 0, 0]]) {
      await page.keyboard.press(key);
      await at(seconds);
      assert.ok(await focused(chapters.nth(index)), key);
    }
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Shift+Tab");
    assert.ok(await focused(slider));
  });

  test("the scrubber steps by a second, pages by chapter and plays from the space bar", async t => {
    const { page, at, slider } = await ridu(t, { reduced: true });
    for (const [key, seconds] of [["ArrowRight", 1], ["ArrowUp", 2], ["ArrowLeft", 1], ["PageUp", 5], ["PageUp", 10],
      ["PageDown", 5], ["End", 20], ["ArrowRight", 20], ["Home", 0], ["ArrowDown", 0]]) {
      await slider.press(key);
      await at(seconds);
      assert.equal(Number(await slider.inputValue()), seconds, key);
    }
    await page.keyboard.press("Space");
    await playing(page);
    await page.keyboard.press("Space");
    await paused(page);
  });

  test("a jump shows that it is loading until its frame arrives", async t => {
    let deliver;
    const held = new Promise(done => { deliver = done; });
    const { page, stage, at, chapters } = await ridu(t, { reduced: true, copies: route => held.then(() => route.fallback()) });
    await chapters.nth(2).click();
    await stage.locator("[aria-busy=true]").waitFor();
    await stage.getByText("Loading").waitFor();
    deliver();
    await at(10);
    await page.waitForFunction(() => !document.querySelector("#demo [aria-busy=true]"));
    assert.equal(await stage.getByText("Loading").count(), 0);
  });

  test("a failed jump keeps the chapters and focus, and Retry plays from the chosen chapter", async t => {
    let online = false;
    const { page, stage, chapters } = await ridu(t, { reduced: true, copies: route => online ? route.fallback() : route.abort() });
    const height = await stage.evaluate(el => el.offsetHeight);
    await chapters.nth(2).press("Enter");
    await stage.getByRole("alert").waitFor();
    assert.ok(await focused(chapters.nth(2)));
    assert.equal(await stage.evaluate(el => el.offsetHeight), height);
    online = true;
    await stage.getByRole("button", { name: "Retry", exact: true }).press("Enter");
    await page.waitForFunction(() => {
      const v = document.querySelector("#demo video");
      return !v.paused && v.currentTime > 10;
    });
    assert.equal(await stage.getByRole("alert").count(), 0);
    assert.equal(await chapters.nth(2).getAttribute("aria-current"), "step");
  });
});

describe("Wirt Dash preview", { concurrency: 2 }, () => {
  test("Play retries a failed preview once the network returns", async t => {
    const page = await open(t, "/work/wirt-dash/", { reduced: true });
    await page.route("**/previews/wirt-dash*.mp4", route => route.abort(), { times: 1 });
    const play = page.locator("#demo button");
    await play.click();
    await page.waitForFunction(() => !!document.querySelector("#demo video").error);
    await play.click();
    await playing(page);
  });

  test("the preview pauses from the keyboard and stays paused after scrolling away", async t => {
    const page = await open(t, "/work/wirt-dash/");
    await playing(page);
    const width = () => page.locator("#demo button").evaluate(el => el.offsetWidth);
    const wide = await width();
    await page.getByRole("button", { name: "Pause gameplay preview" }).press("Enter");
    await paused(page);
    assert.equal(await width(), wide);
    assert.ok(await focused(page.getByRole("button", { name: "Play gameplay preview" })));
    await page.evaluate(() => scrollTo({ top: document.body.scrollHeight, behavior: "instant" }));
    await page.waitForTimeout(200);
    await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
    await page.waitForTimeout(300);
    assert.ok(await page.locator("#demo video").evaluate(v => v.paused));
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.waitForTimeout(100);
    assert.ok(await page.locator("#demo video").evaluate(v => v.paused));
    await page.locator("#demo video").click();
    await playing(page);
  });

  test("reduced motion shows the poster until the visitor presses Play", async t => {
    const page = await open(t, "/work/wirt-dash/", { mobile: true, reduced: true });
    const films = [];
    page.on("request", request => { if (request.url().includes("/previews/wirt-dash")) films.push(request.url()); });
    await page.locator("#demo").scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    assert.deepEqual(films, []);
    await page.getByRole("button", { name: "Play gameplay preview" }).tap();
    await playing(page);
  });
});

for (const [slug, screens] of [["nightline-90", 3], ["cyberworlds", 5], ["fuhdev", 4]]) {
  test(`${slug} opens the game and source from a ${screens}-screen article`, async t => {
    const page = await open(t, `/work/${slug}/`);
    const article = page.locator("article");
    assert.equal(await article.locator(".plate img").count(), screens);
    for (const [name, href] of [
      [`Play ${copy[slug].title}`, `https://kaushrajesh.com/${slug}/`],
      ["Source", `https://github.com/Kaush10/${slug}`],
    ]) {
      const link = article.getByRole("link", { name });
      assert.ok(await link.isVisible());
      assert.equal(await link.getAttribute("href"), href);
    }
  });
}

describe("Project index", { concurrency: 2 }, () => {
  const trigger = page => page.getByRole("button", { name: /^Category: / });
  const box = locator => locator.evaluate(el => { const { x, y, width, height } = el.getBoundingClientRect(); return [x, y, width, height].map(n => Math.round(n) + 0); });
  const rowsShown = (page, count) => page.waitForFunction(count => document.querySelectorAll(".specimens li[aria-hidden=false]").length === count, count);
  const entered = page => page.evaluate(() => Promise.all(document.getAnimations().map(animation => animation.finished)));
  async function pick(page, name) {
    await trigger(page).click();
    await page.getByRole("menuitemradio", { name, exact: true }).click();
  }

  test("the category menu works from the keyboard and leaves browser shortcuts alone", async t => {
    const page = await open(t, "/work/");
    const item = name => page.getByRole("menuitemradio", { name, exact: true });
    await trigger(page).press("Control+ArrowDown");
    assert.equal(await trigger(page).getAttribute("aria-expanded"), "false");
    await trigger(page).press("ArrowDown");
    assert.equal(await trigger(page).getAttribute("aria-expanded"), "true");
    assert.ok(await focused(item("All")));
    await page.keyboard.press("ArrowDown");
    assert.ok(await focused(item("Products")));
    await page.keyboard.press("e");
    assert.ok(await focused(item("Experiments")));
    assert.equal(await item("Experiments").evaluate(el => el.dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowUp", altKey: true, bubbles: true, cancelable: true }))), true);
    assert.ok(await focused(item("Experiments")));

    await page.keyboard.press("Escape");
    assert.equal(await trigger(page).getAttribute("aria-expanded"), "false");
    assert.ok(await focused(trigger(page)));
    assert.equal(await trigger(page).innerText().then(text => text.includes("All")), true);

    await page.keyboard.press("Enter");
    await page.keyboard.press("p");
    await page.keyboard.press("Enter");
    await rowsShown(page, 2);
    assert.ok(await focused(page.getByRole("button", { name: "Category: Products" })));
    assert.match(await page.getByRole("status").innerText(), new RegExp(`02 / ${slugs.length}`));
    // The menu is one tab stop, between the rooms and the rows.
    await page.keyboard.press("Tab");
    assert.ok(await focused(page.locator(".specimens li[aria-hidden=false] .specimen-label").first()));
    await page.keyboard.press("Shift+Tab");
    assert.ok(await focused(trigger(page)));
  });

  test("Shift+Tab closes the list when focus goes back to the category trigger", async t => {
    const page = await open(t, "/work/");
    await trigger(page).press("ArrowDown");
    await page.keyboard.press("Shift+Tab");
    assert.ok(await focused(trigger(page)));
    assert.equal(await trigger(page).getAttribute("aria-expanded"), "false");
  });

  test("Tab skips outgoing rows during a category change", async t => {
    const page = await open(t, "/work/");
    await trigger(page).press("ArrowDown");
    await page.keyboard.press("e");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Tab");
    assert.equal(await page.evaluate(() => document.activeElement.closest("li")?.dataset.category), "Experiments");
    await page.waitForFunction(() => !document.querySelector('.specimens li[aria-hidden=false]:not([data-category=Experiments])'));
    assert.ok(await page.evaluate(() => document.activeElement.closest("li")?.dataset.active === "true"));
  });

  test("a press outside closes the menu, and the category stays", async t => {
    const page = await open(t, "/work/");
    await trigger(page).click();
    await page.getByRole("menuitemradio", { name: "All", exact: true }).waitFor();
    await page.mouse.click(615, 890);
    await page.getByRole("menu").waitFor({ state: "hidden" });
    await rowsShown(page, slugs.length);
  });

  test("on a wide screen the page stays put while the list scrolls inside it, fading only where there is more", async t => {
    const page = await open(t, "/work/");
    const list = page.locator(".specimens");
    const preview = page.locator('li[data-active="true"] .specimen-preview');
    const fades = (above, below) => page.waitForFunction(want =>
      want === ["::before", "::after"].map(end => getComputedStyle(document.querySelector(".projects"), end).opacity).join(), `${above},${below}`);

    await entered(page);
    await fades(0, 1);
    // The stage is the whole right side, to the top, right and bottom edges.
    const stage = [634, 0, 806, 900];
    assert.deepEqual(await box(preview), stage);

    await page.locator(".specimen-label").nth(2).hover();
    await page.mouse.wheel(0, 160);
    await page.waitForFunction(() => document.querySelector(".specimens").scrollTop > 100);
    await fades(1, 1);
    assert.deepEqual(await box(preview), stage);

    await page.mouse.wheel(0, 2000);
    await fades(1, 0);
    assert.deepEqual(await box(preview), stage);
    const last = await page.locator(".specimen-label").last().evaluate(el => Math.round(el.getBoundingClientRect().bottom));
    assert.ok(last <= 900, `the last row ends at ${last}`);
    // Turned on past the end, the wheel doesn't start on the page.
    await page.mouse.wheel(0, 400);
    await page.waitForTimeout(300);
    assert.deepEqual(await page.evaluate(() => [scrollY, document.documentElement.scrollHeight - innerHeight]), [0, 0]);

    await list.evaluate(el => { el.scrollTop = 0; });
    await fades(0, 1);
  });

  test("the rooms are written on the stage's top right corner, in an ink that suits every project", async t => {
    const page = await open(t, "/work/", { reduced: true });
    const covered = () => page.locator(".site-header nav a").evaluateAll(links => links.filter(link => {
      const { x, y, width, height } = link.getBoundingClientRect();
      return document.elementFromPoint(x + width / 2, y + height / 2) !== link;
    }).map(link => link.textContent));
    for (const slug of slugs) {
      await page.locator(`.specimen-label[href="/work/${slug}/"]`).hover();
      await page.waitForFunction(slug => document.querySelector('li[data-active="true"] a').getAttribute("href") === `/work/${slug}/`, slug);
      assert.deepEqual(await covered(), [], slug);
      const dark = await page.locator('li[data-active="true"]').getAttribute("data-stage-tone") === "dark";
      assert.deepEqual(await page.locator(".site-header nav a").evaluateAll(links => [...new Set(links.map(link => getComputedStyle(link).color))]),
        [dark ? "rgb(244, 243, 239)" : "rgb(20, 20, 19)"], slug);
    }
    for (const [width, height] of [[900, 640], [1280, 520], [1920, 1080]]) {
      await page.setViewportSize({ width, height });
      const stage = await box(page.locator('li[data-active="true"] .specimen-preview'));
      assert.deepEqual([stage[1], stage[0] + stage[2], stage[3]], [0, width, height]);
      const words = await page.locator(".site-header nav a").evaluateAll(links => links.map(link => {
        const range = document.createRange();
        range.selectNodeContents(link);
        const { left, top, right, bottom } = range.getBoundingClientRect();
        return [left, top, right, bottom];
      }));
      assert.ok(words.every(([left, top, right, bottom]) => left > stage[0] && right < width - 16 && top > 4 && bottom < stage[3]), `${width}×${height}: ${words}`);
    }
  });

  for (const reduced of [false, true]) test(`the next picture is ${reduced ? "simply there with reduced motion" : "drawn up over the last one"}`, async t => {
    const page = await open(t, "/work/", { reduced });
    await entered(page);
    await page.evaluate(() => {
      const cover = document.querySelector('[href="/work/thorddd/"] .project-cover');
      window.clips = [];
      const tick = () => {
        const clip = getComputedStyle(cover).clipPath;
        if (clip !== window.clips.at(-1)) window.clips.push(clip);
        requestAnimationFrame(tick);
      };
      tick();
    });
    await page.locator('.specimen-label[href="/work/thorddd/"]').hover();
    await page.waitForFunction(() => window.clips.at(-1) === "inset(0px)");
    const clips = await page.evaluate(() => window.clips);
    assert.equal(clips[0], "inset(100% 0px 0px)");
    if (reduced) return assert.equal(clips.length, 2, clips.join());
    const tops = clips.slice(0, -1).map(clip => parseFloat(clip.slice(6)));
    assert.ok(tops.length > 5 && tops.every((top, i) => !i || top < tops[i - 1]), clips.join());
  });

  test("a phone gets the page's own scroll, with every picture in the list", async t => {
    const page = await open(t, "/work/", { mobile: true });
    await entered(page);
    assert.ok(await page.evaluate(() => document.documentElement.scrollHeight > 2 * innerHeight));
    assert.equal(await page.locator(".specimens").evaluate(el => getComputedStyle(el).overflowY), "visible");
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
    assert.equal(await page.locator(".specimen-preview").evaluateAll(all => all.filter(el => el.checkVisibility({ opacityProperty: true })).length), slugs.length);
    await pick(page, "Experiments");
    await rowsShown(page, 4);
    assert.equal(await page.locator(".specimen-preview").evaluateAll(all => all.filter(el => el.checkVisibility()).length), 4);
  });

  test("changing category moves neither the heading nor the picture, on any frame", async t => {
    const page = await open(t, "/work/");
    await entered(page);
    await page.evaluate(() => {
      const places = new Set();
      window.places = places;
      const tick = () => {
        places.add([".projects-head h1", ".category-trigger", ".specimens", 'li[data-active="true"] .project-cover'].map(selector => {
          const { x, y, height } = document.querySelector(selector).getBoundingClientRect();
          return [x, y, height].map(Math.round);
        }).join(" "));
        requestAnimationFrame(tick);
      };
      tick();
    });
    for (const [name, count] of [["Products", 2], ["Experiments", 4], ["All", slugs.length]]) {
      await pick(page, name);
      await rowsShown(page, count);
      await page.waitForTimeout(500);
    }
    assert.equal(await page.evaluate(() => window.places.size), 1, await page.evaluate(() => [...window.places].join("\n")));
  });

  test("sweeping down the list never shows paper through the picture, and ends on the last row pointed at", async t => {
    const page = await open(t, "/work/");
    await page.evaluate(() => {
      window.bare = 0;
      const tick = () => {
        const covers = [...document.querySelectorAll(".specimens .project-cover")];
        if (!covers.some(el => el.checkVisibility({ visibilityProperty: true }) && getComputedStyle(el).clipPath === "inset(0px)")) window.bare++;
        requestAnimationFrame(tick);
      };
      tick();
    });
    const rows = page.locator(".specimen-label");
    for (const i of [0, 1, 2, 3, 4, 3, 1, 4, 2]) {
      const [x, y, , height] = await box(rows.nth(i));
      await page.mouse.move(x + 60, y + height / 2);
      await page.waitForTimeout(i % 2 ? 20 : 90);
    }
    await page.waitForFunction(() => document.querySelector('li[data-active="true"] a').getAttribute("href") === "/work/ridu-station/");
    await page.waitForFunction(() => document.querySelectorAll('.specimen-preview[data-up="true"]').length === 1);
    assert.equal(await page.evaluate(() => window.bare), 0);
  });

  test("arrow keys walk the rows and the cover follows focus after the pointer leaves", async t => {
    const page = await open(t, "/work/");
    const rows = page.locator(".specimen-label");
    const shown = page.locator('.specimens li[data-active="true"] .specimen-label');
    await rows.first().press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    assert.ok(await focused(rows.nth(2)));
    assert.equal(await shown.getAttribute("href"), "/work/ridu-station/");
    await rows.nth(4).hover();
    await page.waitForFunction(() => document.querySelector('.specimens li[data-active="true"] a').getAttribute("href") === "/work/rr-custom-homes/");
    await page.mouse.move(2, 2);
    await page.waitForFunction(() => document.querySelector('.specimens li[data-active="true"] a').getAttribute("href") === "/work/ridu-station/");
    await page.waitForFunction(() => document.querySelectorAll('.specimens video[data-playing="true"]').length === 1);
    await page.keyboard.press("End");
    await page.keyboard.press("ArrowDown");
    assert.ok(await focused(rows.first()));
  });

  test("Home and End keep the stage on the focused row as the list moves under the mouse", async t => {
    const page = await open(t, "/work/", { reduced: true });
    const rows = page.locator(".specimen-label");
    await rows.nth(2).hover();
    await rows.first().focus();
    for (const [key, row] of [["End", rows.last()], ["Home", rows.first()]]) {
      await page.keyboard.press(key);
      await page.waitForTimeout(180);
      assert.ok(await focused(row));
      assert.ok(await row.evaluate(el => el.closest("li").dataset.active === "true"));
      if (key === "End") {
        await page.setViewportSize({ width: 720, height: 900 });
        await page.waitForFunction(() => document.activeElement.getBoundingClientRect().bottom <= innerHeight + 1);
        await page.setViewportSize({ width: 1440, height: 900 });
      }
    }
  });

  test("every category shows Kaush's titles and summaries unchanged", async t => {
    const page = await open(t, "/work/", { reduced: true });
    const seen = [];
    for (const name of ["Products", "Apps & Tools", "Web & Client", "Experiments"]) {
      await pick(page, name);
      await page.waitForFunction(name => [...document.querySelectorAll(".specimens li")].every(li => (li.ariaHidden === "false") === (li.dataset.category === name)), name);
      for (const row of await page.locator(".specimens li[aria-hidden=false]").all()) {
        const slug = (await row.locator(".specimen-label").getAttribute("href")).split("/")[2];
        const text = await row.textContent();
        assert.ok(text.includes(copy[slug].title) && text.includes(copy[slug].summary), slug);
        seen.push(slug);
      }
    }
    assert.deepEqual([...seen].sort(), [...slugs].sort());
  });
});

describe("Inspector", { concurrency: 2 }, () => {
  async function inspect(t, options, slug = "vinskal") {
    const page = await open(t, `/work/${slug}/`, options);
    const requests = [];
    page.on("request", request => requests.push(request.url()));
    await page.locator(".plate").first().click();
    const dialog = page.getByRole("dialog");
    await dialog.locator(".inspector-view img").waitFor();
    return { page, dialog, requests, count: dialog.locator("[aria-live]").first() };
  }

  test("an arrow during dismissal cannot leave an invisible modal over the article", async t => {
    const { page, dialog } = await inspect(t, {});
    await page.keyboard.press("Escape");
    await page.keyboard.press("ArrowRight");
    await dialog.waitFor({ state: "detached" });
    assert.ok(await focused(page.locator(".plate").first()));
  });

  test("a swipe changes the screen, a pinch or a zoomed drag does not", async t => {
    const { page, dialog, count } = await inspect(t, { mobile: true });
    await dialog.evaluate(el => Promise.all(el.getAnimations({ subtree: true }).map(animation => animation.finished)));
    const cdp = await page.context().newCDPSession(page);
    const touch = (type, ...points) => cdp.send("Input.dispatchTouchEvent",
      { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
    async function swipe(from, to) {
      await touch("touchStart", [from, 420]);
      for (let i = 1; i <= 5; i++) await touch("touchMove", [from + (to - from) * i / 5, 424]);
      await touch("touchEnd");
    }
    await swipe(300, 120);
    await page.waitForFunction(el => el.textContent === "02 / 04", await count.elementHandle());
    // Chrome must not read this one as its own back gesture, nor lose the tap that follows.
    await swipe(100, 280);
    await page.waitForFunction(el => el.textContent === "01 / 04", await count.elementHandle());
    await dialog.getByRole("button", { name: "1:1" }).tap();
    const fit = dialog.getByRole("button", { name: "Fit" });
    await fit.waitFor();
    await swipe(300, 120);
    // A tap would only stop the scroll's momentum.
    await fit.press("Enter");
    // Two fingers apart zoom the page. After that one finger pans it.
    await touch("touchStart", [150, 420]);
    await touch("touchStart", [150, 420], [240, 420]);
    await touch("touchMove", [60, 420], [330, 420]);
    await touch("touchEnd");
    await page.waitForFunction(() => visualViewport.scale > 1.5);
    await swipe(300, 120);
    await page.waitForTimeout(200);
    assert.equal(await count.innerText(), "01 / 04");
    assert.ok(await dialog.evaluate(el => el.open));
  });

  test("the next screen loads before it is asked for and slides from its own side", async t => {
    const { page, dialog } = await inspect(t, {}, "cyberworlds");
    const next = await page.locator(".plate img").nth(1).evaluate(img => new URL(img.getAttribute("src"), location.href).href);
    const last = await page.locator(".plate img").last().evaluate(img => new URL(img.getAttribute("src"), location.href).href);
    await page.waitForFunction(urls => urls.every(url => performance.getEntriesByName(url).length), [next, last]);
    const entry = () => dialog.locator(".inspector-view").evaluate(el => {
      const [slide] = el.getAnimations();
      slide.pause();
      slide.currentTime = 0;
      const { x } = el.getBoundingClientRect();
      slide.finish();
      return Math.sign(x - el.getBoundingClientRect().x);
    });
    await page.keyboard.press("ArrowRight");
    assert.equal(await entry(), 1);
    await page.keyboard.press("ArrowLeft");
    assert.equal(await entry(), -1);
    assert.ok(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth));
  });

  test("reduced motion changes screens without an animation", async t => {
    const { page, count } = await inspect(t, { reduced: true });
    await page.keyboard.press("ArrowRight");
    assert.equal(await count.innerText(), "02 / 04");
    assert.equal(await page.evaluate(() => document.getAnimations().length), 0);
  });
});

describe("Touch targets", { concurrency: 2 }, () => {
  for (const mobile of [false, true]) test(`index, stage and header controls take a 44px touch at ${mobile ? 390 : 1440}`, async t => {
    for (const path of ["/work/", ...articles.map(slug => `/work/${slug}/`)]) {
      const page = await open(t, path, { mobile, reduced: true });
      const small = await page.locator(".category-trigger, header a[aria-label='Home'], .film-stage :is(a, button), .ridu-player :is(button, input), .article-header a")
        .evaluateAll(controls => controls.filter(el => el.checkVisibility()).flatMap(el => {
          el.scrollIntoView({ block: "center", behavior: "instant" });
          const { left, top, width, height } = el.getBoundingClientRect();
          const [x, y] = [left + width / 2, top + height / 2];
          const hits = (dx, dy) => { const hit = document.elementFromPoint(x + dx, y + dy); return el === hit || el.contains(hit); };
          return hits(0, 21) && hits(0, -21) && hits(Math.min(21, width / 2 - 1), 0) && width >= 43 ? [] : [el.textContent || el.ariaLabel];
        }));
      assert.deepEqual(small, [], path);
    }
  });
});

test("using a stage and the inspector leaves the article's words alone", async t => {
  for (const slug of ["ridu-station", "wirt-dash", "vinskal", "nightline-90", "cyberworlds", "kslop", "fuhdev"]) {
    const page = await open(t, `/work/${slug}/`);
    const prose = () => page.locator(".article-header, .article-lead, .chapter-copy, figcaption").allTextContents();
    const words = await prose();
    const { title, summary, lead, frames, closing } = copy[slug];
    const written = !routeDefaults("project:" + slug).unwritten;
    assert.equal(await page.locator('meta[name="description"]').getAttribute("content"), summary);
    if (!written || closing?.heading !== "") assert.ok(words.join("\n").includes(summary), summary);
    for (const text of [title, ...frames.map(f => f.caption)]) assert.ok(words.join("\n").includes(text), text);
    const sections = closing ? [...frames, closing] : frames;
    for (const text of [...lead.split("\n\n"), ...sections.flatMap(f => [f.heading, ...f.paragraphs])].filter(Boolean)) {
      assert.equal(words.join("\n").includes(text), written, text);
    }
    for (const button of await page.locator("#demo button").all()) await button.click();
    await page.keyboard.press("Escape");
    // The article stays inert until the stage has left fullscreen.
    await page.waitForFunction(() => !document.querySelector(".plate:is([inert], [inert] *)"));
    if (await page.locator(".plate").count()) {
      const plate = page.locator(".plate").first();
      await plate.click({ trial: true });
      await plate.press("Enter");
      await page.getByRole("dialog").waitFor();
      await page.keyboard.press("ArrowRight");
      await page.keyboard.press("Escape");
    }
    assert.deepEqual(await prose(), words, slug);
  }
});

test("the walkthrough's styles and films stay on the project pages", () => {
  for (const route of ["", "about/", "links/", "world/", "work/corp/demo/"]) {
    const html = readFileSync(resolve(out, route, "index.html"), "utf8");
    assert.ok(!html.includes("ridu-iphone-walkthrough") && !html.includes("ridu-player"), route);
    if (route.startsWith("work")) continue;
    for (const [, href] of html.matchAll(/href="(\/_next\/[^"]+\.css)[^"]*"/g))
      assert.ok(!readFileSync(resolve(out, "." + href), "utf8").includes("ridu-"), `${route} ${href}`);
  }
});
