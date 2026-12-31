import assert from "node:assert/strict";
import { resolve } from "node:path";
import { after, before, describe, test } from "node:test";
import { launchChrome, launchWebKit } from "../scripts/launch-chrome.mjs";
import { serve } from "../scripts/serve-export.mjs";

const DESKTOP = { viewport: { width: 1280, height: 800 } };
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true };
const ARROW = [823 / 860, 89 / 478];
const SPACEBAR = [375 / 860, 407 / 478];

const browsers = {};
let server, origin;
before(async () => {
  [browsers.Chromium, browsers.WebKit, server] = await Promise.all([launchChrome(), launchWebKit(), serve(resolve(import.meta.dirname, "../out"))]);
  origin = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  await Promise.all(Object.values(browsers).map(browser => browser.close()));
  server?.close();
});

async function open(t, engine, options) {
  const page = await browsers[engine].newPage(options);
  const boards = [];
  const errors = [];
  page.on("request", request => request.url().includes("/board-") && boards.push(new URL(request.url()).pathname));
  page.on("pageerror", error => errors.push(error.message));
  t.after(async () => {
    await page.close();
    assert.deepEqual(errors, []);
  });
  await page.addInitScript(() => {
    window.typed = () => [...document.querySelectorAll("object")].flatMap(({ contentDocument }) => [...contentDocument?.querySelectorAll("[id^=t]") ?? []])
      .filter(letter => /^t\d+$/.test(letter.id) && getComputedStyle(letter).opacity === "1").length;
    window.restarts = [];
    addEventListener("click", () => requestAnimationFrame(() => restarts.push(typed())));
  });
  await page.goto(origin + "/keyboard/");
  const point = ([x, y]) => page.locator("main").evaluate((main, [x, y]) => {
    const { left, top, width, height } = main.getBoundingClientRect();
    return [left + x * width, top + y * height];
  }, [x, y]);
  const typing = () => page.waitForFunction(() => typed() > 2);
  const under = async place => page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest("a, button")?.ariaLabel, await point(place));
  return { page, boards, point, typing, under };
}

for (const engine of ["Chromium", "WebKit"]) describe(engine, () => {
  for (const colorScheme of ["light", "dark"]) test(`opens typing on the ${colorScheme} board alone`, async t => {
    const { page, boards, typing } = await open(t, engine, { ...DESKTOP, colorScheme });
    assert.ok(await page.evaluate(() => typed()) < 3);
    await typing();
    assert.deepEqual(boards, [`/keyboard/board-${colorScheme}.svg`]);
    assert.equal(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), { light: "rgb(255, 255, 255)", dark: "rgb(13, 17, 23)" }[colorScheme]);
  });

  for (const colorScheme of ["light", "dark"]) test(`the button draws the arrow, and the ${colorScheme} board leaves its place bare`, async t => {
    const { page, typing } = await open(t, engine, { ...DESKTOP, colorScheme });
    await typing();
    const clip = await page.locator("button svg").boundingBox();
    const drawn = await page.screenshot({ clip });
    await page.addStyleTag({ content: "button { visibility: hidden }" });
    const bare = await page.screenshot({ clip });
    assert.ok(!bare.equals(drawn));
    assert.ok(bare.equals(await page.screenshot({ clip: { ...clip, x: 0, y: 0 } })));
  });

  test("the arrow starts it over by mouse and keyboard, every time, and fetches nothing", async t => {
    const { page, boards, point, typing, under } = await open(t, engine, DESKTOP);
    assert.equal(await under(ARROW), "Restart typing");
    const arrow = page.getByRole("button", { name: "Restart typing" });
    const click = async () => page.mouse.click(...await point(ARROW));
    for (const restart of [click, click, () => arrow.press("Enter"), () => arrow.press("Space"), click]) {
      await typing();
      await restart();
    }
    for (let i = 0; i < 6; i++) await click();
    await typing();
    assert.deepEqual(await page.evaluate(() => restarts), Array(11).fill(0));
    assert.equal(boards.length, 1);
  });

  test("a tap starts it over on a phone", async t => {
    const { page, boards, point, typing, under } = await open(t, engine, PHONE);
    assert.equal(await under(ARROW), "Restart typing");
    for (let i = 0; i < 3; i++) {
      await typing();
      await page.touchscreen.tap(...await point(ARROW));
    }
    await typing();
    assert.deepEqual(await page.evaluate(() => restarts), [0, 0, 0]);
    assert.equal(boards.length, 1);
  });

  test("the spacebar leads home", async t => {
    const { page, point, under } = await open(t, engine, DESKTOP);
    assert.equal(await under(SPACEBAR), "kaushrajesh.com");
    await page.mouse.click(...await point(SPACEBAR));
    await page.waitForURL(origin + "/");
  });

  test("it fits every screen, with room for a finger on the arrow", async t => {
    const { page } = await open(t, engine, DESKTOP);
    for (const [width, height] of [[1280, 800], [860, 900], [390, 844], [320, 568], [844, 390]]) {
      await page.setViewportSize({ width, height });
      const { board, button, scrolls } = await page.evaluate(() => {
        const box = selector => document.querySelector(selector).getBoundingClientRect().toJSON();
        const { scrollWidth, scrollHeight } = document.documentElement;
        return { board: box("main"), button: box("button"), scrolls: scrollWidth > innerWidth || scrollHeight > innerHeight };
      });
      const label = `${width}x${height}`;
      assert.ok(!scrolls && board.width <= 860, label);
      assert.ok(Math.abs(board.left + board.right - width) < 1 && Math.abs(board.top + board.bottom - height) < 1, label);
      assert.ok(button.width >= 44 && button.height >= 44 && button.left >= 0 && button.right <= width && button.top >= 0, label);
    }
  });

  test("reduced motion keeps the board still, with nothing to restart", async t => {
    const { page } = await open(t, engine, { ...DESKTOP, reducedMotion: "reduce" });
    const still = await page.screenshot();
    assert.ok(await page.evaluate(() => typed()) > 2);
    assert.equal(await page.getByRole("button").count(), 0);
    await page.waitForTimeout(700);
    assert.ok(still.equals(await page.screenshot()));
  });
});
