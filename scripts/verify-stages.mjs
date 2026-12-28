// Check the /work/ stages the way they are used, on every size of screen. Run after next build:
//
//   node scripts/verify-stages.mjs [--shots <folder>]
//
// With a pointer: each of the eleven projects, its device whole on the stage, its film running, the rooms' links
// bare and readable on the pixels behind them, no seam along an edge, a fast sweep down the list and back,
// the wheel over both halves, the category menu and the keyboard. By touch: every card, whole and still.
// `--shots` saves 2x pictures of it all to a folder, and checks nothing.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { launchChrome } from "./launch-chrome.mjs";
import { serve } from "./serve-export.mjs";

const slugs = ["vinskal", "corp", "ridu-station", "thorddd", "rr-custom-homes", "thock-co", "seoulwalk", "cyberworlds", "nightline-90", "wirt-dash", "kslop"];
const showcases = ["vinskal"];
const devices = [...slugs.slice(1, 7), "kslop"];
const stills = ["thorddd"];
const views = [
  [1920, 1080], [1440, 900], [1120, 820], [960, 780],
  [1024, 768, true], [820, 1180, true], [430, 932, true], [390, 844, true],
];
/** AA for text this size. */
const READABLE = 4.5;

const shots = process.argv.includes("--shots") && resolve(process.argv[process.argv.indexOf("--shots") + 1]);
if (shots) mkdirSync(shots, { recursive: true });
const server = await serve(resolve(import.meta.dirname, "../out"));
const origin = `http://127.0.0.1:${server.address().port}`;
let browser;
const contrast = {};
const pacing = {};

/** The lowest contrast between any of the inks and any pixel of the picture. Inks may be see-through. */
const lowest = (page, png, inks) => page.evaluate(async ([png, inks]) => {
  const image = new Image();
  image.src = `data:image/png;base64,${png}`;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = image.width;
  canvas.height = image.height;
  const context = canvas.getContext("2d");
  context.drawImage(image, 0, 0);
  const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
  const linear = Array.from({ length: 256 }, (_, i) => (i / 255 <= 0.04045 ? i / 255 / 12.92 : ((i / 255 + 0.055) / 1.055) ** 2.4));
  const light = (r, g, b) => 0.2126 * linear[Math.round(r)] + 0.7152 * linear[Math.round(g)] + 0.0722 * linear[Math.round(b)];
  let low = Infinity;
  for (const ink of inks) {
    const [r, g, b, a = 1] = ink.match(/[\d.]+/g).map(Number);
    for (let i = 0; i < data.length; i += 4) {
      const under = light(data[i], data[i + 1], data[i + 2]);
      const over = light(data[i] + (r - data[i]) * a, data[i + 1] + (g - data[i + 1]) * a, data[i + 2] + (b - data[i + 2]) * a);
      low = Math.min(low, (Math.max(under, over) + 0.05) / (Math.min(under, over) + 0.05));
    }
  }
  return low;
}, [png.toString("base64"), inks]);

async function open([width, height, touch = false], scale = 1) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale, isMobile: touch, hasTouch: touch });
  page.setDefaultTimeout(12000);
  const errors = [];
  page.on("console", (message) => message.type() === "error" && errors.push(message.text()));
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("response", (response) => response.status() >= 400 && errors.push(`${response.status()} ${response.url()}`));
  await page.addInitScript(() => {
    window.shift = 0;
    new PerformanceObserver((list) => { for (const entry of list.getEntries()) window.shift += entry.value; }).observe({ type: "layout-shift", buffered: true });
  });
  await page.goto(`${origin}/work/`);
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].map((image) => image.decode()));
    // A font that comes late has moved the links a little by now. From here on nothing may
    window.shift = 0;
  });
  await page.waitForTimeout(900);
  return { page, errors };
}

