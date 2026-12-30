import assert from "node:assert/strict";
import { resolve } from "node:path";
import { after, before, describe, test } from "node:test";
import { launchChrome, launchWebKit } from "../scripts/launch-chrome.mjs";
import { serve } from "../scripts/serve-export.mjs";

const DESKTOP = { viewport: { width: 1000, height: 700 } };
const PATIENCE = 20000;

let browser, webkit, server, origin;
before(async () => {
  [browser, webkit, server] = await Promise.all([
    launchChrome([], { ignoreDefaultArgs: ["--disable-back-forward-cache"] }),
    launchWebKit(),
    serve(resolve(import.meta.dirname, "../out")),
  ]);
  origin = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  await Promise.all([browser?.close(), webkit?.close()]);
  server?.close();
});

async function open(t, options = DESKTOP, from = browser) {
  const page = await from.newPage(options);
  page.setDefaultTimeout(PATIENCE);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  t.after(async () => {
    await page.close();
    assert.deepEqual(errors, []);
  });
  await page.addInitScript(() => {
    window.readName = () => {
      const name = document.querySelector(".horizon-name");
      if (!name) return null;
      const range = document.createRange();
      range.selectNode(name.firstChild);
      const box = el => { const { left, right, top, bottom } = el.getBoundingClientRect(); return { left, right, top, bottom }; };
      const [open, al, close, last] = [...name.children].map(el => ({ ...box(el), shown: Number(getComputedStyle(el).opacity) }));
      const mark = document.querySelector("[data-home-mark]");
      const nav = document.querySelector(".horizon-header nav");
      const rests = getComputedStyle(name.lastChild).transform === "none";
      const shape = [open, al, close].map(({ shown }) => shown > .995 ? 1 : shown).join();
      return {
        at: performance.now(),
        place: (parseFloat(document.querySelector(".rail-pill").style.transform.match(/[-\d.]+(?=%)/)) || 0) / 100,
        visible: getComputedStyle(mark.parentElement).visibility === "visible" && getComputedStyle(mark.closest("header")).opacity > 0,
        shape: { "0,0,0": rests ? "kaush rajesh" : "between", "0,1,0": "kaushal rajesh", "1,1,1": "kaush(al) rajesh" }[shape] ?? "between",
        kaush: box(range), open, al, close, last,
        still: [box(mark), nav.offsetLeft, nav.offsetWidth, document.documentElement.scrollWidth - innerWidth],
      };
    };
  });
  await page.goto(origin, { waitUntil: "networkidle" });
  await page.locator(".acts[data-own-touch]").waitFor({ state: "attached" });
  return page;
}

const read = page => page.evaluate(() => window.readName());
const roll = page => page.evaluate(() => {
  window.film = [];
  const shoot = () => {
    const frame = window.readName();
    if (frame) window.film.push(frame);
    window.filming = requestAnimationFrame(shoot);
  };
  shoot();
});
const cut = page => page.evaluate(() => {
  cancelAnimationFrame(window.filming);
  return [...window.film, window.readName()];
});
const until = (page, place, shape) => page.waitForFunction(([place, shape]) => {
  const frame = window.readName();
  return frame?.place === place && frame.shape === shape;
}, [place, shape], { polling: "raf" });
const during = (page, shape) => page.waitForFunction(shape => window.readName()?.shape === shape, shape, { polling: "raf" });
async function filmed(page, act, place, shape = "kaush rajesh") {
  await roll(page);
  await act();
  await page.waitForFunction(() => window.film.some(({ place }) => place > .439 && place < .57), null, { polling: "raf" });
  await page.waitForFunction(() => window.film.some(({ shape }) => shape === "kaush(al) rajesh"), null, { polling: "raf" });
  await until(page, place, shape);
  return cut(page);
}
const shapes = film => film.filter(({ visible, shape }) => visible && shape !== "between").map(({ shape }) => shape).filter((shape, n, all) => shape !== all[n - 1]);
const press = (page, key) => () => page.keyboard.press(key);

