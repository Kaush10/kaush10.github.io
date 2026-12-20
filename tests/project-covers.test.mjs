// Exercise the static export produced by npm run build.
import assert from "node:assert/strict";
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

async function open(t, path, options) {
  const page = await browser.newPage(options);
  t.after(() => page.close());
  page.setDefaultTimeout(5000);
  await page.goto(`http://127.0.0.1:${server.address().port}/projects/${path}`, { waitUntil: "networkidle" });
  return page;
}

test("Thor's lower display stays landscape below and beside the top display", async t => {
  const page = await open(t, "thorddd/", { reducedMotion: "reduce" });
  const screens = page.locator(".geometry > div");
  assert.match(await screens.last().innerText(), /1920 × 1080/);
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const layout of ["below", "right"]) {
      await page.getByLabel("Second monitor").selectOption(layout);
      const top = await screens.first().boundingBox();
      const bottom = await screens.last().boundingBox();
      const area = await page.locator(".geometry").boundingBox();
      assert.ok(top.y >= area.y - 1 && bottom.y + bottom.height <= area.y + area.height + 1);
      assert.ok(Math.abs(bottom.width / bottom.height - 16 / 9) < 0.02);
      assert.ok(layout === "below" ? bottom.y > top.y + top.height : bottom.x > top.x + top.width);
    }
  }
});

test("each project pairs its editorial print with a matching loupe", async t => {
  const page = await open(t, "");
  const covers = page.locator(".specimen-preview");
  assert.ok(await covers.count());
  for (const cover of await covers.all()) {
    const slug = (await cover.getAttribute("href")).split("/")[2];
    const prints = await cover.evaluate(async el => {
      const alternate = new Image();
      alternate.src = getComputedStyle(el.querySelector(".specimen-lens")).backgroundImage.slice(5, -2);
      return Promise.all([el.querySelector("img"), alternate].map(async img => {
        await img.decode();
        return [new URL(img.src).pathname, img.naturalWidth, img.naturalHeight];
      }));
    });
    assert.deepEqual(prints, [
      [`/prints/${slug}.webp`, 1700, 1096],
      [`/prints/${slug}-alt.webp`, 1700, 1096],
    ]);
  }
  await page.getByRole("button", { name: "Products" }).press("ArrowRight");
  await page.getByRole("button", { name: "Apps & Tools", pressed: true }).waitFor();
  await page.locator('.specimen-label[href="/projects/thorddd/"]').focus();
  const active = page.locator('[data-active="true"] .specimen-image');
  assert.equal(await active.locator("img").getAttribute("src"), "/prints/thorddd.webp");
  await active.hover();
  await page.waitForFunction(() => getComputedStyle(document.querySelector('[data-active="true"] .specimen-lens')).opacity === "1");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await active.locator(".specimen-lens").waitFor({ state: "hidden" });
});