/** The rooms' links are words on the page and nothing else: no fill, blur, shadow or corner on them or around them. */
async function bare(page, at) {
  const links = await page.locator(".paper-nav nav a").evaluateAll((all) => all.map((link) => {
    const dressed = [];
    for (let el = link; !el.matches(".paper-page"); el = el.parentElement) {
      const { backgroundColor, backgroundImage, backdropFilter, boxShadow, borderRadius, borderTopWidth } = getComputedStyle(el);
      if ([backgroundColor, backgroundImage, backdropFilter, boxShadow, borderRadius, borderTopWidth].join() !== "rgba(0, 0, 0, 0),none,none,none,0px,0px") dressed.push(el.tagName);
    }
    const { x, y, width, height } = link.getBoundingClientRect();
    return { name: link.textContent, dressed, hit: document.elementFromPoint(x + width / 2, y + height / 2) === link };
  }));
  assert.deepEqual(links, ["work", "about", "world", "links"].map((name) => ({ name, dressed: [], hit: true })), at);
}

/** Reads the links against what is really behind them. A film is read at six moments. */
async function readable(page, slug, at) {
  const nav = page.locator(".paper-nav nav");
  const { x, y, width, height } = await nav.boundingBox();
  const inks = await nav.locator("li > *").evaluateAll((all) => [...new Set(all.filter((el) => el.matches("a")).map((el) => getComputedStyle(el).color))]);
  const film = page.locator("li[data-active=true] video");
  const moments = !slug || stills.includes(slug) ? [null] : [0, 0.17, 0.34, 0.5, 0.67, 0.84];
  await nav.evaluate((el) => { el.style.visibility = "hidden"; });
  // This server sends a film whole, and Chrome moves about only in one that it can ask for in parts, or has to itself
  if (moments[0] !== null) await film.evaluate(async (video) => {
    video.src = URL.createObjectURL(await (await fetch(video.src)).blob());
    await new Promise((done) => { video.onloadedmetadata = done; });
  });
  let low = Infinity;
  for (const moment of moments) {
    if (moment !== null) await film.evaluate((video, moment) => new Promise((done) => {
      video.pause();
      video.style.opacity = 1;
      video.onseeked = () => requestAnimationFrame(() => requestAnimationFrame(done));
      video.currentTime = moment * video.duration + 0.02;
    }), moment);
    if (moment) assert.ok(await film.evaluate((video) => video.currentTime) > 0.1, `${at}: the film did not move`);
    low = Math.min(low, await lowest(page, await page.screenshot({ clip: { x, y, width, height } }), inks));
  }
  await nav.evaluate((el) => { el.style.visibility = ""; });
  if (moments[0] !== null) await film.evaluate((video) => { video.style.opacity = ""; });
  assert.ok(low >= READABLE, `${at}: the rooms read at ${low.toFixed(2)}`);
  return low;
}

/** The laptops in a showcase are all on the stage, and the film they are in reaches both sides of it. */
async function filled(cover, at) {
  const out = await cover.evaluate((cover) => {
    const stage = cover.getBoundingClientRect();
    const film = cover.querySelector(".stage-showcase");
    const { left, top, right, bottom, width } = film.getBoundingClientRect();
    const [across, down] = ["--across", "--down"].map((name) => width * (1 - getComputedStyle(film).getPropertyValue(name)) / 2);
    return {
      clear: Math.min(left + across - stage.left, top + down - stage.top, stage.right - right + across, stage.bottom - bottom + down),
      over: Math.min(stage.left - left, right - stage.right),
    };
  });
  assert.ok(out.clear >= 4, `${at}: the laptops come within ${out.clear.toFixed(1)}px of the stage's edge`);
  assert.ok(out.over >= 0, `${at}: the film stops ${-out.over.toFixed(1)}px short of a side`);
}

