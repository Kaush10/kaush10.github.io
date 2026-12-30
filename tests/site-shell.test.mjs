// What the rooms share, in the export made by npm run build: the icons, the face
// that leads home, the horizon under a hard hand, and /about/ above the fold.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { resolve } from "node:path";
import { after, before, describe, test } from "node:test";
import { launchChrome, launchWebKit } from "../scripts/launch-chrome.mjs";
import { serve } from "../scripts/serve-export.mjs";
import { articles } from "../src/content/article-copy.mjs";

const NEXT_DEFAULT_ICON = "2b8ad2d33455a8f736fc3a8ebf8f0bdea8848ad4c0db48a2833bd0f9cd775932";
const DESKTOP = { viewport: { width: 1440, height: 900 } };
const TABLET = { viewport: { width: 820, height: 1180 }, isMobile: true, hasTouch: true };
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };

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

async function open(t, path, options = DESKTOP, from = browser, clock = false) {
  const page = await from.newPage(options);
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", message => message.type() === "error" && errors.push(message.text()));
  t.after(async () => {
    await page.close();
    assert.deepEqual(errors, []);
  });
  if (clock) await page.clock.install();
  await page.goto(origin + path, { waitUntil: "networkidle" });
  return page;
}

/** Waits for the rail's pill to be at a place along it, 0..1. */
const pillAt = (page, place) => page.waitForFunction(place => {
  const [r, p] = ["[data-scroll-rail]", "[data-rail-thumb]"].map(selector => document.querySelector(selector).getBoundingClientRect());
  return Math.abs((p.top + p.height / 2 - r.top) / r.height - place) < .01;
}, place);

const jump = (page, top) => page.evaluate(top => scrollTo({ top, behavior: "instant" }), top);

/** Reads the screen, or a `clip` of it: a function from a place in it, in CSS px or the "device"'s own, to its colour. */
async function pixels(page, { scale = "css", clip } = {}) {
  const shot = (await page.screenshot({ scale, clip })).toString("base64");
  const reader = await browser.newPage();
  const { width, url } = await reader.evaluate(async shot => {
    const image = await createImageBitmap(await (await fetch("data:image/png;base64," + shot)).blob());
    const context = new OffscreenCanvas(image.width, image.height).getContext("2d");
    context.drawImage(image, 0, 0);
    const file = new FileReader();
    file.readAsDataURL(new Blob([context.getImageData(0, 0, image.width, image.height).data]));
    await new Promise(done => { file.onload = done; });
    return { width: image.width, url: file.result };
  }, shot);
  await reader.close();
  const data = Buffer.from(url.split(",")[1], "base64");
  return (x, y) => {
    const at = 4 * (Math.round(y) * width + Math.round(x));
    return [...data.subarray(at, at + 3)];
  };
}
const light = colour => colour[0] + colour[1] + colour[2];

describe("Icons", () => {
  test("the favicon is the face, at 16, 32 and 48px", async () => {
    const icon = Buffer.from(await (await fetch(origin + "/favicon.ico")).arrayBuffer());
    assert.notEqual(createHash("sha256").update(icon).digest("hex"), NEXT_DEFAULT_ICON);
    assert.deepEqual(Array.from({ length: icon.readUInt16LE(4) }, (_, i) => icon[6 + 16 * i]), [16, 32, 48]);
  });

  for (const path of ["/", "/work/", "/about/", "/links/", "/world/", "/wirt-dash/", "/company-demo/", "/work/corp/", "/work/corp/demo/"]) {
    test(`${path} names icons that load`, async () => {
      const html = await (await fetch(origin + path)).text();
      const hrefs = [...html.matchAll(/<link rel="(?:icon|apple-touch-icon)"[^>]*? href="([^"]+)"/g)].map(([, href]) => href);
      assert.ok(hrefs.length, "no icon");
      for (const href of hrefs) {
        const response = await fetch(new URL(href, origin + path));
        assert.equal(response.status, 200, href);
        assert.match(response.headers.get("content-type"), /^image\//, href);
        assert.ok((await response.arrayBuffer()).byteLength > 500, href);
      }
    });
  }
});

describe("The way home", { concurrency: 3 }, () => {
  for (const options of [DESKTOP, PHONE]) for (const path of ["/work/", "/links/", "/world/", "/about/", "/work/vinskal/"]) {
    test(`${path} has the face in its top left corner at ${options.viewport.width}`, async t => {
      const page = await open(t, path, options);
      const home = page.getByRole("link", { name: "Home", exact: true }).first();
      const face = await home.locator("img").evaluate(img => {
        const { left, top, width, height } = img.getBoundingClientRect();
        return { left, top, width: Math.round(width), height: Math.round(height), sharp: img.naturalWidth >= 3 * width };
      });
      assert.deepEqual([face.width, face.height, face.sharp], [32, 32, true]);
      assert.ok(face.left >= 14 && face.left < 80 && face.top >= 6 && face.top < 60, JSON.stringify(face));
      assert.equal(await page.getByText("← horizon").count(), 0);
      await home.click();
      await page.waitForURL(origin + "/");
    });
  }

  test("on the horizon the face joins the name once act 1's heading has set, and leads back up", async t => {
    const page = await open(t, "/");
    const home = page.locator('header a[aria-label="Home"]');
    assert.equal(await home.isVisible(), false);
    await page.keyboard.press("PageDown");
    await home.waitFor();
    await page.waitForFunction(el => el.innerText.trim() === "kaush rajesh", await home.elementHandle());
    await home.click();
    await page.waitForFunction(() => scrollY === 0);
  });
});

for (const options of [DESKTOP, PHONE, { ...PHONE, viewport: { width: 320, height: 568 } }, { ...PHONE, reducedMotion: "reduce" }])
  test(`act 2 leaves only work in the top bar, in the corner, at ${options.viewport.width}${options.reducedMotion ? " with reduced motion" : ""}`, async t => {
    const page = await open(t, "/", options);
    const rooms = page.getByRole("navigation", { name: "Rooms" });
    // By role, so a link that is hidden, and out of the tab order with it, isn't counted.
    const shows = async names => {
      await page.waitForFunction(count => [...document.querySelectorAll(".horizon-header nav a")].filter(a => a.checkVisibility({ visibilityProperty: true, opacityProperty: true })).length === count, names.length);
      assert.deepEqual(await rooms.getByRole("link").allInnerTexts(), names);
    };
    const all = ["work", "about", "world", "links"];
    const right = name => rooms.getByText(name, { exact: true }).evaluate(el => el.getBoundingClientRect().right);
    await shows(all);
    const [home, corner] = [await right("work"), await right("links")];
    const workAt = place => page.waitForFunction(place => Math.abs(document.querySelector(".horizon-header nav a").getBoundingClientRect().right - place) < 1, place);

    await page.keyboard.press("PageDown");
    await shows(["work"]);
    await workAt(corner);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
    await rooms.getByRole("link").focus();
    await page.keyboard.press("Tab");
    assert.equal(await page.evaluate(() => document.activeElement.closest("[data-act]")?.dataset.act), "2");

    // On to act 3, back to act 2, and back to act 1.
    for (const [key, names, place] of [["PageDown", all, home], ["PageUp", ["work"], corner], ["PageUp", all, home]]) {
      await page.keyboard.press(key);
      await shows(names);
      await workAt(place);
      assert.ok(await page.evaluate(() => !document.activeElement.closest("[data-act]")));
    }
  });

test("the eclipse reaches the corners before the shader sleeps on an ultrawide screen", async t => {
  const page = await open(t, "/", { viewport: { width: 1920, height: 700 } });
  await page.keyboard.press("PageDown");
  await pillAt(page, .5);
  const colour = await pixels(page);
  assert.ok(light(colour(5, 5)) < 100, `top corner still lit: ${colour(5, 5)}`);
});

test("a drag cancelled by the browser does not count as a flick", async t => {
  const page = await open(t, "/", PHONE);
  const top = await page.evaluate(() => {
    for (const [type, clientY] of [["pointerdown", 480], ["pointermove", 460], ["pointercancel", 460]]) {
      document.body.dispatchEvent(new PointerEvent(type, { bubbles: true, isPrimary: true, pointerType: "touch", clientY }));
    }
    return scrollY;
  });
  assert.equal(top, 0);
});

test("a keyboard seek takes over a touch drag without leaving the act between stops", async t => {
  const page = await open(t, "/", PHONE);
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: y ? [{ x: 190, y }] : [] });
  await touch("touchStart", 480);
  await touch("touchMove", 400);
  await page.keyboard.press("End");
  await touch("touchMove", 360);
  await touch("touchEnd");
  await page.waitForFunction(() => getComputedStyle(document.querySelector('[data-act="3"]')).opacity === "1");
});

test("reduced motion gives a new swipe the visible act as its starting point", async t => {
  const page = await open(t, "/", PHONE);
  const swipe = up => page.evaluate(up => {
    for (const [type, clientY] of [["pointerdown", 420], ["pointermove", up ? 220 : 620], ["pointerup", up ? 220 : 620]]) {
      document.body.dispatchEvent(new PointerEvent(type, { bubbles: true, isPrimary: true, pointerType: "touch", clientY }));
    }
  }, up);
  await swipe(true);
  await swipe(true);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.waitForFunction(() => getComputedStyle(document.querySelector('[data-act="2"]')).opacity === "1");
  await swipe(false);
  assert.equal(await page.evaluate(() => scrollY), 0);
});

test("reduced motion cancels a pending wheel snap before native scrolling", async t => {
  const page = await open(t, "/");
  await page.mouse.wheel(0, 100);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await jump(page, 120);
  await page.waitForTimeout(350);
  assert.equal(await page.evaluate(() => scrollY), 120);
});

test("reenabling motion preserves a partial native scroll", async t => {
  const page = await open(t, "/", { ...DESKTOP, reducedMotion: "reduce" });
  await jump(page, 100);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.waitForTimeout(350);
  assert.equal(await page.evaluate(() => scrollY), 100);
});

test("abandoning a keyboard seek before its first frame releases the invisible link", async t => {
  const page = await open(t, "/");
  await page.evaluate(() => {
    const link = document.querySelector('[data-act="2"] a');
    link.focus();
    link.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "Home" }));
  });
  await pillAt(page, 0);
  assert.ok(await page.evaluate(() => !document.activeElement.closest("[data-act]")));
});

test("turning on reduced motion in Act 2 releases the wheel and keeps Work in the corner", async t => {
  const page = await open(t, "/");
  await page.keyboard.press("PageDown");
  await pillAt(page, .5);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 800, height: 1000 });
  await pillAt(page, .5);
  const nav = page.getByRole("navigation", { name: "Rooms" });
  assert.deepEqual(await nav.getByRole("link").allInnerTexts(), ["work"]);
  assert.ok(await page.evaluate(() => window.dispatchEvent(new WheelEvent("wheel", { deltaY: 120, cancelable: true }))));
  await page.keyboard.press("End");
  await pillAt(page, 1);
  assert.deepEqual(await nav.getByRole("link").allInnerTexts(), ["work", "about", "world", "links"]);
});

test("act 2 lists about, world and links, with a lock on world", async t => {
  const page = await open(t, "/");
  await page.keyboard.press("PageDown");
  const rows = await page.locator('[data-act="2"] li a').evaluateAll(links => links.map(a => [
    a.getAttribute("href"), ...[...a.children].map(el => el.tagName === "svg" ? "lock" : el.querySelector("svg") ? "arrow" : el.textContent),
  ]));
  assert.deepEqual(rows, [
    ["/about/", "01", "About & Resume", "background & timeline", "arrow"],
    ["/world/", "02", "World", "3D studio", "lock"],
    ["/links/", "03", "Links", "profiles & resume", "arrow"],
  ]);
});

for (const width of [390, 320]) test(`the horizon's last heading and its button share one row at ${width}`, async t => {
  const page = await open(t, "/", { ...PHONE, viewport: { width, height: 844 }, reducedMotion: "reduce" });
  const { lines, heading, button } = await page.evaluate(() => {
    const box = el => { const { left, right, top, height } = el.getBoundingClientRect(); return { left, right, middle: top + height / 2 }; };
    const words = document.createRange();
    words.selectNodeContents(document.querySelector(".act-three-footer h2"));
    return { lines: new Set([...words.getClientRects()].map(({ top }) => Math.round(top))).size, heading: box(words), button: box(document.querySelector(".act-three-footer a")) };
  });
  assert.equal(lines, 1);
  assert.ok(Math.abs(heading.middle - button.middle) < 2, `the heading is at ${heading.middle}, the button at ${button.middle}`);
  assert.ok(heading.left >= 16 && heading.right + 12 <= button.left && button.right <= width - 16, JSON.stringify({ heading, button }));
});

