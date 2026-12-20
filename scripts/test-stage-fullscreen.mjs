// Run against the static export produced by npm run build.
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { after, before, test } from "node:test";
import { chromium } from "playwright-core";
import { serve } from "./serve-export.mjs";

let browser, server;
before(async () => {
  browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" });
  server = await serve(resolve(import.meta.dirname, "../out"));
});
after(async () => {
  await browser?.close();
  server?.close();
});

async function openStage(t, slug = "thorddd") {
  const page = await browser.newPage();
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  t.after(async () => {
    await page.close();
    assert.deepEqual(errors, []);
  });
  await page.goto(`http://127.0.0.1:${server.address().port}/projects/${slug}/`, { waitUntil: "networkidle" });
  const stage = page.locator(".live-stage");
  const toggle = stage.locator(".stage-bar button").last();
  const scroll = await toggle.evaluate(button => {
    document.body.style.overflow = "auto";
    button.scrollIntoView({ block: "start" });
    button.focus();
    return scrollY;
  });
  async function checkToggle(expanded) {
    await page.locator(`.live-stage[data-expanded="${expanded}"] button[aria-expanded="${expanded}"]:focus`).waitFor();
    assert.equal(await toggle.textContent(), expanded ? "Exit fullscreen" : "Expand ↗");
  }
  return { page, stage, toggle, scroll, checkToggle };
}

const focused = locator => locator.evaluate(el => document.activeElement === el);

for (const mode of ["disabled", "rejected"]) {
  test(`${mode} fullscreen traps Tab in both directions and restores focus and scrolling`, async t => {
    const { page, stage, toggle, scroll, checkToggle } = await openStage(t);
    assert.ok(scroll > 0);
    await stage.evaluate((el, mode) => {
      document.querySelector(".article-end").inert = true;
      Object.defineProperty(document, "fullscreenEnabled", { value: mode !== "disabled" });
      el.requestFullscreen = async () => {
        el.dataset.requested = "yes";
        throw new DOMException("Fullscreen denied", "NotAllowedError");
      };
    }, mode);
    await page.keyboard.press("Enter");
    await checkToggle(true);
    assert.equal(await stage.getAttribute("data-requested"), mode === "disabled" ? null : "yes");
    assert.equal(await page.evaluate(() => document.body.style.overflow), "hidden");
    assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).overflow), "hidden");
    const outside = page.locator(".article-header a").first();
    await outside.focus();
    assert.ok(await focused(toggle));
    await page.evaluate(() => document.dispatchEvent(new Event("fullscreenchange")));

    const first = stage.getByRole("button", { name: "Dark" });
    const last = stage.getByRole("button", { name: "Start Dual-Screen" });
    await page.keyboard.press("Shift+Tab");
    assert.ok(await focused(first));
    await page.keyboard.press("Shift+Tab");
    assert.ok(await focused(last));
    await page.keyboard.press("Tab");
    assert.ok(await focused(first));
    await page.keyboard.press("Escape");
    await checkToggle(false);
    assert.equal(await page.evaluate(() => document.body.style.overflow), "auto");
    assert.equal(await page.evaluate(() => scrollY), scroll);
    assert.ok(await page.locator(".article-end").evaluate(el => el.inert));
    await outside.focus();
    assert.ok(await focused(outside));
    await page.keyboard.press("Escape");
    assert.ok(await focused(outside));

    await toggle.press("Enter");
    await checkToggle(true);
    await page.keyboard.press("Enter");
    await checkToggle(false);
    assert.equal(await page.evaluate(() => document.body.style.overflow), "auto");
  });
}

test("a different fullscreen owner stays in control when the stage is toggled", async t => {
  const { page, toggle, checkToggle } = await openStage(t);
  await page.evaluate(() => document.querySelector("main").requestFullscreen());
  await toggle.focus();
  await checkToggle(false);
  await page.keyboard.press("Enter");
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  assert.ok(await page.evaluate(() => document.fullscreenElement === document.querySelector("main")));
  await checkToggle(false);
  await page.evaluate(() => document.exitFullscreen());
  await checkToggle(false);
});

test("native fullscreen handles rejected exit, keyboard retry and browser-initiated exit", async t => {
  const { page, stage, scroll, checkToggle } = await openStage(t);
  await page.keyboard.press("Enter");
  await checkToggle(true);
  assert.ok(await stage.evaluate(el => document.fullscreenElement === el));
  assert.equal(await page.evaluate(() => document.body.style.overflow), "auto");
  await page.evaluate(() => {
    document.exitFullscreen = async () => {
      delete document.exitFullscreen;
      throw new TypeError("Exit denied");
    };
  });
  await page.keyboard.press("Enter");
  assert.ok(await page.evaluate(() => !Object.hasOwn(document, "exitFullscreen")));
  await checkToggle(true);
  await page.keyboard.press("Tab");
  await page.keyboard.press("Escape");
  await checkToggle(false);
  assert.equal(await page.evaluate(() => document.fullscreenElement), null);
  assert.equal(await page.evaluate(() => scrollY), scroll);

  await page.keyboard.press("Enter");
  await checkToggle(true);
  await page.keyboard.press("Tab");
  await page.evaluate(() => document.exitFullscreen());
  await checkToggle(false);
  assert.equal(await page.evaluate(() => scrollY), scroll);
});

test("keyboard navigation reaches and leaves the running game without reloading it", async t => {
  const { page, stage, checkToggle } = await openStage(t, "wirt-dash");
  await page.evaluate(() => Object.defineProperty(document, "fullscreenEnabled", { value: false }));
  await page.keyboard.press("Enter");
  await checkToggle(true);
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  const game = stage.locator("iframe");
  const canvas = game.contentFrame().locator("canvas");
  await page.waitForFunction(() => document.activeElement.tagName === "IFRAME");
  const start = await canvas.evaluate(() => performance.timeOrigin);
  await page.keyboard.press("Tab");
  assert.ok(await focused(stage.getByRole("button", { name: "Close game" })));
  await page.keyboard.press("Shift+Tab");
  assert.ok(await focused(game));
  await page.keyboard.press("Escape");
  await checkToggle(false);
  assert.equal(await canvas.evaluate(() => performance.timeOrigin), start);
});