/** The still under a showcase is its film's first frame, so nothing changes as one takes over from the other. It ends in the stage's own black, above and below. */
async function matched(page, cover, at) {
  const film = cover.locator("video");
  const shown = [];
  for (const opacity of [0, 1]) {
    await film.evaluate((video, opacity) => new Promise((done) => {
      video.pause();
      Object.assign(video.style, { transition: "none", opacity });
      video.onseeked = () => requestAnimationFrame(() => requestAnimationFrame(done));
      video.currentTime = 0;
    }), opacity);
    shown.push((await cover.screenshot()).toString("base64"));
  }
  await film.evaluate((video) => video.removeAttribute("style"));
  const [apart, rim] = await cover.evaluate(async (cover, shown) => {
    // Small enough that it is the colours that count, and not how each of them was scaled
    const read = (source, size) => {
      const context = Object.assign(document.createElement("canvas"), { width: size, height: size }).getContext("2d");
      context.imageSmoothingQuality = "high";
      context.drawImage(source, 0, 0, size, size);
      return context.getImageData(0, 0, size, size).data;
    };
    const [still, first] = await Promise.all(shown.map(async (png) => {
      const image = new Image();
      image.src = `data:image/png;base64,${png}`;
      await image.decode();
      return read(image, 60);
    }));
    const picture = read(cover.querySelector(".stage-showcase img"), 60);
    const black = [...getComputedStyle(cover).backgroundColor.match(/\d+/g).map(Number), 255];
    const row = 60 * 4;
    return [
      still.reduce((sum, value, i) => sum + Math.abs(value - first[i]), 0) / still.length,
      [...picture.slice(0, row), ...picture.slice(-row)].reduce((most, value, i) => Math.max(most, Math.abs(value - black[i % 4])), 0),
    ];
  }, shown);
  assert.ok(apart < 2, `${at}: the film starts ${apart.toFixed(2)} levels off its still`);
  assert.ok(rim <= 3, `${at}: the still ends ${rim} levels off the stage`);
}

/** A device, its shadow aside, is all on the stage, and so is its film. */
async function whole(cover, at) {
  const out = await cover.evaluate((cover) => {
    const stage = cover.getBoundingClientRect();
    const image = cover.querySelector(".stage-device img");
    const canvas = document.createElement("canvas");
    canvas.width = 400;
    canvas.height = Math.round(400 * image.naturalHeight / image.naturalWidth);
    const context = canvas.getContext("2d", { willReadFrequently: true });
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
    const box = [1, 1, 0, 0];
    for (let y = 0; y < canvas.height; y++) for (let x = 0; x < canvas.width; x++) {
      if (data[4 * (y * canvas.width + x) + 3] < 250) continue;
      box[0] = Math.min(box[0], x / canvas.width);
      box[1] = Math.min(box[1], y / canvas.height);
      box[2] = Math.max(box[2], (x + 1) / canvas.width);
      box[3] = Math.max(box[3], (y + 1) / canvas.height);
    }
    const rect = image.getBoundingClientRect();
    const device = [rect.left + box[0] * rect.width, rect.top + box[1] * rect.height, rect.left + box[2] * rect.width, rect.top + box[3] * rect.height];
    const screen = cover.querySelector(".stage-screen")?.getBoundingClientRect();
    const slack = (l, t, r, b, [L, T, R, B]) => Math.min(l - L, t - T, R - r, B - b);
    return {
      stage: slack(...device, [stage.left, stage.top, stage.right, stage.bottom]),
      screen: screen ? slack(screen.left, screen.top, screen.right, screen.bottom, device) : 1,
      share: (device[2] - device[0]) / stage.width,
    };
  });
  assert.ok(out.stage >= 4, `${at}: the device comes within ${out.stage.toFixed(1)}px of the stage's edge`);
  assert.ok(out.screen >= 0, `${at}: the film runs ${out.screen.toFixed(1)}px off its device`);
  return out.share;
}

/**
 * No edge of the stage has a line of its own: the outer row or column steps no further from its neighbour than the picture does just inside.
 * What moves through a game can end on an edge too, but a seam is there at every moment.
 */