/** Opens the horizon in act 3, and waits until it stands still. */
async function openActThree(t, options = DESKTOP) {
  const page = await open(t, "/", options);
  if (!options.hasTouch) await page.mouse.move(700, 200);
  await page.keyboard.press("End");
  await page.waitForFunction(() => {
    const { opacity, transform } = getComputedStyle(document.querySelector('[data-act="3"]'));
    return opacity === "1" && Math.abs(new DOMMatrix(transform).f) < .01;
  });
  return page;
}
/** Waits until the heading over the previews, and its link, are all there or all gone. */
const headingIs = (page, shown) => page.waitForFunction(shown => [...document.querySelectorAll(".preview-heading > *")].every(el => {
  const { opacity, translate } = getComputedStyle(el);
  return opacity === (shown ? "1" : "0") && (!shown || translate === "none" || parseFloat(translate.split(" ")[1] ?? 0) === 0);
}), shown);
const cardRects = page => page.locator(".previews li").evaluateAll(cards => cards.map(card => {
  const { x, y, width, height } = card.getBoundingClientRect();
  return [x, y, width, height];
}));
const seeMore = page => page.getByRole("link", { name: "see more" });

test("act 3 ends on its heading and its button, with nothing between them", async t => {
  const page = await openActThree(t);
  assert.equal(await page.getByText("Demos, source code, profiles, and my resume.").count(), 0);
  assert.deepEqual(await page.locator(".act-three-footer > *").allInnerTexts(), ["Elsewhere & links", "View links"]);
});

for (const path of ["/", "/work/", "/work/vinskal/", "/work/corp/demo/", "/links/", "/about/", "/world/"]) test(`${path} draws its arrows, and none is a font's`, async t => {
  const page = await open(t, path);
  assert.doesNotMatch(await page.evaluate(() => document.body.innerText), /[←→]/);
});

for (const [path, reducedMotion] of [["/", "no-preference"], ["/about/", "no-preference"], ["/", "reduce"]]) test(`the rail's thumb on ${path} is a square that stretches into a bar with the scroll, with motion ${reducedMotion}`, async t => {
  const page = await open(t, path, { ...DESKTOP, reducedMotion });
  const { square, tallest } = await page.evaluate(async () => {
    const thumb = document.querySelector("[data-rail-thumb]");
    const shape = () => {
      const [y, x, radius] = getComputedStyle(thumb).clipPath.match(/[\d.]+(?=px)/g).map(Number);
      return { width: thumb.offsetWidth - 2 * x, height: thumb.offsetHeight - 2 * y, radius };
    };
    const square = shape();
    let tallest = square;
    const bottom = document.documentElement.scrollHeight - innerHeight;
    for (let i = 1; i <= 30; i++) {
      scrollTo({ top: bottom * i / 30, behavior: "instant" });
      await new Promise(requestAnimationFrame);
      if (shape().height > tallest.height) tallest = shape();
    }
    return { square, tallest };
  });
  assert.deepEqual(square, { width: 7, height: 7, radius: 1 });
  if (reducedMotion === "reduce") assert.deepEqual(tallest, square);
  else assert.ok(tallest.height > 12 && tallest.width < 5 && tallest.radius === 1, JSON.stringify(tallest));
  // It comes back to rest as a square.
  await page.waitForFunction(() => getComputedStyle(document.querySelector("[data-rail-thumb]")).clipPath === "inset(3.5px 0px round 1px)");
});

async function holdRail(page, place) {
  const rail = page.locator("[data-scroll-rail]");
  const { x, y, width, height } = await rail.getByRole("button").first().boundingBox();
  const last = await rail.getByRole("button").last().boundingBox();
  await page.mouse.move(x + width / 2, y + height / 2);
  await page.mouse.down();
  await page.mouse.move(x + width / 2, y + height / 2 + place * (last.y - y), { steps: 5 });
  return rail;
}

test("turning motion back on after an instant seek leaves the stationary thumb square", async t => {
  const page = await open(t, "/", { ...DESKTOP, reducedMotion: "reduce" });
  await page.keyboard.press("End");
  await pillAt(page, 1);
  await page.waitForTimeout(80);
  await page.keyboard.press("Home");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await pillAt(page, 0);
  const thumb = page.locator("[data-rail-thumb]");
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  assert.equal(await thumb.evaluate(el => getComputedStyle(el).clipPath), "inset(3.5px 0px round 1px)");
});

test("a resize that hides the rail leaves the drag on its last visible act", async t => {
  const page = await open(t, "/", { ...DESKTOP, reducedMotion: "reduce" });
  await holdRail(page, .5);
  await pillAt(page, .5);
  await page.setViewportSize(PHONE.viewport);
  await page.mouse.move(340, 400);
  await page.mouse.up();
  await page.setViewportSize(DESKTOP.viewport);
  await pillAt(page, .5);
});

test("a wheel event cannot release a held rail", async t => {
  const page = await open(t, "/");
  await holdRail(page, .15);
  await pillAt(page, .15);
  await page.mouse.wheel(0, 100);
  await page.waitForTimeout(350);
  assert.equal(await page.evaluate(() => scrollY), 0);
  await page.mouse.up();
});

test("turning on reduced motion keeps the rail under the pointer", async t => {
  const page = await open(t, "/");
  const rail = await holdRail(page, .5);
  await pillAt(page, .5);
  await page.emulateMedia({ reducedMotion: "reduce" });
  const end = await rail.getByRole("button").last().boundingBox();
  await page.mouse.move(end.x + end.width / 2, end.y + end.height / 2);
  await page.mouse.up();
  await pillAt(page, 1);
});

test("scrubbing to Resume reaches the bottom of About", async t => {
  const page = await open(t, "/about/", { ...DESKTOP, reducedMotion: "reduce" });
  await holdRail(page, 1);
  await page.mouse.up();
  assert.equal(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight - scrollY), 0);
});

test("the thumb scale has no animation during a reduced motion drag", async t => {
  const page = await open(t, "/", { ...DESKTOP, reducedMotion: "reduce" });
  const rail = await holdRail(page, .5);
  assert.equal(await rail.locator("[data-rail-thumb]").evaluate(el => el.getAnimations().length), 0);
  await page.mouse.up();
});

test("a keyboard seek on About takes over a held rail", async t => {
  const page = await open(t, "/about/", { ...DESKTOP, reducedMotion: "reduce" });
  const rail = await holdRail(page, .5);
  await rail.getByRole("button").last().press("Enter");
  await page.mouse.move(1420, 400);
  await page.mouse.up();
  assert.equal(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight - scrollY), 0);
});

describe("The rail, pixel by pixel", { concurrency: 4 }, () => {
  let webkit;
  before(async () => { webkit = await launchWebKit(); });
  after(() => webkit?.close());

  for (const engine of ["Chromium", "WebKit"]) for (const path of ["/", "/about/"])
    test(`scrubbing ${path} follows the ticks across a resize in ${engine}`, async t => {
      const page = await open(t, path, { ...DESKTOP, reducedMotion: "reduce" }, engine === "WebKit" ? webkit : browser);
      const rail = await holdRail(page, .5);
      await page.setViewportSize({ width: 1440, height: 600 });
      const { x, y, width, height } = await rail.getByRole("button").last().boundingBox();
      await page.mouse.move(x + width / 2, y + height / 2, { steps: 3 });
      await page.mouse.up();
      assert.equal(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight - scrollY), 0);
    });

  const NAMES = { "/": ["01 INTRO", "02 ABOUT", "03 WORK"], "/about/": ["00 ABOUT", "01 BIO", "02 HISTORY", "03 RESUME"] };
  const shown = page => page.locator("[data-scroll-rail] button > span").evaluateAll(els => els.filter(el => getComputedStyle(el).opacity !== "0").map(el => el.innerText));
  const luminance = colour => colour.map(value => value / 255).map(value => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4)
    .reduce((sum, value, i) => sum + value * [.2126, .7152, .0722][i], 0);

  for (const engine of ["Chromium", "WebKit"]) for (const [path, names] of Object.entries(NAMES))
    test(`the rail on ${path} names the stop in focus or under the pointer, readable from every part of the page, in ${engine}`, async t => {
      const page = await open(t, path, { ...DESKTOP, deviceScaleFactor: 2, reducedMotion: "reduce" }, engine === "WebKit" ? webkit : browser);
      const rail = page.locator("[data-scroll-rail]");
      const stops = rail.getByRole("button");
      const box = await rail.boundingBox();
      assert.deepEqual(await shown(page), []);
      for (const [part, name] of names.entries()) {
        await stops.nth(part).press("Enter");
        await pillAt(page, part / (names.length - 1));
        assert.deepEqual(await shown(page), [name]);
        await stops.nth(part).evaluate(el => el.blur());
        assert.deepEqual(await shown(page), []);
        for (const [stop, name] of names.entries()) {
          const { x, y, width, height } = await stops.nth(stop).boundingBox();
          await page.mouse.move(x + width / 2, y + height / 2);
          await page.waitForFunction(() => getComputedStyle(document.querySelector("[data-scroll-rail]")).opacity === "1");
          assert.deepEqual(await shown(page), [name]);
          const label = await stops.nth(stop).locator("span").boundingBox();
          assert.ok(label.x > 0 && label.x + label.width < x + width / 2 - 7, `${name} runs from ${label.x} to ${label.x + label.width}, the rail's line is at ${x + width / 2}`);
          // Inside its rounded corners.
          const clip = { x: label.x + 3, y: label.y + 3, width: label.width - 6, height: label.height - 6 };
          const at = await pixels(page, { scale: "device", clip });
          const tones = Array.from({ length: Math.floor(clip.height * 2) }, (_, y) => Array.from({ length: Math.floor(clip.width * 2) }, (_, x) => luminance(at(x, y)))).flat();
          const contrast = (Math.max(...tones) + .05) / (Math.min(...tones) + .05);
          assert.ok(contrast >= 7, `${name} has a contrast of ${contrast} from ${names[part]}`);
        }
        assert.deepEqual(await rail.boundingBox(), box);
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), DESKTOP.viewport.width);
        await page.mouse.move(DESKTOP.viewport.width / 2, 5);
        assert.deepEqual(await shown(page), []);
      }
    });

  for (const path of Object.keys(NAMES)) test(`a drag or a tap on the rail of ${path} leaves no name up`, async t => {
    const page = await open(t, path, { ...DESKTOP, reducedMotion: "reduce" });
    await holdRail(page, .5);
    await page.locator("[data-scrubbing]").waitFor();
    assert.deepEqual(await shown(page), []);
    await page.mouse.up();
    const tablet = await open(t, path, { ...TABLET, reducedMotion: "reduce" });
    await tablet.locator("[data-scroll-rail] button").last().tap();
    await pillAt(tablet, 1);
    assert.deepEqual(await shown(tablet), []);
  });

  // Two windows, whose margins leave different fractions of a pixel over.
  for (const engine of ["Chromium", "WebKit"]) for (const path of ["/", "/about/"]) for (const [scale, width, height] of [[1, 1440, 900], [2, 1536, 861]])
    test(`the thumb on ${path} is centred on its line and tick, and no crossing stands out, in ${engine} at ${scale}x`, async t => {
      const page = await open(t, path, { viewport: { width, height }, deviceScaleFactor: scale }, engine === "WebKit" ? webkit : browser, true);
      const rail = await page.locator("[data-scroll-rail]").boundingBox();
      const stops = await page.locator("[data-scroll-rail] button").count();
      const bottom = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
      const thumb = page.locator("[data-rail-thumb]");
      // Give the same scroll a fixed pace even when WebKit needs several frames to paint About.
      await page.clock.pauseAt(new Date(Date.now() + 1000));
      let stretched;
      for (let i = 0; i < 300; i++) {
        await jump(page, bottom * Math.abs((i / 15) % 2 - 1));
        await page.clock.runFor(32);
        const clipPath = await thumb.evaluate(el => getComputedStyle(el).clipPath);
        if (parseFloat(clipPath.slice("inset(".length)) < .01) {
          stretched = clipPath;
          break;
        }
      }
      await page.clock.resume();
      assert.ok(stretched, "the thumb never reached its full stretch");
      // Without motion, a stop is reached at once.
      await page.emulateMedia({ reducedMotion: "reduce" });

      // White on black, with nothing else on the page, and `more` on top.
      const clip = { x: Math.round(rail.x + rail.width / 2 - 12), y: Math.floor(rail.y) - 10, width: 24, height: Math.ceil(rail.height) + 22 };
      const look = async more => {
        const style = await page.addStyleTag({ content: `
          * { visibility: hidden !important; transition: none !important; }
          [data-scroll-rail], [data-scroll-rail] * { visibility: visible !important; }
          html, body { background: #000 !important; }
          [data-scroll-rail] { color: #fff !important; opacity: 1 !important; }
          [data-rail-thumb] { ${more} !important; }` });
        const at = await pixels(page, { scale: "device", clip });
        await style.evaluate(el => el.remove());
        return {
          /** Brightness across the rail, `y` CSS px down it. */
          across: y => Array.from({ length: clip.width * scale }, (_, i) => at(i, Math.floor((rail.y + y - clip.y) * scale))[0]),
          /** Brightness down past `y`, `x` CSS px into the clip. */
          down: (x, y) => Array.from({ length: 20 * scale }, (_, i) => at(Math.floor(x * scale), Math.floor((rail.y + y - 10 - clip.y) * scale) + i)[0]),
        };
      };
      const sum = values => values.reduce((total, value) => total + value, 0);
      const centre = values => sum(values.map((value, i) => value * (i + .5))) / sum(values) / scale;

      const lines = await look("visibility: hidden");
      const line = lines.across(rail.height * .6 / (stops - 1));
      for (let stop = 0; stop < stops; stop++) {
        const y = rail.height * stop / (stops - 1);
        const tick = [-2, -1.5, -1, -.5, 0, .5, 1, 1.5].map(off => lines.across(y + off)).reduce((a, b) => sum(b) > sum(a) ? b : a);
        const lit = tick.filter(value => value > 8);
        assert.equal(lit.length, 7 * scale, `stop ${stop} is lit across ${tick}`);
        assert.ok(Math.max(...lit) - Math.min(...lit) <= 2, `stop ${stop} is brighter where the line crosses it: ${lit}`);
        assert.ok(Math.abs(Math.max(...lit) - Math.max(...line)) <= 2, `stop ${stop} is at ${lit[0]}, the line at ${Math.max(...line)}`);
      }

      const middle = centre(line);
      for (let stop = 0; stop < stops; stop++) {
        await page.locator("[data-scroll-rail] button").nth(stop).evaluate(el => el.click());
        await pillAt(page, stop / (stops - 1));
        const y = rail.height * stop / (stops - 1);
        for (const shape of ["inset(3.5px 0px round 1px)", stretched]) {
          const thumb = await look(`clip-path: ${shape}`);
          const row = thumb.across(y);
          assert.equal(Math.max(...row), 255, `${shape}: no thumb at stop ${stop}`);
          assert.ok(Math.abs(centre(row) - middle) < .02, `${shape}: the thumb's middle is at ${centre(row)}, the line's at ${middle}`);
          if (shape === stretched) continue;
          // WebKit stops a page up to 1px short of a part, which is .13px on the rail.
          const [pill, tick] = [thumb, lines].map(({ down }) => centre(down(middle - 2, y)));
          assert.ok(Math.abs(pill - tick) < .15, `at stop ${stop} the thumb rests at ${pill}, its tick is at ${tick}`);
        }
      }
    });
});

