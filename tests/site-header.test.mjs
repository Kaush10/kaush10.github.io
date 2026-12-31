import assert from "node:assert/strict";
import { resolve } from "node:path";
import { after, before, describe, test } from "node:test";
import { launchChrome, launchWebKit } from "../scripts/launch-chrome.mjs";
import { serve } from "../scripts/serve-export.mjs";

const DESKTOP = { viewport: { width: 1317, height: 897 }, deviceScaleFactor: 2 };
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const PAGES = ["/", "/work/", "/work/vinskal/", "/work/wirt-dash/", "/about/", "/world/", "/links/"];
const PATIENCE = 20000;

let browser, webkit, server, origin;
before(async () => {
  [browser, webkit, server] = await Promise.all([launchChrome(), launchWebKit(), serve(resolve(import.meta.dirname, "../out"))]);
  origin = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  await Promise.all([browser?.close(), webkit?.close()]);
  server?.close();
});

async function open(t, path, options = DESKTOP, from = browser) {
  const page = await from.newPage(options);
  page.setDefaultTimeout(PATIENCE);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  t.after(async () => {
    await page.close();
    assert.deepEqual(errors, []);
  });
  await page.addInitScript(() => {
    window.readBar = () => {
      const nav = document.querySelector(".site-header nav");
      if (!nav) return null;
      const text = document.createRange();
      const links = [...nav.querySelectorAll("a")].map(link => {
        text.selectNodeContents(link);
        const { left, right, top, bottom } = text.getBoundingClientRect();
        return [left, right, top, bottom].map(n => Math.round(n * 100) / 100);
      });
      const others = getComputedStyle(nav.querySelector("span"));
      return { path: location.pathname, links, others: others.visibility === "hidden" ? 0 : Number(others.opacity) };
    };
    window.film = [];
    const shoot = () => {
      if (document.body) window.film.push(window.readBar());
      requestAnimationFrame(shoot);
    };
    requestAnimationFrame(shoot);
    window.addEventListener("pagehide", () => sessionStorage.setItem("left", JSON.stringify(window.film)));
  });
  await page.goto(origin + path, { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  if (path === "/") await page.locator(".acts[data-own-touch]").waitFor({ state: "attached" });
  return page;
}

const whole = bar => bar.others === 1;
const roll = page => page.evaluate(() => { window.film.length = 0; });
const until = (page, others) => page.waitForFunction(others => window.film.length > 6 && window.film.slice(-6).every((bar, _, all) => bar?.others === others && bar.links[0][0] === all[0].links[0][0]), others, { polling: "raf" });
async function toActTwo(page) {
  await page.keyboard.press("PageDown");
  await until(page, 0);
  await page.locator('[data-act="2"] a').first().waitFor();
}

function comesHome(film, home) {
  assert.ok(film.length && film.every(Boolean), "the bar was gone");
  const x = film.map(({ links }) => links[0][0]);
  x.forEach((at, n) => assert.ok(!n || at <= x[n - 1] + .05, `work turned back: ${x}`));
  film.forEach(({ others }, n) => assert.ok(!n || others >= film[n - 1].others, `the list faded again: ${film.map(({ others }) => others)}`));
  const last = film.at(-1);
  assert.ok(whole(last), `it left with the list at ${last.others}`);
  assert.deepEqual(last.links, home);
}

describe("The bar", { concurrency: 2 }, () => {
  for (const [size, options] of [["1317x897", DESKTOP], ["390x844", PHONE], ["320x568", { ...PHONE, viewport: { width: 320, height: 568 } }], ["844x390", { ...PHONE, viewport: { width: 844, height: 390 } }]])
    test(`has the same place, letters and dots on every page at ${size}`, async t => {
      const seen = await Promise.all(PAGES.map(async path => {
        const page = await open(t, path, options);
        if (path === "/") await page.locator("[data-home-mark]").waitFor({ state: "attached" });
        return page.evaluate(() => {
          const px = n => Math.round(n * 100) / 100;
          const face = document.querySelector("[data-home-mark] img").getBoundingClientRect();
          return {
            face: [face.left, face.top, face.width].map(px),
            links: window.readBar().links,
            letters: [...document.querySelectorAll(".site-header nav a")].map(link => {
              const { fontFamily, fontSize, fontWeight, letterSpacing, lineHeight } = getComputedStyle(link);
              const dot = getComputedStyle(link, "::before");
              return [link.textContent, fontFamily, fontSize, fontWeight, letterSpacing, lineHeight, dot.content, dot.left, dot.opacity].join();
            }),
            bars: document.querySelectorAll('nav[aria-label="Rooms"]').length,
            overflow: document.documentElement.scrollWidth - innerWidth,
          };
        });
      }));
      seen.forEach((bar, n) => assert.deepEqual(bar, seen[0], PAGES[n]));
      assert.deepEqual([seen[0].bars, seen[0].overflow], [1, 0]);
    });

  test("marks the room it is in, and the section above an article", async t => {
    const marks = await Promise.all(["/", "/work/", "/work/vinskal/", "/about/", "/world/", "/links/"].map(async path => {
      const page = await open(t, path);
      return page.locator(".site-header nav [aria-current]").evaluateAll(links => links.map(link => [link.textContent, link.getAttribute("aria-current")].join()).join());
    }));
    assert.deepEqual(marks, ["", "work,page", "work,true", "about,page", "world,page", "links,page"]);
  });

  test("is written in an ink that shows on /work/'s stage before any script has run", async t => {
    const page = await browser.newPage({ ...DESKTOP, javaScriptEnabled: false });
    t.after(() => page.close());
    await page.goto(origin + "/work/");
    const dark = await page.locator("li[data-active=true]").getAttribute("data-stage-tone") === "dark";
    assert.equal(await page.locator(".site-header nav a").first().evaluate(link => getComputedStyle(link).color), dark ? "rgb(244, 243, 239)" : "rgb(20, 20, 19)");
    assert.equal(await page.locator("li[data-active=true] .specimen-preview").evaluate(stage => getComputedStyle(stage).opacity), "1");
  });

  for (const [size, options] of [["1317x897", DESKTOP], ["390x844", PHONE], ["844x390", { ...PHONE, viewport: { width: 844, height: 390 } }]])
    test(`is clear of the lamp on /about/, and both can be reached, at ${size}`, async t => {
      const page = await open(t, "/about/", options);
      const met = await page.evaluate(() => {
        const lamp = [...document.querySelectorAll(".theme-lamp-cord, .theme-lamp-bulb")].map(el => el.getBoundingClientRect());
        return window.readBar().links.filter(([left, right, top, bottom]) => lamp.some(box => box.left < right + 4 && left < box.right + 4 && box.top < bottom && top < box.bottom));
      });
      assert.deepEqual(met, []);
      assert.ok(await page.locator(".theme-lamp").evaluate(lamp => { const { left, top, width, height } = lamp.getBoundingClientRect(); return width >= 44 && height >= 44 && document.elementFromPoint(left + width / 2, top + height / 2).closest(".theme-lamp") === lamp; }));
      await page.locator(".theme-lamp").click();
      assert.equal(await page.locator("html").getAttribute("data-theme"), "light");
      await page.getByRole("navigation", { name: "Rooms" }).getByRole("link", { name: "links" }).click();
      await page.waitForURL(origin + "/links/");
    });

  for (const [path, control] of [["/about/", ".theme-lamp"], ["/world/", ".mood button"]]) for (const [width, height] of [[320, 568], [390, 844], [500, 320], [568, 320], [667, 375], [844, 390], [1317, 897]])
    test(`leaves the whole of ${control} on ${path} to be pressed at ${width}x${height}`, async t => {
      const page = await open(t, path, { ...PHONE, viewport: { width, height } });
      await page.locator(control).last().waitFor();
      const taken = await page.locator(control).evaluateAll(all => all.flatMap(el => {
        const { left, top, width, height } = el.getBoundingClientRect();
        return Array.from({ length: 81 }, (_, n) => [left + 1 + (width - 2) * (n % 9) / 8, top + 1 + (height - 2) * Math.floor(n / 9) / 8])
          .map(([x, y]) => document.elementFromPoint(x, y)).filter(hit => hit?.closest(".site-header")).map(hit => hit.textContent);
      }));
      assert.deepEqual(taken, []);
    });
});

describe("From the centre of the landing", { concurrency: 2 }, () => {
  const left = page => page.evaluate(() => JSON.parse(sessionStorage.getItem("left")));
  for (const [name, options, from] of [["Chromium", DESKTOP], ["WebKit", DESKTOP, () => webkit], ["Chromium", PHONE]]) for (const room of ["work", "world", "links"])
    test(`the list comes home before ${room} opens, at ${options.viewport.width} in ${name}`, async t => {
      const page = await open(t, "/", options, from?.());
      const home = (await page.evaluate(() => window.readBar())).links;
      await toActTwo(page);
      const link = room === "work" ? page.locator('.site-header a[href="/work/"]') : page.locator(`[data-act="2"] a[href="/${room}/"]`);
      await roll(page);
      if (options.hasTouch) await link.tap();
      else await link.click();
      await page.waitForURL(`${origin}/${room}/`);
      const film = await left(page);
      const x = film.map(bar => bar?.links[0][0]);
      assert.ok(x.some(at => at < x[0] - 1 && at > home[0][0] + 1), `it jumped home: ${x}`);
      comesHome(film, home);
      assert.deepEqual((await page.evaluate(() => window.readBar())).links, home);
    });

  test("it comes home as About's eclipse closes, stays there through the dark, and folds again on the way back", async t => {
    const page = await open(t, "/");
    const home = (await page.evaluate(() => window.readBar())).links;
    await toActTwo(page);
    const corner = (await page.evaluate(() => window.readBar())).links[0];
    await roll(page);
    await page.locator('[data-act="2"] a[href="/about/"]').click();
    await page.locator(".room").waitFor();
    await page.locator('.veil[data-phase="open"]').waitFor({ state: "attached" });
    comesHome(await page.evaluate(() => window.film), home);
    await page.goBack();
    await page.locator(".acts").waitFor();
    await until(page, 0);
    assert.deepEqual((await page.evaluate(() => window.readBar())).links[0], corner);
  });

  test("the keyboard, a second press and a change of mind all leave with the whole list", async t => {
    for (const [first, then, end] of [["links", null, "links"], ["links", "links", "links"], ["links", "world", "world"]]) {
      const page = await open(t, "/");
      const home = (await page.evaluate(() => window.readBar())).links;
      await toActTwo(page);
      await page.locator(`[data-act="2"] a[href="/${first}/"]`).focus();
      await roll(page);
      await page.keyboard.press("Enter");
      if (then) await page.evaluate(href => document.querySelector(`[data-act="2"] a[href="${href}"]`).click(), `/${then}/`);
      await page.waitForURL(`${origin}/${end}/`);
      comesHome(await left(page), home);
    }
  });

  for (const [name, away] of [["a key", page => page.keyboard.press("PageUp")], ["the wheel", page => page.evaluate(() => { for (let n = 0; n < 6; n++) setTimeout(() => document.querySelector(".acts").dispatchEvent(new WheelEvent("wheel", { deltaY: -240, bubbles: true, cancelable: true })), n * 16); })]])
    test(`scrolling away with ${name} right after a choice doesn't undo it`, async t => {
      const page = await open(t, "/");
      const home = (await page.evaluate(() => window.readBar())).links;
      await toActTwo(page);
      await roll(page);
      await page.locator('[data-act="2"] a[href="/world/"]').click();
      await away(page);
      await page.waitForURL(origin + "/world/");
      comesHome(await left(page), home);
    });

  test("only the last choice is marked, and About's own mark is alone", async t => {
    const page = await open(t, "/");
    await toActTwo(page);
    await page.locator('.site-header a[href="/work/"]').click();
    await page.evaluate(() => document.querySelector('.site-header a[href="/about/"]').click());
    await page.locator(".room").waitFor();
    await until(page, 1);
    assert.deepEqual(await page.locator(".site-header nav :is([data-going], [aria-current])").allTextContents(), ["about"]);
  });

  test("a page kept by the browser has only work in the corner again, unmarked, and it still leads on", async t => {
    const page = await open(t, "/");
    await toActTwo(page);
    const work = page.locator('.site-header a[href="/work/"]');
    await work.click();
    await page.waitForURL(origin + "/work/");
    await page.goBack();
    await page.waitForURL(origin + "/");
    await until(page, 0);
    assert.equal(await page.locator("[data-going]").count(), 0);
    await work.click();
    await page.waitForURL(origin + "/work/");
  });

  test("reduced motion has the whole list in one step", async t => {
    const page = await open(t, "/", { ...DESKTOP, reducedMotion: "reduce" });
    const home = (await page.evaluate(() => window.readBar())).links;
    await toActTwo(page);
    await roll(page);
    await page.locator('[data-act="2"] a[href="/about/"]').click();
    await page.locator(".room").waitFor();
    await until(page, 1);
    const film = await page.evaluate(() => window.film);
    assert.ok(film.every(bar => bar && [0, 1].includes(bar.others)));
    comesHome(film, home);
  });
});

for (const [act, key] of [[1], [3, "End"]]) test(`the list never folds between act ${act} and About, there or back`, async t => {
  const page = await open(t, "/");
  if (key) {
    await page.keyboard.press(key);
    await page.waitForFunction(() => getComputedStyle(document.querySelector('[data-act="3"]')).opacity === "1");
    await until(page, 1);
  }
  const home = (await page.evaluate(() => window.readBar())).links;
  await roll(page);
  await page.getByRole("navigation", { name: "Rooms" }).getByRole("link", { name: "about" }).click();
  await page.locator(".room").waitFor();
  await page.goBack();
  await page.locator(".acts").waitFor();
  await page.waitForTimeout(1800);
  const film = await page.evaluate(() => window.film);
  assert.ok(new Set(film.map(bar => bar?.path)).size === 2);
  for (const bar of film) assert.deepEqual([bar?.others, bar?.links], [1, home]);
});