async function seamless(page, cover, moments, at) {
  const { x, y, width, height } = await cover.boundingBox();
  const clip = { x: Math.ceil(x), y: Math.max(0, Math.ceil(y)), width: Math.floor(width) - 1, height: Math.floor(height) };
  const measure = async () => page.evaluate(async (png) => {
    const image = new Image();
    image.src = `data:image/png;base64,${png}`;
    await image.decode();
    const canvas = document.createElement("canvas");
    const { width, height } = Object.assign(canvas, { width: image.width, height: image.height });
    const context = canvas.getContext("2d");
    context.drawImage(image, 0, 0);
    const apart = (a, b) => a.reduce((sum, value, i) => sum + Math.abs(value - b[i]), 0) / a.length;
    const edges = {
      top: (i) => [0, i, width, 1], bottom: (i) => [0, height - 1 - i, width, 1],
      left: (i) => [i, 0, 1, height], right: (i) => [width - 1 - i, 0, 1, height],
    };
    return Object.fromEntries(Object.entries(edges).map(([edge, at]) => {
      const [first, ...inside] = [0, 2, 4, 6].map((i) => context.getImageData(...at(i)).data);
      return [edge, apart(first, inside[0]) - Math.max(apart(inside[0], inside[1]), apart(inside[1], inside[2]))];
    }));
  }, (await page.screenshot({ clip })).toString("base64"));
  const seen = [await measure()];
  while (seen.length < moments) {
    await page.waitForTimeout(350);
    seen.push(await measure());
  }
  for (const edge of ["top", "bottom", "left", "right"]) {
    const step = Math.min(...seen.map((steps) => steps[edge]));
    assert.ok(step < 5, `${at}: a seam of ${step.toFixed(1)} along the ${edge}`);
  }
}