function glides(whole) {
  const film = whole.filter(({ visible }) => visible);
  const [first] = film;
  for (const { kaush, open, al, close, last, still } of film) {
    assert.deepEqual([kaush, still], [first.kaush, first.still]);
    for (const { top, bottom } of [open, al, close, last]) assert.deepEqual([top, bottom], [first.last.top, first.last.bottom]);
    const edges = [kaush.right, open.left, open.right, al.left, al.right, close.left, close.right, last.left];
    edges.forEach((edge, n) => assert.ok(!n || edge >= edges[n - 1] - .05, `the letters overlap: ${edges}`));
  }
  const xs = film.map(({ last }) => last.left);
  const furthest = xs.indexOf(Math.max(...xs));
  xs.forEach((x, n) => assert.ok(!n || (n <= furthest ? x >= xs[n - 1] - .01 : x <= xs[n - 1] + .01), `rajesh turned back: ${xs}`));
}

function took(film) {
  const start = film.findIndex(({ place, visible }) => visible && place >= .439 && place <= .57);
  const marked = film.findLastIndex(({ shape }) => shape === "kaush(al) rajesh");
  return film.find(({ shape }, n) => n > marked && shape === "kaush rajesh").at - film[start].at;
}

const FROM_ACT_1 = ["kaushal rajesh", "kaush(al) rajesh", "kaush rajesh"];
const FROM_ACT_3 = ["kaush rajesh", ...FROM_ACT_1];