test("World keeps the selected project in view on rotation and draws the same link arrows as its plaque", async t => {
  const page = await browser.newPage({ ...DESKTOP, reducedMotion: "reduce" });
  page.setDefaultTimeout(8000);
  t.after(() => page.close());
  await page.addInitScript(() => {
    window.paths = [];
    window.Path2D = class extends Path2D {
      constructor(path) {
        super(path);
        if (typeof path === "string") window.paths = [window.paths.at(-1), path];
      }
    };
  });
  await page.goto(origin + "/world/#projects", { waitUntil: "networkidle" });
  const pick = page.locator(".strip").getByText("Wirt Dash");
  await pick.click();
  await page.locator('.actions a[href="/wirt-dash/"]').waitFor();
  const arrows = await page.locator(".actions a path").evaluateAll(paths => paths.map(p => p.getAttribute("d")));
  await page.waitForFunction(arrows => arrows.every((d, i) => window.paths[i] === d), arrows);
  await page.setViewportSize({ width: 320, height: 568 });
  await page.waitForFunction(button => {
    const rect = button.getBoundingClientRect();
    const strip = button.closest("ul").getBoundingClientRect();
    return rect.left >= strip.left && rect.right <= strip.right;
  }, await pick.elementHandle(), { timeout: 3000 });
});

describe("The heading over the previews", { concurrency: 3 }, () => {
  test("the rail leaves all 48px of the Next button clickable", async t => {
    const page = await openActThree(t, { viewport: { width: 1280, height: 600 } });
    const button = page.getByRole("button", { name: "Next preview" });
    assert.ok(await button.evaluate(el => {
      const { x, y, width, height } = el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(x + width / 2 + 23, y + height / 2));
    }));
  });

  test("a hidden act cannot intercept a click at the next arrow's position", async t => {
    const page = await open(t, "/", { ...DESKTOP, reducedMotion: "reduce" });
    const { x, y, width, height } = await page.getByRole("button", { name: "Next preview" }).boundingBox();
    await page.mouse.click(x + width / 2, y + height / 2);
    assert.deepEqual(await page.evaluate(() => [scrollY, document.querySelector(".previews").scrollLeft]), [0, 0]);
  });

  test("moving within the same card after keyboard blur brings back its preview", async t => {
    const page = await openActThree(t);
    const card = page.locator(".preview-link").first();
    await card.hover();
    await page.locator(".preview-heading a").press("Tab");
    assert.ok(await card.evaluate(el => el === document.activeElement));
    await page.keyboard.press("Shift+Tab");
    const { x, y, width, height } = await card.boundingBox();
    await page.mouse.move(x + width / 2 + 4, y + height / 2);
    await card.locator('[data-active="true"]').waitFor({ timeout: 1200 });
  });

  test("a stationary pointer cannot take the preview from the keyboard as the row scrolls", async t => {
    const page = await openActThree(t);
    const links = page.locator(".preview-link");
    await links.first().hover();
    await links.first().press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await page.waitForFunction(() => document.querySelector(".previews").scrollLeft > 0);
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
    assert.equal(await links.nth(3).evaluate(a => a.matches(":focus-visible") && a.querySelector(".preview-card").dataset.active), "true");
    await page.keyboard.press("Shift+ArrowRight");
    assert.ok(await links.nth(3).evaluate(a => a === document.activeElement));
    await links.nth(2).hover();
    await links.nth(2).locator('[data-active="true"]').waitFor();
    await page.mouse.move(1, 1);
    await links.nth(3).locator('[data-active="true"]').waitFor();
  });

  for (const reducedMotion of ["no-preference", "reduce"]) test(`comes with the pointer and goes with it, and no card moves, with motion ${reducedMotion}`, async t => {
    const page = await openActThree(t, { ...DESKTOP, reducedMotion });
    await headingIs(page, false);
    const cards = await cardRects(page);
    // From above, there is nothing there to hit.
    const { x, y, width, height } = await page.locator(".preview-heading").boundingBox();
    assert.equal(await page.evaluate(([x, y]) => !!document.elementFromPoint(x, y)?.closest(".preview-heading"), [x + width - 20, y + height / 2]), false);

    // On a card, and on the empty paper beside the last heading.
    for (const [left, top] of [[300, 600], [700, 870]]) {
      await page.mouse.move(left, top);
      await headingIs(page, true);
      assert.deepEqual(await cardRects(page), cards);
      await page.mouse.move(700, 200);
      await headingIs(page, false);
      assert.deepEqual(await cardRects(page), cards);
    }

    // Leaving the act takes it along, even when the pointer never moves.
    await page.mouse.move(700, 870);
    await headingIs(page, true);
    await page.keyboard.press("PageUp");
    await page.waitForFunction(() => getComputedStyle(document.querySelector('[data-act="3"]')).opacity === "0");
    await headingIs(page, false);

    await page.keyboard.press("End");
    await page.waitForFunction(() => getComputedStyle(document.querySelector('[data-act="3"]')).pointerEvents === "auto");
    await page.mouse.move(300, 600);
    await headingIs(page, true);
    await seeMore(page).click();
    await page.waitForURL(origin + "/work/");
  });

  test("comes with the keyboard, and a click on an arrow does not keep it", async t => {
    const page = await openActThree(t);
    await page.getByRole("button", { name: "Next preview" }).click();
    await page.mouse.move(700, 200);
    await headingIs(page, false);

    await page.keyboard.press("Shift+Tab");
    await headingIs(page, true);
    await page.locator(".preview-link").first().focus();
    await page.keyboard.press("Shift+Tab");
    assert.equal(await seeMore(page).evaluate(link => link === document.activeElement), true);
    await headingIs(page, true);
    await page.keyboard.press("Enter");
    await page.waitForURL(origin + "/work/");
  });

  for (const options of [PHONE, { ...PHONE, viewport: { width: 320, height: 568 } }, { ...PHONE, viewport: { width: 844, height: 390 } }, TABLET])
    test(`is always there without a mouse, clear of the light and the cards, at ${options.viewport.width}`, async t => {
      const page = await openActThree(t, options);
      await headingIs(page, true);
      assert.equal(await page.locator(".previews").getByRole("link", { name: "Vinskal", exact: true }).count(), 1);
      const [heading, link, card] = await Promise.all([".preview-heading h2", ".preview-heading a", ".preview-card"].map(selector => page.locator(selector).first().boundingBox()));
      assert.ok(heading.x + heading.width + 8 <= link.x && link.x + link.width <= options.viewport.width - 16, JSON.stringify({ heading, link }));
      assert.ok(Math.max(heading.y + heading.height, link.y + link.height) + 8 <= card.y, JSON.stringify({ heading, link, card }));
      // The paper just over the words is still paper.
      const colourAt = await pixels(page);
      for (let x = heading.x; x <= link.x + link.width; x += 4) {
        const colour = colourAt(x, heading.y - 2);
        assert.ok(light(colour) > 690, `the light reaches the heading at ${x}: ${colour}`);
      }
      await seeMore(page).tap();
      await page.waitForURL(origin + "/work/");
    });
});

for (const path of ["/", "/about/"]) test(`${path} has its rail on a desktop, and none on a phone`, async t => {
  const display = async options => (await open(t, path, options)).locator("[data-scroll-rail]").evaluate(el => getComputedStyle(el).display);
  assert.equal(await display(DESKTOP), "block");
  assert.equal(await display(PHONE), "none");
});

for (const interruption of ["blur", "pagehide"]) test(`a corner press interrupted by ${interruption} never opens the console`, async t => {
  const page = await open(t, "/", PHONE);
  await page.mouse.move(28, 24);
  await page.mouse.down();
  await page.locator(".entrance-ring").waitFor({ state: "attached" });
  await page.evaluate(type => window.dispatchEvent(new Event(type)), interruption);
  await page.waitForTimeout(1100);
  await page.mouse.up();
  assert.equal(page.url(), origin + "/");
});

test("a press started on the horizon cannot open the console after crossing to About", async t => {
  const page = await open(t, "/", { ...PHONE, reducedMotion: "reduce" });
  await page.mouse.move(28, 24);
  await page.mouse.down();
  await page.locator(".entrance-ring").waitFor({ state: "attached" });
  await page.locator('header a[href="/about/"]').press("Enter");
  await page.locator(".room").waitFor();
  await page.waitForTimeout(1000);
  await page.mouse.up();
  assert.equal(page.url(), origin + "/about/");
});