const flat = (page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
const row = (page, slug) => page.locator(`.specimen-label[href="/work/${slug}/"]`);
const up = (page, slug) => page.waitForFunction((slug) => {
  const piled = document.querySelectorAll(".specimen-preview[data-up=true]");
  return piled.length === 1 && piled[0].getAttribute("href") === `/work/${slug}/`;
}, slug);

async function pointer(view) {
  const size = view.join("x");
  const { page, errors } = await open(view);
  const stage = await page.locator("[data-active=true] .specimen-preview").boundingBox();
  assert.deepEqual([stage.y, stage.height, Math.round(stage.x + stage.width)], [0, view[1], view[0]], `${size}: the stage is the right side, edge to edge`);

  for (const slug of slugs) {
    const at = `${size} ${slug}`;
    const li = page.locator("li", { has: row(page, slug) });
    const cover = li.locator(".project-cover");
    await row(page, slug).hover();
    await up(page, slug);
    if (!stills.includes(slug)) await page.waitForFunction(() => {
      const film = document.querySelector("li[data-active=true] video");
      return film.currentTime > 0.1 && getComputedStyle(film).opacity === "1";
    });
    await page.waitForTimeout(450);
    const tone = await li.getAttribute("data-stage-tone");
    const ink = await page.locator(".paper-nav nav a").evaluateAll((all) => all.map((link) => getComputedStyle(link).color));
    assert.deepEqual([...new Set(ink)], tone === "dark" ? ["rgb(244, 243, 239)", "rgba(244, 243, 239, 0.74)"] : ["rgb(20, 20, 19)", "rgb(74, 74, 69)"], at);
    await bare(page, at);
    if (devices.includes(slug)) await whole(cover, at);
    if (showcases.includes(slug)) await filled(cover, at);
    await seamless(page, cover, devices.includes(slug) ? 1 : 3, at);
    (contrast[slug] ??= {})[size] = await readable(page, slug, at);
    if (showcases.includes(slug)) await matched(page, cover, at);
    assert.equal(await flat(page), 0, at);
  }
  assert.deepEqual(errors, [], size);
  await page.close();
}

/** Down all ten rows and back, faster than anyone reads them, with every frame timed. */
async function sweep(view) {
  const size = view.join("x");
  const { page, errors } = await open(view);
  const list = page.locator(".specimens");
  const boxes = await page.locator(".specimen-label").evaluateAll((all) => all.map((el) => el.getBoundingClientRect().height));
  const reach = async (i) => {
    await list.evaluate((el, [i, tall]) => { el.scrollTop = Math.max(0, (i - 2) * tall); }, [i, boxes[i]]);
    const { x, y, height } = await page.locator(".specimen-label").nth(i).boundingBox();
    await page.mouse.move(x + 90, y + height / 2, { steps: 3 });
  };
  await page.evaluate(() => {
    window.shift = 0;
    window.frames = [];
    let last = performance.now();
    const tick = (now) => {
      window.frames.push(now - last);
      last = now;
      window.timer = requestAnimationFrame(tick);
    };
    window.timer = requestAnimationFrame(tick);
  });
  for (const i of [...slugs.keys(), ...[...slugs.keys()].reverse()]) {
    await reach(i);
    await page.waitForTimeout(i % 3 ? 95 : 40);
  }
  await up(page, slugs[0]);
  await page.waitForTimeout(900);
  const { frames, shift, playing, active } = await page.evaluate(() => {
    cancelAnimationFrame(window.timer);
    return {
      frames: window.frames.slice(1).sort((a, b) => a - b), shift: window.shift,
      playing: [...document.querySelectorAll("video")].filter((video) => !video.paused).map((video) => new URL(video.src).pathname),
      active: document.querySelectorAll("li[data-active=true]").length,
    };
  });
  const part = (share) => frames[Math.floor(share * (frames.length - 1))];
  pacing[size] = { frames: frames.length, p50: part(0.5), p95: part(0.95), max: frames.at(-1), over34: frames.filter((ms) => ms > 34).length };
  // The first of these is a browser's first visit, with every shader still to compile
  assert.ok(part(0.95) <= 34 && frames.at(-1) <= 120, `${size}: frames took ${part(0.95).toFixed(1)}ms at p95 and ${frames.at(-1).toFixed(1)}ms at most`);
  assert.equal(shift, 0, `${size}: the sweep moved the layout by ${shift}`);
  assert.deepEqual([playing, active], [["/stages/vinskal.mp4"], 1], `${size}: after the sweep`);

  // The wheel turns the list from either half
  const top = () => list.evaluate((el) => el.scrollTop);
  for (const x of [120, view[0] - 200]) {
    await list.evaluate((el) => { el.scrollTop = 0; });
    await page.mouse.move(x, view[1] / 2);
    for (let i = 0; i < 6; i++) await page.mouse.wheel(0, 30);
    await page.waitForFunction(() => document.querySelector(".specimens").scrollTop > 60);
    assert.ok(await top() > 60, `${size}: the wheel at ${x}`);
  }

  // The menu, then the rows, from the keyboard
  await page.mouse.move(2, 2);
  const menu = page.getByRole("button", { name: /^Category: / });
  await menu.press("ArrowDown");
  await page.keyboard.press("Escape");
  assert.equal(await menu.getAttribute("aria-expanded"), "false", size);
  await menu.click();
  await page.getByRole("menuitemradio", { name: "Experiments", exact: true }).click();
  await page.mouse.move(2, 2);
  await page.waitForFunction(() => document.querySelectorAll(".specimens li[aria-hidden=false]").length === 4);
  await page.keyboard.press("Tab");
  await up(page, "corp");
  await page.keyboard.press("ArrowDown");
  await up(page, "cyberworlds");
  await page.keyboard.press("ArrowUp");
  await up(page, "corp");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await page.waitForURL("**/work/cyberworlds/");
  assert.deepEqual(errors, [], size);
  await page.close();
}

async function touch(view) {
  const size = `${view[0]}x${view[1]} touch`;
  const { page, errors } = await open(view);
  await bare(page, size);
  (contrast.paper ??= {})[size] = await readable(page, null, size);
  assert.equal(await flat(page), 0, size);
  const covers = page.locator(".specimens .project-cover");
  assert.equal(await covers.count(), slugs.length);
  for (const [i, slug] of slugs.entries()) {
    const at = `${size} ${slug}`;
    await covers.nth(i).evaluate((el) => el.scrollIntoView({ block: "center" }));
    const { x, width, height } = await covers.nth(i).boundingBox();
    assert.ok(x >= 0 && x + width <= view[0] && Math.abs(width - height) < 1, `${at}: ${[x, width, height]}`);
    if (devices.includes(slug)) await whole(covers.nth(i), at);
    if (showcases.includes(slug)) await filled(covers.nth(i), at);
  }
  assert.equal(await page.evaluate(() => [...document.querySelectorAll("video")].filter((video) => video.src).length), 0, `${size}: no film loads`);
  assert.equal(await page.evaluate(() => window.shift), 0, size);
  assert.deepEqual(errors, [], size);
  await page.close();
}

async function still() {
  const page = await browser.newPage({ viewport: { width: 1120, height: 820 }, reducedMotion: "reduce" });
  await page.goto(`${origin}/work/`);
  for (const slug of ["ridu-station", "thock-co", "seoulwalk", "cyberworlds"]) {
    await row(page, slug).hover();
    await up(page, slug);
    assert.deepEqual(await page.evaluate(() => [document.getAnimations().length, document.querySelectorAll("video[src]").length]), [0, 0], `${slug} holds still`);
  }
  await page.close();
}

async function shoot() {
  const take = async (view, names) => {
    const { page } = await open(view, 2);
    for (const slug of names) {
      if (!view[2]) {
        await row(page, slug).hover();
        await up(page, slug);
        await page.waitForTimeout(1300);
      }
      await page.screenshot({ path: join(shots, `${view[0]}x${view[1]}-${view[2] ? "cards" : slug}.png`), fullPage: !!view[2] });
    }
    await page.close();
  };
  await Promise.all([take([1120, 820], slugs), take([1440, 900], ["vinskal", "ridu-station", "thorddd", "wirt-dash", "kslop"]), take([1920, 1080], ["vinskal", "corp", "thock-co", "seoulwalk", "cyberworlds"])]);
  await Promise.all([take([960, 780], ["vinskal", "ridu-station", "rr-custom-homes", "kslop"]), ...views.filter(([, , touch]) => touch).map((view) => take(view, ["cards"]))]);
  const { page } = await open([1440, 900], 2);
  await page.goto(`${origin}/`);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: join(shots, "home.png") });
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  await page.waitForTimeout(1500);
  await page.screenshot({ path: join(shots, "home-strip.png") });
  await page.close();
}

async function check() {
  // The sweeps are timed, so nothing else runs beside them
  for (const view of [[1440, 900], [1120, 820]]) await sweep(view);
  await Promise.all([...views.filter(([, , touch]) => !touch).map(pointer), ...views.filter(([, , touch]) => touch).map(touch), still()]);
  console.log("Lowest contrast of the rooms' links on any pixel behind them, with a film read at six moments:");
  console.table(Object.fromEntries(Object.entries(contrast).map(([slug, sizes]) => [slug, Object.fromEntries(Object.entries(sizes).map(([size, low]) => [size, Number(low.toFixed(2))]))])));
  console.log("Milliseconds between frames on a sweep of all eleven projects and back:");
  console.table(Object.fromEntries(Object.entries(pacing).map(([size, all]) => [size, Object.fromEntries(Object.entries(all).map(([key, value]) => [key, Number(value.toFixed(1))]))])));
  console.log(`${views.length} screens, ${slugs.length} projects. Bare links, whole devices, no seams, no layout shift, no errors.`);
}

try {
  browser = await launchChrome();
  if (shots) await shoot();
  else await check();
} finally {
  await Promise.all([server[Symbol.asyncDispose](), browser?.close()]);
}