describe("The name in the header", { concurrency: 2 }, () => {
  for (const name of ["WebKit", "Chromium"]) test(`shortens on the way into act 2 from either side, every time, in ${name}`, async t => {
    const page = await open(t, DESKTOP, name === "WebKit" ? webkit : browser);
    const poised = await read(page);
    assert.deepEqual([poised.visible, poised.shape], [false, "kaushal rajesh"]);
    const letters = page.locator(".horizon-name > span");
    assert.deepEqual(await letters.evaluateAll(all => all.map(el => getComputedStyle(el).visibility)), Array(4).fill("hidden"));
    const times = { down: [], up: [] };
    for (let round = 0; round < 2; round++) {
      const down = await filmed(page, press(page, "PageDown"), .5);
      glides(down);
      assert.deepEqual(shapes(down), FROM_ACT_1);
      assert.equal(await page.locator(".horizon-name").innerText(), "kaush rajesh");
      times.down.push(took(down));

      await page.keyboard.press("PageDown");
      await until(page, 1, "kaush rajesh");
      const up = await filmed(page, press(page, "PageUp"), .5);
      glides(up);
      assert.deepEqual(shapes(up), FROM_ACT_3);
      times.up.push(took(up));

      await page.keyboard.press("PageUp");
      await until(page, 0, "kaushal rajesh");
      const again = await read(page);
      assert.deepEqual([again.visible, again.al, again.last], [false, poised.al, poised.last]);
    }
    for (const [way, all] of Object.entries(times)) {
      const best = Math.min(...all);
      t.diagnostic(`${way}: ${Math.round(best)}ms`);
      assert.ok(best > 1200 && best < 1600, `${way}: ${all}`);
    }
  });

  for (const [moment, opened] of [["before the parentheses", 0], ["as they open", .1], ["once they are open", .9]]) test(`left ${moment}, folds away in act 3, waits in act 1 and plays again`, async t => {
    const page = await open(t);
    const poised = await read(page);
    const visit = (enter, leave) => page.evaluate(([enter, leave, opened]) => new Promise(done => {
      const press = key => document.body.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
      const watch = () => {
        const { place, al, open } = window.readName();
        if (place < .45 || place > .55 || al.shown < .5 || open.shown < opened) return requestAnimationFrame(watch);
        press(leave);
        done();
      };
      press(enter);
      watch();
    }), [enter, leave, opened]);
    await roll(page);
    await visit("PageDown", "End");
    await until(page, 1, "kaush rajesh");
    const film = await cut(page);
    const left = film.findIndex(({ place }) => place > .58);
    film.slice(left + 1).forEach(({ last }, n) => assert.ok(last.left <= film[left + n].last.left + .01, "it kept on going in act 3"));
    glides(await filmed(page, press(page, "PageUp"), .5));

    await page.keyboard.press("End");
    await until(page, 1, "kaush rajesh");
    await visit("PageUp", "Home");
    await until(page, 0, "kaushal rajesh");
    const again = await read(page);
    assert.deepEqual([again.visible, again.al, again.last], [false, poised.al, poised.last]);
    const film2 = await filmed(page, press(page, "PageDown"), .5);
    glides(film2);
    assert.deepEqual(shapes(film2), FROM_ACT_1);
  });

  test("a hidden tab puts it away, and coming back plays it again", async t => {
    const page = await open(t);
    const hide = hidden => page.evaluate(hidden => {
      Object.defineProperty(document, "hidden", { configurable: true, value: hidden });
      document.dispatchEvent(new Event("visibilitychange"));
    }, hidden);
    await page.keyboard.press("PageDown");
    await during(page, "kaush(al) rajesh");
    await hide(true);
    await until(page, .5, "kaush rajesh");
    await page.waitForTimeout(600);
    assert.equal((await read(page)).shape, "kaush rajesh");
    const film = await filmed(page, () => hide(false), .5);
    glides(film);
    assert.deepEqual(shapes(film), FROM_ACT_3);
  });

  test("a trip to About and back plays it again", async t => {
    const page = await open(t);
    await page.keyboard.press("PageDown");
    await during(page, "kaush(al) rajesh");
    await page.locator('[data-act="2"] a[href="/about/"]').click();
    await page.locator(".room").waitFor();
    const film = await filmed(page, () => page.goBack(), .5);
    glides(film);
    assert.deepEqual(shapes(film), FROM_ACT_1);
  });

  test("a page kept by the browser plays it again", async t => {
    const page = await open(t);
    await page.evaluate(() => window.addEventListener("pageshow", ({ persisted }) => { window.kept = persisted; }));
    await page.keyboard.press("PageDown");
    await during(page, "kaush(al) rajesh");
    await page.locator('[data-act="2"] a[href="/links/"]').click();
    await page.waitForURL(`${origin}/links/`, { waitUntil: "load" });
    await page.evaluate(() => { setTimeout(() => history.back()); });
    await page.waitForURL(`${origin}/`, { waitUntil: "commit" });
    await page.waitForFunction(() => window.kept);
    await during(page, "kaush(al) rajesh");
    await until(page, .5, "kaush rajesh");
  });

  test("reduced motion keeps it short and still", async t => {
    const page = await open(t, { ...DESKTOP, reducedMotion: "reduce" });
    await roll(page);
    for (const [key, place] of [["PageDown", .5], ["PageDown", 1], ["PageUp", .5], ["PageUp", 0]]) {
      await page.keyboard.press(key);
      await until(page, place, "kaush rajesh");
      await page.waitForTimeout(500);
    }
    const film = await cut(page);
    assert.ok(film.some(({ visible }) => visible) && film.every(({ shape }) => shape === "kaush rajesh"));
    glides(film);
  });

  for (const width of [430, 768]) test(`it has room for every letter at ${width}`, async t => {
    const page = await open(t, { viewport: { width, height: 844 } });
    await page.keyboard.press("PageDown");
    await during(page, "kaush(al) rajesh");
    const { last, still } = await read(page);
    const work = await page.locator('.horizon-header a[href="/work/"]').boundingBox();
    assert.ok(last.right < work.x, `${last.right} meets ${work.x}`);
    assert.equal(still.at(-1), 0);
  });

  for (const width of [390, 429]) test(`only the face is left at ${width}`, async t => {
    const page = await open(t, { viewport: { width, height: 844 }, isMobile: true, hasTouch: true });
    for (const [key, place] of [["PageDown", .5], ["PageDown", 1], ["PageUp", .5]]) {
      await page.keyboard.press(key);
      await page.waitForFunction(place => window.readName().place === place, place);
      const { still: [mark, , , overflow] } = await read(page);
      assert.equal(await page.locator(".horizon-name").isVisible(), false);
      assert.deepEqual([mark.right - mark.left, overflow], [44, 0]);
    }
  });
});