describe("The scroll cue", { concurrency: 3 }, () => {
  let webkit;
  before(async () => { webkit = await launchWebKit(); });
  after(() => webkit?.close());

  /** Films act 2's words and the cue, frame by frame. */
  const film = page => page.evaluate(() => {
    window.film = [];
    (function look() {
      const seen = [".act-two", ".scroll-cue"].map(selector => document.querySelector(selector));
      if (seen.includes(null)) return;
      const [words, cue] = seen.map(el => Number(getComputedStyle(el).opacity));
      window.film.push({ at: performance.now(), words, cue });
      requestAnimationFrame(look);
    })();
  });
  /** Waits until the last frame has these opacities, and takes the film so far. That frame also opens the next one. */
  const filmed = async (page, words, cue) => {
    await page.waitForFunction(([words, cue]) => {
      const last = window.film.at(-1);
      return last && Math.abs(last.words - words) < .01 && Math.abs(last.cue - cue) < .01;
    }, [words, cue]);
    return page.evaluate(() => {
      const { film } = window;
      window.film = film.slice(-1);
      return film;
    });
  };
  /** The cue comes up in act 2, but not until its words have been there for 0.7s. */
  const dwells = async (page, restoredAt) => {
    const frames = await filmed(page, 1, .6);
    // The wait can start later in the last frame without all the words, but no sooner. Clocks round to a few ms.
    const before = Math.max(0, frames.findLastIndex(({ words }) => words < 1));
    const wait = frames.find(({ cue }, i) => i > before && cue > 0).at - (restoredAt ?? frames[before].at);
    assert.ok(wait > 690 && wait < 1500, `the cue came after ${wait}ms`);
  };
  /** The cue is on the screen, in its ink, and touches none of the act's words, rows or marks. */
  const isClear = async (page, act, ink) => {
    const { cue, colour, screen, met } = await page.evaluate(act => {
      const el = document.querySelector(".scroll-cue");
      const cue = el.getBoundingClientRect();
      const met = [...document.querySelectorAll(act)].filter(other => {
        const box = other.getBoundingClientRect();
        return box.left < cue.right && cue.left < box.right && box.top < cue.bottom && cue.top < box.bottom;
      });
      return { cue: cue.toJSON(), colour: getComputedStyle(el).color, screen: [innerWidth, innerHeight], met: met.map(({ textContent }) => textContent) };
    }, act);
    assert.deepEqual(met, []);
    assert.equal(colour, ink);
    assert.ok(cue.width > 0 && cue.height > 60 && cue.top > 0 && cue.right < screen[0] && cue.bottom < screen[1], JSON.stringify({ cue, screen }));
  };

  const phone = (width, height) => ({ ...PHONE, viewport: { width, height } });
  for (const engine of ["Chromium", "WebKit"]) for (const options of [DESKTOP, PHONE, phone(390, 664), phone(320, 568), phone(667, 375), { ...DESKTOP, reducedMotion: "reduce" }, { ...PHONE, reducedMotion: "reduce" }]) {
    const { viewport: { width, height }, reducedMotion } = options;
    test(`opens act 1, waits 0.7s in act 2 and sits out act 3, at ${width}x${height}${reducedMotion ? " with reduced motion" : ""} in ${engine}`, async t => {
      const page = await open(t, "/", options, engine === "WebKit" ? webkit : browser);
      await film(page);
      await filmed(page, 0, .6);
      await isClear(page, "h1 > span", "rgb(20, 20, 19)");
      assert.equal(await page.locator(".scroll-cue").evaluate(el => el.getAnimations({ subtree: true }).length), reducedMotion ? 0 : 1);

      await page.keyboard.press("PageDown");
      await dwells(page);
      await isClear(page, ".act-two :is(h2, h2 > span, a, a > *, svg)", "rgb(240, 239, 233)");

      await page.keyboard.press("PageDown");
      const leaving = await filmed(page, 0, 0);
      await page.waitForTimeout(900);
      leaving.push(...await filmed(page, 0, 0));
      assert.deepEqual(leaving.filter(({ words, cue }) => !words && cue), [], "the cue outlived act 2's words");

      await page.keyboard.press("PageUp");
      await dwells(page);

      // Straight through, it never shows on the way.
      await page.keyboard.press("Home");
      await filmed(page, 0, .6);
      await page.keyboard.press("End");
      await page.waitForFunction(() => getComputedStyle(document.querySelector('[data-act="3"]')).pointerEvents === "auto");
      const through = await filmed(page, 0, 0);
      assert.deepEqual(through.filter(({ words, cue }) => words && cue), [], "the cue flashed on the way past act 2");
    });
  }

  test("a quick reversal on the rail starts a fresh wait without flashing the old cue", async t => {
    const page = await open(t, "/");
    await film(page);
    await page.keyboard.press("PageDown");
    await dwells(page);
    const { x, y, width, height } = await page.locator(".act-rail").boundingBox();
    const move = fraction => page.mouse.move(x + width / 2, y + fraction * height);
    await move(.5);
    await page.mouse.down();
    await move(.63);
    await filmed(page, 0, 0);
    await move(.5);
    await page.mouse.up();
    await dwells(page);
  });

  test("changing motion or crossing the phone breakpoint keeps a visible act 2 cue", async t => {
    const page = await open(t, "/", PHONE);
    await film(page);
    await page.keyboard.press("PageDown");
    await dwells(page);
    await page.setViewportSize({ width: 768, height: 844 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.waitForFunction(() => !document.querySelector(".scroll-cue").getAnimations({ subtree: true }).length);
    const frames = await filmed(page, 1, .6);
    assert.equal(frames.filter(({ cue }) => cue < .59).length, 0);
  });

  test("starts its wait again after another tab, the back-forward cache and /about/, but not when the page finishes loading", async t => {
    const page = await open(t, "/");
    await film(page);
    await page.keyboard.press("PageDown");
    await dwells(page);
    const hide = hidden => page.evaluate(hidden => {
      Object.defineProperty(document, "hidden", { get: () => hidden, configurable: true });
      document.dispatchEvent(new Event("visibilitychange"));
    }, hidden);
    await hide(true);
    await filmed(page, 1, 0);
    await page.waitForTimeout(900);
    const away = await filmed(page, 1, 0);
    assert.deepEqual(away.filter(({ cue }) => cue), [], "it came up behind another tab");
    await hide(false);
    await dwells(page);

    const pageshow = persisted => page.evaluate(persisted => {
      // The words are already visible. The first frame after restoration can come much later.
      const at = performance.now();
      dispatchEvent(new PageTransitionEvent("pageshow", { persisted }));
      return at;
    }, persisted);
    await pageshow(false);
    await page.waitForTimeout(300);
    assert.deepEqual((await filmed(page, 1, .6)).filter(({ cue }) => cue < .59), [], "the end of the load put it out");
    const restoredAt = await pageshow(true);
    await filmed(page, 1, 0);
    await dwells(page, restoredAt);

    await page.locator('[data-act="2"] a[href="/about/"]').click();
    await filmed(page, 0, 0);
    await page.locator(".room").waitFor();
    assert.equal(await page.locator(".scroll-cue").count(), 0);
    await page.goBack();
    await page.locator(".acts").waitFor();
    await film(page);
    await dwells(page);
  });
});

for (const engine of ["Chromium", "WebKit"]) test(`/work/'s stage doesn't move, wherever the wheel turns and however hard, in ${engine}`, async t => {
  const own = engine === "WebKit" && await launchWebKit();
  if (own) t.after(() => own.close());
  const page = await (own || browser).newPage(DESKTOP);
  t.after(() => page.close());
  await page.goto(origin + "/work/", { waitUntil: "networkidle" });
  await page.evaluate(() => Promise.all(document.getAnimations().map(({ finished }) => finished)));
  // Every place the stage is painted at, on any frame.
  await page.evaluate(() => {
    window.places = new Set();
    (function look() {
      const { top, right, bottom, left } = document.querySelector("li[data-active=true] .specimen-preview").getBoundingClientRect();
      window.places.add([top, right, bottom, left].map(n => n.toFixed(1)).join(" "));
      requestAnimationFrame(look);
    })();
  });
  const at = () => page.evaluate(() => { const list = document.querySelector(".specimens"); return [list.scrollTop, list.scrollHeight - list.clientHeight, scrollY]; });
  const turn = async (x, by) => {
    await page.mouse.move(x, 600);
    for (let i = 0; i < 8; i++) await page.mouse.wheel(0, by);
    await page.waitForTimeout(400);
    return at();
  };
  // Past the top, to the middle, past the end, and past the top again.
  assert.deepEqual((await turn(300, -900))[0], 0);
  const [middle, end] = await turn(300, 15);
  assert.ok(middle > 0 && middle < end, `the list is at ${middle} of ${end}`);
  // The stage turns nothing.
  for (const by of [900, -900]) assert.deepEqual(await turn(1040, by), [middle, end, 0]);
  assert.deepEqual(await turn(300, 900), [end, end, 0]);
  for (const by of [900, -900]) assert.deepEqual(await turn(1040, by), [end, end, 0]);
  assert.deepEqual(await turn(300, -900), [0, end, 0]);
  assert.deepEqual(await page.evaluate(() => [...window.places]), ["0.0 1440.0 900.0 633.6"]);

  // It is still a link, under the rooms.
  const hit = (x, y) => page.evaluate(([x, y]) => document.elementFromPoint(x, y).closest("a")?.className ?? "", [x, y]);
  assert.equal(await hit(1040, 600), "specimen-preview");
  const { x, y, width, height } = await page.locator(".paper-nav nav").getByRole("link", { name: "about" }).boundingBox();
  assert.notEqual(await hit(x + width / 2, y + height / 2), "specimen-preview");
  await page.mouse.click(1040, 600);
  await page.waitForURL(/\/work\/.+\/$/);
});

describe("The horizon under a hard hand", { concurrency: 3 }, () => {
  const hard = [4, 20, 60, 110, 160, 190, 180, 165, 150, 136, 122, 110, 98, 88, 79, 70, 62, 55, 48, 42, 37, 32, 28, 24, 20, 17, 14, 11, 9, 7, 5, 4, 3, 2, 1, 1];
  const spin = (notches, px) => Array(notches).fill(px);

  /**
   * Turns the wheel, and checks that it stopped at act 2 or let it be seen. A busy
   * machine can stretch one push into two, so tests/horizon-scroll.test.mjs counts those, on its own clock.
   */
  async function turn(t, start, deltas) {
    const page = await open(t, "/");
    await page.mouse.move(700, 450);
    for (let act = 1; act < start; act++) await page.keyboard.press("PageDown");
    await page.waitForFunction(act => Math.abs(scrollY - (act - 1) * innerHeight * 1.5) < 1, start);
    await page.waitForTimeout(1200);
    await page.evaluate(() => {
      const act2 = document.querySelector('[data-act="2"]');
      window.up = 0;
      let last = performance.now();
      const tick = (now) => {
        if (Number(getComputedStyle(act2).opacity) === 1) window.up += now - last;
        last = now;
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    for (const px of deltas) await page.mouse.wheel(0, px);
    await page.waitForTimeout(1800);
    const { act, up } = await page.evaluate(() => ({ act: scrollY / (innerHeight * 1.5) + 1, up: window.up }));
    assert.ok([1, 2, 3].includes(act), `it rests at ${act}`);
    assert.ok(up > 150, `act 2 was up for ${up}ms`);
    return act;
  }

  test("a flick three times as hard doesn't skip act 2, down or up", async t => {
    assert.ok(await turn(t, 1, hard.map(px => px * 3)) >= 2);
    assert.ok(await turn(t, 3, hard.map(px => px * -3)) <= 2);
  });
  test("a wheel left spinning shows act 2 on its way to act 3", async t => {
    assert.equal(await turn(t, 1, spin(45, 120)), 3);
  });
  test("a wheel turned back at the end goes back, by act 2", async t => {
    assert.ok(await turn(t, 3, [...spin(12, 240), ...spin(8, -120)]) <= 2);
  });

  test("two quick swipes on a phone show act 2 on their way to act 3", async t => {
    const page = await open(t, "/", PHONE);
    const cdp = await page.context().newCDPSession(page);
    const touch = (type, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: y === undefined ? [] : [{ x: 250, y }] });
    const act2 = page.waitForFunction(() => Number(getComputedStyle(document.querySelector('[data-act="2"]')).opacity) === 1, null, { polling: "raf" });
    for (let i = 0; i < 2; i++) {
      await touch("touchStart", 700);
      for (const y of [600, 400, 200]) await touch("touchMove", y);
      await touch("touchEnd");
    }
    await act2;
    await page.waitForFunction(() => scrollY === 2 * innerHeight);
  });
});

describe("/links/", () => {
  for (const options of [DESKTOP, PHONE]) test(`Career is stacked over Public at ${options.viewport.width}`, async t => {
    const page = await open(t, "/links/", options);
    const { width } = options.viewport;
    const sections = await page.locator("main section").evaluateAll(all => all.map(section => ({
      heading: section.querySelector("h2").innerText,
      links: [...section.querySelectorAll("li > *")].map(link => [...link.innerText.trim().split(/\n+/), link.getAttribute("href"), link.target]),
    })));
    assert.deepEqual(sections, [
      { heading: "01Career", links: [
        ["LinkedIn", "work history", "https://www.linkedin.com/in/kaushrajesh", "_blank"],
        ["Resume", "PDF", "/Kaushal_Rajesh_Resume.pdf", ""],
      ] },
      { heading: "02Public", links: [
        ["GitHub", "code", "https://github.com/Kaush10", "_blank"],
        ["X", "@kaushreverse", "https://x.com/kaushreverse", "_blank"],
        ["Instagram", "@kaushrajesh", "https://www.instagram.com/kaushrajesh/", "_blank"],
        ["Steam", "backlog", null, undefined],
      ] },
    ]);
    assert.doesNotMatch(await page.locator("main").innerText(), /work\b(?! history)|all projects|patreon/i);

    // Steam is only shown. It leads nowhere, and keeps still in hand.
    assert.equal(await page.locator("main section a").count(), 5);
    assert.doesNotMatch(await page.content(), /steamcommunity/);
    const steam = page.locator("main li").filter({ hasText: "Steam" });
    assert.equal(await steam.locator("a, button, [tabindex]").count(), 0);
    await steam.hover();
    await page.waitForTimeout(450);
    assert.equal(await steam.locator(".paper-arrow").evaluate(el => getComputedStyle(el).transform), "none");
    await page.mouse.move(0, 0);

    const size = width < 1024 ? 18 : 20;
    const glyphs = await page.locator("main li > *").evaluateAll(all => all.map(link => {
      const label = link.querySelector(".paper-arrow");
      const [glyph, words] = [label.querySelector(":scope > svg[aria-hidden=true]"), document.createRange()];
      words.selectNode(label.lastChild);
      const [a, b] = [glyph, words].map(el => el.getBoundingClientRect());
      return { size: [a.width, a.height], gap: b.left - a.right, drop: Math.abs(a.top + a.height / 2 - b.top - b.height / 2), ink: getComputedStyle(glyph).fill === getComputedStyle(link).color, paths: glyph.querySelectorAll("path[d]").length };
    }));
    assert.equal(glyphs.length, 6);
    for (const { size: drawn, gap, drop, ink, paths } of glyphs) {
      assert.deepEqual([drawn, gap, ink, paths], [[size, size], 12, true, 1]);
      assert.ok(drop < 1.5, `a glyph is ${drop}px off its label`);
    }

    const title = await page.locator("h1").boundingBox();
    const [career, below] = await Promise.all([0, 1].map(i => page.locator("main section").nth(i).boundingBox()));
    assert.ok(career.y + career.height + 32 <= below.y, `Career ends at ${career.y + career.height}, Public starts at ${below.y}`);
    for (const { x, width: measure } of [career, below]) {
      assert.ok(Math.abs(x - title.x) < 1, `the title is at ${title.x}, a section at ${x}`);
      assert.ok(measure <= 800 && measure >= Math.min(560, width - 40), `a section is ${measure} wide`);
    }
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
  });
});

describe("/about/", { concurrency: 3 }, () => {
  test("releasing outside the rail before a drag leaves the pointer free", async t => {
    const page = await open(t, "/about/");
    const { x, y, width } = await page.locator(".room-rail").boundingBox();
    await page.mouse.move(x + width / 2, y);
    await page.mouse.down();
    await page.mouse.move(x - 30, y);
    await page.mouse.up();
    await page.mouse.move(x + width / 2, y + 80);
    assert.equal(await page.locator("[data-scrubbing]").count(), 0);
    assert.equal(await page.evaluate(() => scrollY), 0);
  });

  test("session storage in an embedded page cannot overwrite the saved room theme", async t => {
    const page = await open(t, "/about/");
    await page.locator(".theme-lamp").click();
    await page.evaluate(async () => {
      const frame = document.body.appendChild(document.createElement("iframe"));
      const changed = new Promise(resolve => window.addEventListener("storage", resolve, { once: true }));
      frame.contentWindow.sessionStorage.setItem("theme", "dark");
      await changed;
      frame.remove();
    });
    assert.equal(await page.locator("html").getAttribute("data-theme"), "light");
  });

  test("Tab reaches the résumé from the social links before the paper lands", async t => {
    const page = await open(t, "/about/", { viewport: { width: 320, height: 568 } });
    await page.getByRole("link", { name: "LinkedIn" }).focus();
    await page.keyboard.press("Tab");
    assert.ok(await page.getByRole("link", { name: "GitHub" }).evaluate(link => link.matches(":focus-visible")));
    // By way of the six entries that are links.
    for (let i = 0; i < 7; i++) await page.keyboard.press("Tab");
    const resume = page.locator("a[download]");
    assert.ok(await resume.evaluate(link => link.matches(":focus-visible")));
    assert.equal(await resume.evaluate(link => getComputedStyle(link).opacity), "1");
    assert.notEqual(await resume.evaluate(link => getComputedStyle(link).outlineStyle), "none");
  });

  for (const [width, height] of [[1440, 900], [1194, 834], [390, 844]]) for (const theme of ["dark", "light"]) {
    test(`shows its heading, the date and the bio's first lines above the fold at ${width}x${height}, ${theme}`, async t => {
      const page = await open(t, "/about/", { viewport: { width, height } });
      if (theme === "light") await page.getByRole("button", { name: "Switch to light mode" }).click();
      const { bottoms, hero, lines } = await page.evaluate(() => {
        const bottom = el => el.getBoundingClientRect().bottom;
        const bio = document.querySelector("#about .font-serif p");
        return {
          hero: document.querySelector(".hero").offsetHeight / innerHeight,
          bottoms: [document.querySelector("h1"), [...document.querySelectorAll("p")].find(p => p.textContent.startsWith("LAST UPDATED"))].map(bottom),
          lines: (innerHeight - bio.getBoundingClientRect().top) / parseFloat(getComputedStyle(bio).lineHeight),
        };
      });
      assert.ok(hero >= .54 && hero <= .68, `the hero takes ${hero} of the screen`);
      assert.ok(bottoms.every(bottom => bottom < height), `${bottoms}`);
      assert.ok(lines >= 2, `${lines} lines of the bio show`);
      assert.equal(await page.getByText("↓").count(), 0);
    });
  }

  for (const options of [DESKTOP, TABLET]) test(`the rail follows the page and takes it anywhere at ${options.viewport.width}`, async t => {
    const page = await open(t, "/about/", options);
    const rail = page.getByRole("navigation", { name: "Page" });
    const near = place => pillAt(page, place);
    const settled = top => page.waitForFunction(top => Math.abs(scrollY - (top ?? document.documentElement.scrollHeight - innerHeight)) < 2, top);
    await near(0);

    // A stop leaves its part's rule 7.1% down the screen.
    const history = await page.locator("#history-page .frame-line").evaluate(el => el.getBoundingClientRect().top + scrollY - .071 * innerHeight);
    const stop = name => rail.getByRole("button", { name, exact: true });
    await (options.hasTouch ? stop("History").tap() : stop("History").click());
    await settled(history);
    await near(2 / 3);
    await stop("Resume").press("Enter");
    await settled();
    await near(1);
    await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
    await near(0);

    // It keeps to the margin: nothing in the sheet, nor its frame, runs under it.
    const [edge, from, to] = await page.evaluate(() => {
      const [frame, rail] = [".frame-rails > span:last-child", "[data-scroll-rail]"].map(selector => document.querySelector(selector).getBoundingClientRect());
      return [frame.right, rail.left, rail.right];
    });
    assert.ok(from >= edge - 1 && to <= options.viewport.width, `the rail runs ${from} to ${to}, the frame ends at ${edge}`);

    const { x, y, width, height } = await rail.boundingBox();
    if (options.hasTouch) {
      const cdp = await page.context().newCDPSession(page);
      const touch = (type, top) => cdp.send("Input.dispatchTouchEvent", {
        type, touchPoints: top ? [{ x: x + width / 2, y: top }] : [],
      });
      await touch("touchStart", y);
      for (let i = 1; i <= 10; i++) await touch("touchMove", y + (height * i) / 20);
      await touch("touchEnd");
    } else {
      await page.mouse.move(x + width / 2, y);
      await page.mouse.down();
      for (let i = 1; i <= 10; i++) await page.mouse.move(x + width / 2, y + (height * i) / 20);
      await near(.5);
      await page.mouse.up();
    }
    await page.waitForTimeout(200);
    await near(.5);
  });

  for (const options of [DESKTOP, PHONE]) test(`the bio's lamp waits for a scroll, and a desktop's rail shows only during one, at ${options.viewport.width}`, async t => {
    const page = await open(t, "/about/", options);
    const lit = () => page.locator("#about").evaluate(el => getComputedStyle(el.querySelector(".spot-halo")).opacity === "1");
    const rail = opacity => options === PHONE || page.waitForFunction(opacity => getComputedStyle(document.querySelector("[data-scroll-rail]")).opacity === opacity, opacity);
    assert.equal(await page.locator(".scroll-cue").count(), 0);
    await page.waitForTimeout(1200);
    assert.equal(await lit(), false, "the lamp came on by itself");
    await rail("0");

    const bio = await page.locator("#about").evaluate(el => el.getBoundingClientRect().top + scrollY);
    await jump(page, bio);
    await rail("1");
    await rail("0");
    await page.waitForTimeout(1200);
    assert.equal(await lit(), true, "the lamp never came on");
    await page.keyboard.press("Tab");
    await rail("1");

    // Part of the way up it stays on. At the very top it fades, and does not flicker on its way.
    await jump(page, 40);
    await page.waitForTimeout(700);
    assert.equal(await lit(), true, "the lamp went off before the top");
    const fade = await page.evaluate(async () => {
      const halo = document.querySelector(".spot-halo");
      const seen = [];
      scrollTo({ top: 0, behavior: "instant" });
      for (const start = performance.now(); performance.now() - start < 1000;) {
        await new Promise(requestAnimationFrame);
        seen.push(Number(getComputedStyle(halo).opacity));
      }
      return seen;
    });
    assert.equal(fade.at(-1), 0, "the lamp stayed on at the top");
    assert.ok(fade.some(opacity => opacity > .1 && opacity < .9), "the lamp cut out");
    assert.ok(fade.every((opacity, i) => !i || opacity <= fade[i - 1]), `the lamp flickered off: ${fade}`);
    assert.equal(await page.locator(".spot-text p").first().evaluate(el => getComputedStyle(el).opacity), "0.5");

    await jump(page, bio);
    await page.waitForTimeout(900);
    assert.equal(await lit(), true, "the lamp came on only once");
  });

  for (const options of [DESKTOP, PHONE]) test(`the bio is a step below its rule, in the rule's shadow, and its light is cool and stays below it, at ${options.viewport.width}`, async t => {
    const page = await open(t, "/about/", options);
    const bio = await page.locator("#about").evaluate(el => el.getBoundingClientRect().top + scrollY);
    const { width } = options.viewport;
    await jump(page, 40);
    await page.waitForTimeout(1500);
    const { rule, left, right } = await page.locator("#about .frame-line").evaluate(el => {
      const { top, left, right } = el.getBoundingClientRect();
      return { rule: Math.round(top), left, right };
    });
    const before = await pixels(page);
    for (const x of [left + 60, width * .35, width * .65, right - 60]) {
      const [lip, fall, floor] = [4, 16, 45].map(y => light(before(x, rule + y)));
      assert.ok(lip < fall && fall < floor && floor - lip > 12, `no shadow under the rule at ${x}: ${[lip, fall, floor]}`);
      assert.ok(light(before(x, rule - 12)) - floor > 15, `the bio is no lower than the hero at ${x}`);
    }
    for (const [name, x] of [["left", left], ["right", right - 1]]) {
      assert.ok(light(before(x, rule + 2)) < light(before(x, rule)) - 100, `the ${name} square has no shaded face`);
    }

    await jump(page, bio);
    await page.waitForTimeout(700);
    await jump(page, 40);
    await page.waitForTimeout(1500);
    const after = await pixels(page);
    for (let y = rule - 40; y < rule - 6; y++) for (let x = 0; x < width; x += 3) {
      const [a, b] = [before(x, y), after(x, y)];
      assert.ok(a.every((channel, i) => Math.abs(channel - b[i]) <= 1), `light above the rule at ${x},${y}: ${a} to ${b}`);
    }
    const [dark, beam, lamp] = [before(width / 2, rule + 45), after(width / 2, rule + 45), after(width / 2, rule)];
    assert.ok(light(beam) > light(dark), "the lamp lights nothing");
    assert.ok(beam[0] < 60, `the beam glares: ${beam}`);
    for (let y = rule + 8; y < rule + 60; y++) {
      assert.ok(light(after(width / 2, y)) >= light(after(width / 2, y + 4)) - 6, `a gap in the beam ${y - rule}px under the lamp`);
    }
    for (const colour of [beam, lamp]) assert.ok(colour[2] > colour[0], `a warm light: ${colour}`);
  });

  test("the bio's lamp lights the whole column of words, brightest under itself, and is spent before the rails and the next rule", async t => {
    const page = await open(t, "/about/", { viewport: { width: 1440, height: 1000 }, reducedMotion: "reduce" });
    const { rule, next, rail, left, right, lines } = await page.evaluate(() => {
      const box = selector => document.querySelector(selector).getBoundingClientRect();
      scrollTo({ top: box("#about .frame-line").top - 60, behavior: "instant" });
      const [rule, words] = [box("#about .frame-line"), box(".spot-text")];
      const lines = [...document.querySelectorAll(".spot-text p")].map(p => { const { top, height } = p.getBoundingClientRect(); return top + height / 2; });
      document.querySelector(".spot-text").style.visibility = "hidden";
      return { rule: rule.top, next: box("#history-page .frame-line").top, rail: rule.left, left: words.left, right: words.right, lines };
    });
    const at = await pixels(page);
    const floor = light(at(rail + 60, next - 20));
    const axis = lines.map(y => light(at(720, y)));
    assert.ok(axis.every((level, i) => level <= (axis[i - 1] ?? light(at(720, rule + 40))) + 3), `the light grows away from the lamp: ${axis}`);
    for (const y of lines) for (const x of [left, right]) assert.ok(light(at(x, y)) > floor + 3, `the words are dark at ${x},${y}`);
    for (let x = rail + 60; x < 1440 - rail - 60; x += 20) assert.ok(Math.abs(light(at(x, next - 20)) - floor) <= 1, `light reaches the next rule at ${x}`);
    for (let y = rule + 60; y < next; y += 20) assert.ok(Math.abs(light(at(rail + 60, y)) - floor) <= 1, `light reaches the rail at ${y}`);
  });

  test("only the hero's rule has no labels", async t => {
    const page = await open(t, "/about/");
    assert.equal(await page.locator(".hero .frame-label").count(), 0);
    assert.equal(await page.locator(".hero .frame-cross").count(), 2);
    assert.equal(await page.locator(".hero .frame-lamp").count(), 1);
    assert.deepEqual(await page.locator(".frame-label").allTextContents(), ["01", "bio", "02", "history", "end", `© ${new Date().getFullYear()}`]);
  });

  for (const theme of ["dark", "light"]) test(`one even floor, lower than the margins, runs from the bio to the closing rule, ${theme}`, async t => {
    const page = await open(t, "/about/", { ...DESKTOP, reducedMotion: "reduce" });
    if (theme === "light") await page.getByRole("button", { name: "Switch to light mode" }).click();
    const [from, to, left] = await page.evaluate(() => {
      const [bio, end] = ["#about .frame-line", "footer .frame-line"].map(rule => document.querySelector(rule).getBoundingClientRect());
      return [bio.top + scrollY, end.top + scrollY, bio.left];
    });
    const floor = new Set(), margin = new Set();
    for (let top = from; top < to; top += 800) {
      await jump(page, top);
      await page.waitForTimeout(150);
      const at = await pixels(page);
      const scrolled = await page.evaluate(() => scrollY);
      for (let y = Math.max(top, from + 90); y < Math.min(top + 800, to - 40); y += 20) {
        floor.add(at(left + 120, y - scrolled).join());
        margin.add(at(left / 2, y - scrolled).join());
      }
    }
    assert.equal(floor.size, 1, `the floor changes on the way down: ${[...floor]}`);
    assert.equal(margin.size, 1, `the margin changes on the way down: ${[...margin]}`);
    const [[low], [high]] = [floor, margin].map(tones => [...tones].map(tone => tone.split(",").map(Number)));
    assert.ok(light(high) - light(low) > 15, `no step: the floor is ${low}, the margin ${high}`);
    for (const tone of [low, high]) assert.ok(Math.max(...tone) - Math.min(...tone) <= 2, `a tint: ${tone}`);
  });

  test("the resume and its lamp are cool", async t => {
    const page = await open(t, "/about/", { ...DESKTOP, reducedMotion: "reduce" });
    await page.locator(".resume-drop").scrollIntoViewIfNeeded();
    await page.locator("a[download][data-open]").waitFor();
    await page.waitForTimeout(300);
    const [lamp, pool] = await page.locator(".resume-lamp, .resume-pool").evaluateAll(els => els.map(el => el.getBoundingClientRect().toJSON()).sort((a, b) => a.width - b.width));
    const at = await pixels(page);
    const sheet = at(pool.left + pool.width / 2, pool.top + pool.height / 2);
    assert.ok(light(sheet) > 200, `no sheet in the light: ${sheet}`);
    for (const [r, , b] of [sheet, at(lamp.left + 4, lamp.top + 4)]) assert.ok(b - r >= 6, `warm: ${r} red, ${b} blue`);
  });

  for (const options of [DESKTOP, { viewport: { width: 768, height: 900 } }, PHONE]) for (const theme of ["dark", "light"]) test(`the light on the resume's ground has no rim, at ${options.viewport.width}, ${theme}`, async t => {
    const page = await open(t, "/about/", { ...options, reducedMotion: "reduce" });
    if (theme === "light") await page.getByRole("button", { name: "Switch to light mode" }).click();
    await page.locator(".resume-drop").evaluate(el => el.scrollIntoView({ block: "center" }));
    await page.locator(".resume-drop.is-lit .resume-pool").waitFor();
    // Only the light, without the sheet, the dust and the box.
    await page.addStyleTag({ content: ".resume-canvas, .resume-dust, .resume-link { visibility: hidden }" });
    const { pool, box, stage, scroll } = await page.evaluate(() => {
      const at = selector => document.querySelector(selector).getBoundingClientRect().toJSON();
      return { pool: at(".resume-pool"), box: at("a[download]"), stage: at(".resume-drop"), scroll: document.documentElement.scrollWidth };
    });
    assert.equal(scroll, options.viewport.width, "the light scrolls the page sideways");
    const at = await pixels(page);
    const [x, y] = [pool.left + pool.width / 2, pool.top + pool.height / 2];
    const floor = light(at(x, box.bottom + 20));
    // Over a patch, as one shade of a channel is a visible part of so faint a light.
    const patch = [-4, -2, 0, 2, 4].flatMap(i => [-4, -2, 0, 2, 4].map(j => [i, j]));
    const lit = (dx, dy) => patch.reduce((sum, [i, j]) => sum + Math.abs(light(at(x + dx + i, y + dy + j)) - floor), 0) / patch.length;

    const peak = lit(0, 0);
    assert.ok(peak >= (options.hasTouch ? 15 : 40) && peak <= 70, `the ground is lit by ${peak}`);
    const down = Array.from({ length: Math.floor(box.top - y) - 4 }, (_, i) => lit(0, i));
    const across = Array.from({ length: Math.floor(Math.min(pool.width, stage.width) / 2) - 4 }, (_, i) => lit(i, 0));
    for (const [way, levels] of [["down", down], ["across", across]]) for (let i = 6; i < levels.length; i++) {
      // Within 6px it never drops by more than about 4 shades of 255.
      const step = levels[i - 6] - levels[i];
      assert.ok(step >= -4 && step <= 12, `a rim ${way}, ${i}px out: ${levels}`);
    }
    // A round light on the ground, seen from low down: wider than it is tall, but not a stage's flat disc.
    const [tall, wide] = [down, across].map(levels => levels.findIndex(level => level < peak / 2));
    assert.ok(wide / tall > 2.5 && wide / tall < 5.5, `half lit ${wide}px across and ${tall}px down`);

    // It is spent before the box under it, and its own edges cut nothing off.
    assert.ok(down.at(-1) <= .1 * peak, `light reaches the box: ${down}`);
    for (let i = -.45; i <= .45; i += .05) for (const [side, inner, outer] of [
      ["top", [i * pool.width, 5 - pool.height / 2], [i * pool.width, -5 - pool.height / 2]],
      ["bottom", [i * pool.width, pool.height / 2 - 5], [i * pool.width, pool.height / 2 + 5]],
    ]) assert.ok(Math.abs(lit(...inner) - lit(...outer)) <= 4, `cut off at the ${side}, ${i}`);
    if (options.hasTouch) return;
    // The beam comes down into it without a dark gap over the ground.
    const beam = Array.from({ length: 150 }, (_, i) => lit(0, i - 150));
    assert.ok(Math.min(...beam) >= .7 * beam[0], `a gap between the beam and the ground: ${beam}`);
  });

  for (const options of [DESKTOP, PHONE]) test(`the first three entries are links to their articles, and say so in hand, at ${options.viewport.width}`, async t => {
    const page = await open(t, "/about/", { ...options, reducedMotion: "reduce" });
    const links = page.locator("#history li a");
    assert.deepEqual(await links.evaluateAll(els => els.map(el => ["href", "target", "rel"].map(name => el.getAttribute(name)))), [
      ["/work/vinskal/", null, null], ["/work/seoulwalk/", null, null], ["/work/rr-custom-homes/", null, null],
      ["https://www.metaltek.com/", "_blank", "noreferrer"], ["https://www.hoerbiger.com/", "_blank", "noreferrer"], ["https://www.deublin.com/", "_blank", "noreferrer"],
    ]);
    assert.equal(await page.locator("#history li").getByText("↗").count(), 6);

    const link = page.getByRole("link", { name: "Lead Product Designer @ R&R Custom Homes", exact: true });
    await link.scrollIntoViewIfNeeded();
    const look = () => link.evaluate(el => {
      const [title, arrow] = [".entry-title", ".entry-arrow"].map(selector => getComputedStyle(el.querySelector(selector)));
      return { rule: title.textDecorationColor, arrow: arrow.color, size: [el.offsetWidth, el.closest("li").offsetHeight] };
    });
    const rest = await look();
    await link.focus();
    await page.waitForTimeout(400);
    const held = await look();
    assert.equal(rest.rule, "rgba(0, 0, 0, 0)");
    assert.notEqual(held.rule, rest.rule);
    assert.notEqual(held.arrow, rest.arrow);
    assert.deepEqual(held.size, rest.size);

    // The whole entry takes the click, not only its name.
    const { x, y } = await page.getByText("Designed and built the website").boundingBox();
    await (options.hasTouch ? page.touchscreen.tap(x + 20, y + 10) : page.mouse.click(x + 20, y + 10));
    await page.waitForURL(origin + "/work/rr-custom-homes/");
    await page.getByRole("heading", { level: 1 }).waitFor();
  });

  for (const options of [DESKTOP, PHONE]) test(`the three companies open in a new tab from anywhere in their entry, with no veil, at ${options.viewport.width}`, async t => {
    // Without the browser's own cross-fade, an article link would bring the veil down.
    const page = await open(t, "/about/", options);
    await page.evaluate(() => { delete window.CSSViewTransitionRule; });
    await page.context().route(/^https:/, route => route.fulfill({ contentType: "text/html", body: "<title>Company</title>" }));
    for (const [name, summary, href] of [
      ["UX Development Intern @ MetalTek International", "Rebuilt the company intranet", "https://www.metaltek.com/"],
      ["IT Intern (Enterprise UX) @ HOERBIGER", "Built UI standards", "https://www.hoerbiger.com/"],
      ["IT Intern @ Deublin Company", "Designed the global HR portal", "https://www.deublin.com/"],
    ]) {
      const link = page.getByRole("link", { name, exact: true });
      // An entry never stops floating, so it can't be waited for.
      await link.evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
      assert.ok(await link.locator(".entry-arrow").isVisible(), href);
      await link.focus();
      await page.waitForFunction(href => getComputedStyle(document.querySelector(`a[href="${href}"] .entry-title`)).textDecorationColor === "rgba(255, 255, 255, 0.55)", href);
      const opened = page.waitForEvent("popup");
      const { x, y } = await page.getByText(summary).boundingBox();
      await (options.hasTouch ? page.touchscreen.tap(x + 20, y + 10) : page.mouse.click(x + 20, y + 10));
      const company = await opened;
      await company.waitForURL(href);
      await company.close();
      assert.equal(page.url(), origin + "/about/");
      assert.equal(await page.locator(".leaving").count(), 0);
    }
  });

  for (const [width, height] of [[1440, 900], [1600, 950], [740, 900], [390, 844], [320, 568]]) test(`the page closes with room around the resume's box and the face at ${width}x${height}`, async t => {
    const page = await open(t, "/about/", { viewport: { width, height }, reducedMotion: "reduce" });
    await jump(page, 1e6);
    await page.locator("a[download][data-open]").waitFor();
    await page.waitForTimeout(300);
    const { entry, lamp, sheet, box, face, rule, rails, end, scroll } = await page.evaluate(() => {
      const at = el => { const { top, bottom, left, right } = el.getBoundingClientRect(); return { top, bottom, left, right }; };
      const find = selector => at(document.querySelector(selector));
      const pool = find(".resume-pool");
      return {
        entry: at([...document.querySelectorAll("[data-track] > li p")].at(-1)),
        lamp: find(".resume-lamp"),
        // The glow is 2.2 times as tall as the ground the sheet lies on, and starts .6 of it higher.
        sheet: pool.top + (pool.bottom - pool.top) * 1.6 / 2.2,
        box: find("a[download]"), face: find(".frame-boba img"), rule: find("footer .frame-line"), rails: find(".frame-rails > span"),
        end: document.documentElement.scrollHeight - scrollY, scroll: document.documentElement.scrollWidth,
      };
    });
    assert.ok(box.bottom - box.top >= 52 && box.right - box.left >= 240, `the box is ${JSON.stringify(box)}`);
    assert.ok(Math.abs(box.left + box.right - face.left - face.right) < 3, "the box and the face are off one axis");
    const gaps = { entry: lamp.top - entry.bottom, sheet: box.top - sheet, box: face.top - box.bottom, face: rule.top - face.bottom, foot: end - rule.bottom };
    assert.ok(gaps.entry >= 60 && gaps.box >= 40 && gaps.face >= 40 && gaps.foot >= 40, JSON.stringify(gaps));
    assert.ok(gaps.sheet >= 20 && gaps.sheet <= 60, JSON.stringify(gaps));
    assert.ok(Math.abs(gaps.box - gaps.face) < 3, `the face is not midway from the box to the closing rule: ${JSON.stringify(gaps)}`);
    assert.ok(Math.abs(rails.bottom - rule.top) <= 1, `the rails end at ${rails.bottom}, the rule is at ${rule.top}`);
    assert.equal(scroll, width);
  });

  test("the resume's box fades in whole once the sheet lands", async t => {
    const page = await open(t, "/about/");
    const look = await page.evaluate(() => {
      const link = document.querySelector("a[download]");
      const { opacity, clipPath, pointerEvents } = getComputedStyle(link);
      window.looks = [];
      const note = () => {
        const { opacity, clipPath } = getComputedStyle(link);
        window.looks.push([Number(opacity), clipPath]);
        if (opacity !== "1") requestAnimationFrame(note);
      };
      note();
      return { opacity, clipPath, pointerEvents };
    });
    assert.deepEqual(look, { opacity: "0", clipPath: "none", pointerEvents: "none" });
    await jump(page, 1e6);
    await page.waitForFunction(() => window.looks.at(-1)[0] === 1);
    const looks = await page.evaluate(() => window.looks);
    assert.ok(looks.some(([opacity]) => opacity > .1 && opacity < .9), "it comes in at once");
    assert.ok(looks.every(([, clip]) => clip === "none"), "it is wiped in");
  });

  for (const options of [DESKTOP, PHONE]) test(`the face at the foot is a way home at ${options.viewport.width}`, async t => {
    const page = await open(t, "/about/", options);
    await jump(page, 1e6);
    const home = page.locator("footer").getByRole("link", { name: "Home", exact: true });
    assert.equal(await home.getAttribute("href"), "/");
    await page.waitForFunction(() => getComputedStyle(document.querySelector(".frame-boba")).scale === "1");
    const { width, height } = await home.boundingBox();
    assert.ok(width >= 64 && height >= 64, `the target is ${width} by ${height}`);
    if (options.hasTouch) await home.tap();
    else {
      const tilt = () => home.locator("img").evaluate(img => getComputedStyle(img).transform);
      assert.equal(await tilt(), "none");
      await home.hover();
      await page.waitForTimeout(600);
      const [a, b] = (await tilt()).match(/-?[\d.]+/g).map(Number);
      assert.ok(Math.abs(Math.hypot(a, b) - 1.08) < .001 && Math.abs(Math.atan2(b, a) * 180 / Math.PI + 7) < .1, `in hand it is ${await tilt()}`);
      await home.click();
    }
    await page.waitForURL(origin + "/");
  });

  for (const width of [390, 320, 740]) test(`the bio's links close its frame at ${width}`, async t => {
    const page = await open(t, "/about/", { ...PHONE, viewport: { width, height: 844 } });
    const { bar, rails, rule, cells, borders, scroll } = await page.evaluate(() => {
      const box = selector => document.querySelector(selector).getBoundingClientRect().toJSON();
      const style = getComputedStyle(document.querySelector(".bio-links"));
      return {
        bar: box(".bio-links"),
        rails: [box(".frame-rails > span:first-child").left, box(".frame-rails > span:last-child").right],
        rule: box("#history-page .frame-line").top,
        cells: [...document.querySelectorAll(".bio-links a")].map(el => el.getBoundingClientRect().height),
        borders: [style.borderTopWidth, style.borderRightWidth, style.borderBottomWidth, style.borderLeftWidth],
        scroll: document.documentElement.scrollWidth,
      };
    });
    assert.ok(Math.abs(bar.left - rails[0]) < 1 && Math.abs(bar.right - rails[1]) < 1, `the bar runs ${bar.left} to ${bar.right}, the rails are at ${rails}`);
    assert.ok(Math.abs(bar.bottom - rule) < 1, `the bar ends at ${bar.bottom}, the rule is at ${rule}`);
    assert.deepEqual(borders, ["1px", "0px", "0px", "0px"]);
    assert.ok(cells.every(height => height >= 44), `cells ${cells}`);
    assert.equal(scroll, width);
  });

  test("the bio's links lead with their marks, and in hand only the arrow moves, as on the resume", async t => {
    const page = await open(t, "/about/", { ...DESKTOP, reducedMotion: "reduce" });
    for (const [name, selector] of [["LinkedIn", ".bio-links li:first-child a"], ["GitHub", ".bio-links li:last-child a"], ["Resume", ".resume-link"]]) {
      const link = page.locator(selector);
      const look = () => link.evaluate(link => {
        const { left, right } = link.getBoundingClientRect();
        const arrow = link.querySelector(":scope > span:last-child");
        const mark = link.querySelector("svg");
        const text = document.createTreeWalker(link, NodeFilter.SHOW_TEXT).nextNode();
        const range = document.createRange();
        range.selectNodeContents(text);
        const words = range.getBoundingClientRect();
        const place = box => [box.left - left, box.top - link.getBoundingClientRect().top, box.width, box.height];
        return {
          name: text.data.trim(),
          size: getComputedStyle(text.parentElement).fontSize,
          words: place(words),
          mark: mark && place(mark.getBoundingClientRect()),
          arrow: [arrow.textContent, getComputedStyle(arrow).fontSize, getComputedStyle(arrow).translate],
          gap: right - arrow.getBoundingClientRect().right - parseFloat(getComputedStyle(link).paddingRight) - parseFloat(getComputedStyle(link).borderRightWidth),
        };
      });
      await page.mouse.move(0, 0);
      const rest = await look();
      assert.deepEqual([rest.name, rest.size, rest.arrow], [name, "12px", ["↗", "14px", "none"]]);
      assert.ok(Math.abs(rest.gap) < 1, `${name}'s arrow is ${rest.gap} off the right`);
      if (name === "Resume") assert.equal(rest.mark, null);
      else {
        const [x, y, width, height] = rest.mark;
        assert.deepEqual([width, height], [14, 14]);
        assert.ok(x + width < rest.words[0], `${name}'s mark ends at ${x + width}, its words start at ${rest.words[0]}`);
        assert.ok(Math.abs(y + height / 2 - rest.words[1] - rest.words[3] / 2) <= 1, `${name}'s mark is off its words' middle`);
      }
      await link.hover();
      await page.waitForFunction(selector => getComputedStyle(document.querySelector(selector + " > span:last-child")).translate === "2px -2px", selector);
      const held = await look();
      assert.deepEqual([held.words, held.mark, held.size, held.arrow[1]], [rest.words, rest.mark, "12px", "14px"], name);
    }
  });

  test("the bio is already lit on a deep link, under reduced motion and without scripts", async t => {
    for (const [path, options] of [["/about/#about", {}], ["/about/#enterprise", {}], ["/about/", { reducedMotion: "reduce" }], ["/about/", { javaScriptEnabled: false }]]) {
      const page = await browser.newPage({ ...DESKTOP, ...options });
      t.after(() => page.close());
      await page.goto(origin + path);
      await page.waitForTimeout(1800);
      const opacities = await page.locator(".spot-halo, .spot-beam, .spot-filament, .spot-text p").evaluateAll(els => els.map(el => getComputedStyle(el).opacity));
      assert.ok(opacities.length > 3 && opacities.every(opacity => opacity === "1"), `${path} ${JSON.stringify(options)}: ${opacities}`);
    }
  });

  for (const width of [390, 320]) test(`the timeline runs down the frame's left rail from the square over 02 at ${width}`, async t => {
    const page = await open(t, "/about/", { ...PHONE, viewport: { width, height: 844 } });
    const { rail, square, spine, centres, right } = await page.evaluate(() => {
      const box = el => el.getBoundingClientRect();
      const middle = el => box(el).left + box(el).width / 2;
      return {
        rail: middle(document.querySelector(".frame-rails > span")),
        square: box(document.querySelector("#history-page .frame-line")).top,
        spine: box(document.querySelector("[data-track] > span")).top,
        centres: [...document.querySelectorAll("[data-track] > span, [data-track] > li > span, .resume-lamp")].map(middle),
        right: document.documentElement.scrollWidth,
      };
    });
    assert.ok(centres.length > 3 && centres.every(x => Math.abs(x - rail) < .6), `the rail is at ${rail}, the timeline at ${centres}`);
    assert.ok(Math.abs(spine - square) < 1, `the spine starts at ${spine}, the square is at ${square}`);
    assert.equal(right, width);
  });

  for (const width of [768, 1280, 1440]) test(`the timeline runs down the middle from the hollow square over it at ${width}`, async t => {
    const page = await open(t, "/about/", { viewport: { width, height: 900 }, reducedMotion: "reduce" });
    const rule = await page.locator("#history-page .frame-line").evaluate(el => el.getBoundingClientRect().top + scrollY);
    // Far enough down that the light has left the square.
    await jump(page, rule - 300);
    await page.waitForTimeout(300);
    const { square, line, spine, centres } = await page.evaluate(() => {
      const box = el => el.getBoundingClientRect();
      const middle = el => box(el).left + box(el).width / 2;
      return {
        square: box(document.querySelector("#history-page .frame-hollow")).toJSON(),
        line: box(document.querySelector("#history-page .frame-line")).top,
        spine: box(document.querySelector("[data-track] > span")).top,
        centres: [...document.querySelectorAll("[data-track] > span, [data-track] > li > span, .resume-lamp")].map(middle),
      };
    });
    const [x, y] = [square.left + square.width / 2, square.top + square.height / 2];
    assert.ok(centres.length > 3 && centres.every(centre => Math.abs(centre - x) < .6), `the square is at ${x}, the timeline at ${centres}`);
    assert.ok(Math.abs(spine - line) <= 1, `the spine starts at ${spine}, the rule is at ${line}`);
    // The lit spine leaves from under the square, and doesn't cut through it.
    const at = await pixels(page);
    const across = y => [-2, 0, 2].map(dx => light(at(Math.floor(x) + dx, Math.floor(y))));
    const [left, middle, right] = across(square.bottom + 2);
    assert.ok(middle > left + 200 && middle > right + 200, `under the square the spine is ${middle}, beside it ${left} and ${right}`);
    for (const row of [y - 1, y, y + 1]) assert.equal(new Set(across(row)).size, 1, `the square is cut at ${row}: ${across(row)}`);
  });
});

describe("An article edited in the Console", { concurrency: 3 }, () => {
  /** Opens a page beside a Worker that has `text` as Corp's summary and lead. A build without the Worker's address looks for it on `process`. */
  async function edited(t, path, text, unwritten) {
    const page = await browser.newPage(DESKTOP);
    page.setDefaultTimeout(8000);
    t.after(() => page.close());
    const worker = { text, held: [], hold: false };
    await page.addInitScript(() => { window.process = { env: { NEXT_PUBLIC_SITE_ADMIN_API_URL: "https://api.site.test" } }; });
    const headers = { "Access-Control-Allow-Origin": "*" };
    await page.route("**/locks", route => route.fulfill({ headers, json: {
      updatedAt: "2026-12-28T00:00:00.000Z", hasPasskeys: false, order: { home: [], work: [] },
      routes: { "project:corp": { locked: false, note: "", unwritten } },
    } }));
    await page.route("**/content", async route => {
      const json = {
        updatedAt: "2026-12-28T00:00:00.000Z", games: [], playlistsConfig: { pinned: [], hidden: [], order: [] },
        articles: { corp: { ...articles.corp, title: "Corp, edited", summary: worker.text, lead: worker.text,
          frames: [{ ...articles.corp.frames[0], paragraphs: [worker.text, worker.text] }] } },
      };
      if (worker.hold) await new Promise(release => worker.held.push(release));
      await route.fulfill({ headers, json });
    });
    await page.goto(origin + path);
    return { page, worker };
  }
  /** Goes to another tab, or comes back from it. */
  const show = (page, visible) => page.evaluate(visible => {
    Object.defineProperty(document, "hidden", { configurable: true, value: !visible });
    document.dispatchEvent(new Event("visibilitychange"));
  }, visible);

  for (const unwritten of [true, false]) test(`/work/corp/ shows the edit, and the next one on return, ${unwritten ? "with only its pictures" : "written up"}`, async t => {
    const { page, worker } = await edited(t, "/work/corp/", "First edit.", unwritten);
    // Written up, Corp opens with its lead and has no summary.
    const text = page.locator(unwritten ? ".unwritten-summary" : ".article-lead");
    await text.getByText("First edit.", { exact: true }).waitFor();
    assert.equal(await page.getByRole("heading", { level: 1 }).innerText(), "Corp, edited");
    assert.equal(await page.locator("article.unwritten").count(), unwritten ? 1 : 0);

    worker.text = "Second edit.";
    await show(page, false);
    await page.waitForTimeout(300);
    assert.equal(await text.innerText(), "First edit.");
    await show(page, true);
    await text.getByText("Second edit.", { exact: true }).waitFor();
    if (!unwritten) {
      const chapters = page.locator("section.chapter");
      assert.deepEqual(await chapters.first().locator("p").allTextContents(), ["Second edit.", "Second edit."]);
      assert.equal(await chapters.nth(5).locator("figcaption").textContent(), articles.corp.frames[5].caption);
    }
  });

  test("a visible window refreshes on focus and keeps its last edit through an offline read", async t => {
    const { page, worker } = await edited(t, "/work/corp/", "First edit.", true);
    const summary = page.locator(".unwritten-summary");
    await summary.getByText("First edit.", { exact: true }).waitFor();
    const focus = () => page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await page.route("**/content", route => route.abort("internetdisconnected"), { times: 1 });
    const failed = page.waitForEvent("requestfailed", req => req.url().endsWith("/content"));
    await focus();
    await failed;
    assert.equal(await summary.innerText(), "First edit.");
    worker.text = "Back online.";
    await focus();
    await summary.getByText("Back online.", { exact: true }).waitFor();
  });

  test("a slow answer doesn't undo a newer one", async t => {
    const { page, worker } = await edited(t, "/work/corp/", "First edit.", true);
    const summary = page.locator(".unwritten-summary");
    await summary.getByText("First edit.", { exact: true }).waitFor();
    Object.assign(worker, { hold: true, text: "Second edit." });
    await show(page, true);
    while (!worker.held.length) await page.waitForTimeout(20);
    Object.assign(worker, { hold: false, text: "Third edit." });
    await show(page, true);
    await summary.getByText("Third edit.", { exact: true }).waitFor();
    const late = page.waitForResponse("**/content");
    worker.held[0]();
    await (await late).finished();
    await page.waitForTimeout(200);
    assert.equal(await summary.innerText(), "Third edit.");
  });

  test("/work/ shows the same title and summary, and the next ones on return", async t => {
    const { page, worker } = await edited(t, "/work/", "First edit.", true);
    const row = page.locator(".specimens li").filter({ has: page.locator('a[href="/work/corp/"]') });
    const shows = async summary => {
      await row.locator(".specimen-caption").getByText(summary, { exact: true }).waitFor({ state: "attached" });
      assert.equal(await row.locator(".specimen-label .sr-only").textContent(), summary);
      assert.equal((await row.locator(".specimen-title").innerText()).trim(), "Corp, edited");
    };
    await shows("First edit.");
    worker.text = "Second edit.";
    await show(page, true);
    await shows("Second edit.");
  });
});

describe("A locked page", { concurrency: 3 }, () => {
  const adminOrigin = "https://admin.site.test";
  const LOCKED = "This article is locked or unwritten for now.";
  /** Opens a page that the Worker has locked. `links` are what the Console has saved for its article, if anything. */
  async function locked(t, path, { note = "", links, remote = true, options = DESKTOP } = {}) {
    const page = await browser.newPage(options);
    page.setDefaultTimeout(8000);
    t.after(() => page.close());
    await page.addInitScript(() => { window.process = { env: { NEXT_PUBLIC_SITE_ADMIN_API_URL: "https://api.site.test" } }; });
    const headers = { "Access-Control-Allow-Origin": origin, "Access-Control-Allow-Credentials": "true" };
    const slug = path.match(/^\/work\/(.+)\/$/)?.[1];
    await page.route("https://api.site.test/**", route => route.fulfill({ headers, json: {
      "/locks": {
        updatedAt: "2026-12-28T00:00:00.000Z", hasPasskeys: false, order: { home: [], work: [] }, ...(remote && { adminOrigin }),
        routes: { [slug ? "project:" + slug : path.slice(1, -1)]: { locked: true, note } },
      },
      "/auth/session": { authenticated: false },
      "/admin/session": { authenticated: false },
      "/content": {
        updatedAt: null, games: [], playlistsConfig: { pinned: [], hidden: [], order: [] },
        articles: links ? { [slug]: { ...articles[slug], links } } : {},
      },
    }[new URL(route.request().url()).pathname] }));
    const content = slug && page.waitForResponse("**/content");
    await page.goto(origin + path);
    const door = page.locator("[data-door] section");
    await door.getByText("Locked", { exact: true }).waitFor();
    await content;
    return { page, door, headers };
  }
  /** Each link in the card: its words, where it goes and whether it opens a tab. */
  const shown = door => door.getByRole("link").evaluateAll(all => all.map(a => [a.textContent, a.getAttribute("href"), a.target, a.rel]));
  const out = (label, href) => [label, href, "_blank", "noreferrer"];

  for (const [slug, links] of Object.entries({
    vinskal: [out("Try the demo", "https://vinskal.com/#/demo"), out("vinskal.com", "https://vinskal.com")],
    "rr-custom-homes": [out("Visit the site", "https://www.rnrcustomhomes.com")],
    "wirt-dash": [["Play Wirt Dash", "/wirt-dash/", "", ""]],
    corp: [],
  })) test(`/work/${slug}/ says so and keeps its links (${links.length}), with no way to sign in`, async t => {
    const { door } = await locked(t, `/work/${slug}/`);
    await door.getByText(LOCKED, { exact: true }).waitFor();
    assert.deepEqual(await shown(door), links);
    assert.equal(await door.locator("button, input").count(), 0);
  });

  test("a project's own note replaces the sentence", async t => {
    const { door } = await locked(t, "/work/vinskal/", { note: "Revising the case study." });
    await door.getByText("Revising the case study.", { exact: true }).waitFor();
    assert.equal(await door.getByText(LOCKED).count(), 0);
  });

  test("a saved link to / is an ordinary link, even on a long press", async t => {
    const { page, door } = await locked(t, "/work/corp/", { links: [{ label: "Start", href: "/" }], options: PHONE });
    const link = door.getByRole("link", { name: "Start" });
    await link.dispatchEvent("pointerdown", { pointerType: "touch", isPrimary: true, button: 0 });
    await page.waitForTimeout(1000);
    assert.equal(page.url(), origin + "/work/corp/");
    assert.deepEqual(await shown(door), [["Start", "/", "", ""]]);
  });

  test("a bad link override keeps the repository links, then a valid empty list clears them", async t => {
    const { page, door } = await locked(t, "/work/vinskal/", { note: "  ", links: [{ label: "Broken", href: "//example.com" }] });
    await door.getByText(LOCKED, { exact: true }).waitFor();
    assert.deepEqual(await shown(door), articles.vinskal.links.map(({ label, href }) => out(label, href)));
    await page.route("**/content", route => route.fulfill({
      headers: { "Access-Control-Allow-Origin": "*" },
      json: { updatedAt: null, games: [], playlistsConfig: { pinned: [], hidden: [], order: [] },
        articles: { vinskal: { ...articles.vinskal, links: [] } } },
    }));
    await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })));
    await door.getByRole("link").first().waitFor({ state: "detached" });
    assert.equal(await door.locator("button, input").count(), 0);
  });

  test("links saved in the Console replace the repository's, and can remove them", async t => {
    const { door } = await locked(t, "/work/vinskal/", { links: [{ label: "Watch the film", href: "https://example.com/film" }] });
    await door.getByRole("link", { name: "Watch the film" }).waitFor();
    assert.deepEqual(await shown(door), [out("Watch the film", "https://example.com/film")]);
    const { door: emptied } = await locked(t, "/work/vinskal/", { links: [] });
    await emptied.getByRole("link").first().waitFor({ state: "detached" });
    assert.equal(await emptied.locator("button, input").count(), 0);
  });

  test("/world/ still leads to the Site Console", async t => {
    const { door } = await locked(t, "/world/");
    await door.getByText("This page is locked for now.", { exact: true }).waitFor();
    assert.deepEqual(await shown(door), [out("Site Console", adminOrigin + "/admin/")]);
  });

  test("local owner controls stay beside the links until sign-in moves to another origin", async t => {
    const { page, door } = await locked(t, "/work/vinskal/", { remote: false });
    assert.equal(await door.getByRole("link").count(), 2);
    await door.getByRole("button", { name: "Owner", exact: true }).click();
    await door.getByLabel("Admin passphrase").waitFor();
    await page.route("**/locks", route => route.fulfill({
      headers: { "Access-Control-Allow-Origin": "*" },
      json: { updatedAt: "2026-12-28T01:00:00.000Z", hasPasskeys: true, adminOrigin, order: { home: [], work: [] },
        routes: { "project:vinskal": { locked: true, note: "Back soon." } } },
    }));
    await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })));
    await door.getByText("Back soon.").waitFor();
    assert.equal(await door.locator("input, button").count(), 0);
    assert.equal(await door.getByRole("link").count(), 2);
  });

  test("regaining focus during a local unlock cannot invalidate the pending sign-in", async t => {
    const { page, door, headers } = await locked(t, "/work/vinskal/", { remote: false });
    const exchange = Promise.withResolvers();
    let signedIn = false;
    await page.route("**/auth/recovery", async route => {
      if (route.request().method() === "OPTIONS") return route.fulfill({
        headers: { ...headers, "Access-Control-Allow-Headers": "content-type" }, status: 204,
      });
      await exchange.promise;
      signedIn = true;
      await route.fulfill({ headers, json: {} });
    });
    await page.route("**/admin/session", route => route.fulfill({ headers, json: signedIn
      ? { authenticated: true, method: "secret", expiresAt: "2099-01-01T00:00:00.000Z" }
      : { authenticated: false } }));
    await door.getByRole("button", { name: "Owner", exact: true }).click();
    await door.getByLabel("Admin passphrase").fill("fixture");
    const request = page.waitForRequest(r => r.url().endsWith("/auth/recovery") && r.method() === "POST");
    await door.getByRole("button", { name: "Unlock", exact: true }).click();
    await request;
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await page.waitForTimeout(200);
    exchange.resolve();
    await page.locator("article").waitFor();
  });

  const many = [{ label: "Play Fuh You Dev Tycoon", href: "/fuhdev/" }, { label: "Source", href: "https://example.com/source" },
    { label: "Watch the trailer", href: "https://example.com/film" }];
  for (const [name, options] of Object.entries({ desktop: DESKTOP, phone: PHONE, "320px phone": { ...PHONE, viewport: { width: 320, height: 568 } } }))
    test(`the links stay inside the card on a ${name}, beside the status or under its left edge`, async t => {
      for (const [slug, links] of [["vinskal"], ["nightline-90"], ["fuhdev"], ["vinskal", many], ["vinskal", [{ label: "x".repeat(80), href: "/" }]]]) {
        const { page, door } = await locked(t, `/work/${slug}/`, { links, options });
        if (links) await door.getByRole("link", { name: links.at(-1).label }).waitFor();
        await page.evaluate(() => document.fonts.ready);
        const { card, status, text, width, scroll } = await door.evaluate(card => {
          const box = el => { const { left, right, top, bottom } = el.getBoundingClientRect(); return { left, right, top, bottom, middle: (top + bottom) / 2 }; };
          return { card: box(card), status: box(card.querySelector("[role=status]")), width: innerWidth, scroll: document.documentElement.scrollWidth,
            text: [...card.querySelectorAll("a")].map(a => ({ ...box(a), clipped: a.scrollWidth > a.clientWidth })) };
        });
        assert.equal(scroll, width);
        assert.ok(card.right - card.left <= 400);
        for (const link of text) assert.ok(!link.clipped && link.left >= card.left + 16 && link.right <= card.right - 16 && link.bottom < card.bottom, JSON.stringify({ slug, link, card }));
        const beside = Math.abs(text[0].middle - status.middle) < 1;
        // A link's padding is 8px, so its words line up with the status.
        if (!beside) assert.ok(Math.abs(text[0].left + 8 - status.left) < 1 && text[0].top >= status.bottom, slug);
        if (slug === "vinskal" && !links && width >= 390) assert.ok(beside && text.every(link => link.middle === text[0].middle));
      }
    });
});

// A phone sends a tap's click some time after the finger lifts, and calls a short drag a tap.
for (const path of ["/", "/about/"]) test(`a click that comes late after a drag on the rail of ${path} goes nowhere`, async t => {
  const page = await open(t, path);
  const rail = page.locator("[data-scroll-rail]");
  const top = rail.getByRole("button").first();
  const { x, y, width, height } = await rail.boundingBox();
  await page.mouse.move(x + width / 2, y);
  await page.mouse.down();
  await page.mouse.move(x + width / 2, y + height, { steps: 10 });
  await page.mouse.up();
  await pillAt(page, 1);
  await top.dispatchEvent("click", { detail: 1 });
  await page.waitForTimeout(700);
  await pillAt(page, 1);
  await top.press("Enter");
  await pillAt(page, 0);
});
