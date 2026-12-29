// Visual check for the rooms, run against the static export:
//
//   npm run build && npm run verify:horizon
//
// Serves out/, drives Chrome through the horizon's scroll and the other rooms,
// writes screenshots to .verify-shots/, and fails on any console error,
// page error or WebGL shader error. When the reference frames are present
// (HORIZON_REF_DIR, default ~/OpenBot/Shared/horizon-ref) it also scores each
// act against its frame: mean RGB distance over a grid that skips text, plus
// the centre and edge colour columns side by side.

import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { launchChrome } from "./launch-chrome.mjs";
import { serve } from "./serve-export.mjs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";

const ROOT = resolve(import.meta.dirname, "..");
const OUT = join(ROOT, "out");
const SHOTS = join(ROOT, ".verify-shots");
const AUDIT = process.env.AUDIT_DIR ?? SHOTS;
const VINSKAL = "/work/vinskal/";
const ROUTES = ["/", "/about/", "/links/", "/work/", VINSKAL];
const RETIRED = ["/room/", "/notes/"];
// Act 2's index, in order.
const ACT2_INDEX = [["01", "About & Resume", "/about/"], ["02", "World", "/world/"], ["03", "Links", "/links/"]];
const REF_DIR = process.env.HORIZON_REF_DIR ?? join(homedir(), "OpenBot", "Shared", "horizon-ref");

const problems = [];
function watch(page, label) {
  page.on("console", (msg) => {
    const text = msg.text();
    if (msg.type() === "error" || /THREE\.WebGL|GL_INVALID|WebGL: |hydration|hydrated/i.test(text)) problems.push(`${label} console.${msg.type()}: ${text}`);
  });
  page.on("response", (res) => {
    if (res.status() >= 400) problems.push(`${label} HTTP ${res.status()}: ${res.url()}`);
  });
  page.on("pageerror", (err) => problems.push(`${label} pageerror: ${err.message}`));
}

/** Where the scroll is, 0..1 through the acts, and where the picture is, read off the rail's pill. A phone hides the rail, but the pill still keeps the place. */
const places = (page) =>
  page.evaluate(() => {
    const track = document.querySelector(".acts");
    return {
      scroll: scrollY / (track.offsetHeight - track.firstElementChild.offsetHeight),
      picture: parseFloat(document.querySelector(".rail-pill").style.transform.match(/[-\d.]+(?=%)/) ?? 0) / 100,
    };
  });

/** Waits for the picture to be at p, and still, and the scroll with it unless it is `held`. Nothing here is timed, so a slow machine only takes longer. */
async function arrive(page, p, label, { within = 0.001, held = false } = {}) {
  const deadline = Date.now() + 8000;
  let at;
  let before;
  do {
    before = at;
    at = await places(page);
    const there = (held || Math.abs(at.scroll - p) < within) && Math.abs(at.picture - p) < within;
    if (there && Math.abs(at.picture - before?.picture) < 1e-5) return true;
    // At least a frame apart, or a busy machine's stall would look like rest.
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => setTimeout(done, 30))));
  } while (Date.now() < deadline);
  problems.push(`${label}: expected ${p}, scroll at ${at.scroll.toFixed(4)} and picture at ${at.picture.toFixed(4)}`);
  return false;
}

/** Drops the scroll at p, as a scrollbar would, and waits for the picture. */
async function park(page, p) {
  await page.evaluate((p) => {
    const track = document.querySelector(".acts");
    window.scrollTo({ top: p * (track.offsetHeight - track.firstElementChild.offsetHeight), behavior: "instant" });
  }, p);
  await arrive(page, await places(page).then((at) => at.scroll), `park at ${p}`);
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
}

/** The pill's box never changes. It is shaped by what is clipped off it. */
const shape = (clipPath) => {
  const [y, x] = clipPath.match(/[\d.]+(?=px)/g).map(Number);
  return { width: 7 - 2 * x, height: 14 - 2 * y };
};

/** Every frame of the picture's path and the pill's shape while something moves it. */
async function filmed(page, act) {
  await page.evaluate(() => {
    const pill = document.querySelector("[data-rail-thumb]");
    window.film = [];
    const tick = () => {
      const at = pill.parentElement.style.transform.match(/[-\d.]+(?=%)/) ?? 0;
      window.film?.push({ picture: parseFloat(at) / 100, clipPath: getComputedStyle(pill).clipPath });
      if (window.film) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await act();
  return page.evaluate(() => {
    const { film } = window;
    window.film = null;
    return film;
  });
}

const tag = (p) => `p${String(Math.round(p * 100)).padStart(3, "0")}`;

// Regions with text or the reference's cursor, as [x0, y0, x1, y1] fractions.
const MASKS = {
  ref_01_top_light: [[0, 0, 0.4, 0.2], [0.7, 0, 1, 0.07], [0.55, 0.78, 0.62, 0.87]],
  ref_02_rising_eclipse: [[0, 0, 0.4, 0.2], [0.7, 0, 1, 0.07], [0.55, 0.78, 0.62, 0.87]],
  ref_03_center_dark: [[0.3, 0.35, 0.7, 0.6], [0.55, 0.78, 0.62, 0.87]],
  ref_04_emerging_bottom: [[0.55, 0.76, 0.62, 0.87]],
  ref_05_bottom_light: [[0, 0.78, 1, 1], [0, 0, 0.15, 0.07], [0.7, 0, 1, 0.07], [0.55, 0.78, 0.62, 0.87]],
};

async function score(page, origin, ref, shot) {
  await page.setViewportSize({ width: 1460, height: 520 });
  await page.goto(`${origin}/__ref/${ref}.png`);
  const shotData = readFileSync(join(SHOTS, shot)).toString("base64");
  return page.evaluate(
    async ({ refUrl, shotData, masks }) => {
      const load = async (src) => {
        const image = new Image();
        image.src = src;
        await image.decode();
        return image;
      };
      const [a, b] = await Promise.all([load(refUrl), load(`data:image/png;base64,${shotData}`)]);
      const W = 1222, H = 762;
      const grab = (img) => { const c = document.createElement("canvas"); c.width = W; c.height = H; const g = c.getContext("2d"); g.drawImage(img, 0, 0, W, H); return g.getImageData(0, 0, W, H).data; };
      const da = grab(a), db = grab(b);
      const at = (d, x, y) => { const i = (Math.round(y * (H - 1)) * W + Math.round(x * (W - 1))) * 4; return [d[i], d[i + 1], d[i + 2]]; };
      const masked = (x, y) => masks.some(([x0, y0, x1, y1]) => x >= x0 && x <= x1 && y >= y0 && y <= y1);
      let sum = 0, n = 0, worst = 0;
      for (let gy = 0; gy <= 60; gy++) for (let gx = 0; gx <= 96; gx++) {
        const x = gx / 96, y = gy / 60;
        if (masked(x, y)) continue;
        const p = at(da, x, y), q = at(db, x, y);
        const d = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
        sum += d; n++; worst = Math.max(worst, d);
      }
      const hex = (c) => "#" + c.map((v) => v.toString(16).padStart(2, "0")).join("");
      const column = (x) => Array.from({ length: 21 }, (_, i) => i / 20).map((y) => `${y.toFixed(2)} ${hex(at(da, x, y))} ${hex(at(db, x, y))}`);
      return { mean: sum / n, worst, center: column(0.5), mid: column(0.2), edge: column(0.04) };
    },
    { refUrl: `${origin}/__ref/${ref}.png`, shotData, masks: MASKS[ref] },
  );
}

async function sideBySide(page, ref, shot, name) {
  const shotData = readFileSync(join(SHOTS, shot)).toString("base64");
  const refData = readFileSync(join(REF_DIR, `${ref}.png`)).toString("base64");
  await page.setViewportSize({ width: 1460, height: 470 });
  await page.goto("about:blank");
  await page.setContent(`<body style="margin:0;background:#222;display:flex;gap:20px">
    <img src="data:image/png;base64,${refData}" style="width:720px;height:449px">
    <img src="data:image/png;base64,${shotData}" style="width:720px;height:450px"></body>`);
  await page.waitForTimeout(200);
  await page.screenshot({ path: join(SHOTS, name) });
}

// The scroll must glide: within each sweep the rim keeps moving the same
// way, with no stop at the measured anchors (p=0.28, p=0.72) and no kink
// (the speed just before and just after an anchor match).
const { ECLIPSE, poseAt } = await import("../src/components/horizon/horizon-pose.ts");
{
  const h = 1e-4;
  const v = (p) => (poseAt(p + h).rimY - poseAt(p - h).rimY) / (2 * h);
  const lines = [];
  for (const [from, to, anchor] of [[0, 0.45, 0.28], [0.55, 1, 0.72]]) {
    const samples = Array.from({ length: 20 }, (_, i) => from + ((to - from) * (i + 1)) / 21);
    const speeds = samples.map(v);
    const sign = Math.sign(speeds[0]);
    const mean = speeds.reduce((a, b) => a + Math.abs(b), 0) / speeds.length;
    const left = (poseAt(anchor).rimY - poseAt(anchor - h).rimY) / h;
    const right = (poseAt(anchor + h).rimY - poseAt(anchor).rimY) / h;
    lines.push(`rimY velocity ${from}-${to}: ${speeds.map((s) => s.toFixed(2)).join(" ")}`);
    lines.push(`  at p=${anchor}: left ${left.toFixed(3)}, right ${right.toFixed(3)}, sweep mean |v| ${mean.toFixed(3)}`);
    if (speeds.some((s) => Math.sign(s) !== sign || Math.abs(s) < 1e-3)) problems.push(`rimY stalls or reverses in ${from}-${to}`);
    if (Math.abs(left) < 0.25 * mean) problems.push(`rimY brakes at p=${anchor}: ${left.toFixed(3)} vs mean ${mean.toFixed(3)}`);
    if (Math.abs(left - right) > 0.02 * Math.abs(left) + 1e-3) problems.push(`rimY velocity kinks at p=${anchor}: ${left.toFixed(3)} / ${right.toFixed(3)}`);
  }
  for (const line of lines) console.log(line);
}

/** Runs a check over saved PNGs in Chrome, which hands it one canvas context each. */
async function inImages(browser, files, check, arg) {
  const page = await browser.newPage();
  const data = files.map((file) => readFileSync(file).toString("base64"));
  const result = await page.evaluate(
    async ({ data, check, arg }) => {
      const contexts = await Promise.all(data.map(async (png) => {
        const image = new Image();
        image.src = `data:image/png;base64,${png}`;
        await image.decode();
        const canvas = Object.assign(document.createElement("canvas"), { width: image.width, height: image.height });
        const context = canvas.getContext("2d");
        context.drawImage(image, 0, 0);
        return context;
      }));
      return new Function(`return (${check})`)()(contexts, arg);
    },
    { data, check: check.toString(), arg },
  );
  await page.close();
  return result;
}

/** How far two shots differ, in mean 8-bit levels, once shrunk past the film grain. */
const difference = (browser, a, b) =>
  inImages(browser, [a, b], (contexts) => {
    const [p, q] = contexts.map(({ canvas }) => {
      const small = Object.assign(document.createElement("canvas"), { width: 60, height: 30 }).getContext("2d");
      small.imageSmoothingQuality = "high";
      small.drawImage(canvas, 0, 0, 60, 30);
      return small.getImageData(0, 0, 60, 30).data;
    });
    return p.reduce((sum, value, i) => sum + Math.abs(value - q[i]), 0) / (p.length * 0.75);
  });

/** The colours at some points of a shot, as fractions of its size. */
const coloursAt = (browser, file, points) =>
  inImages(browser, [file], ([context], points) =>
    points.map(([x, y]) => [...context.getImageData(x * context.canvas.width, y * context.canvas.height, 1, 1).data.slice(0, 3)]), points);

/** Mean level and grain (mean |neighbour step|) of a saved PNG. */
const imageStats = (browser, file) =>
  inImages(browser, [file], ([context]) => {
    const { width, height } = context.canvas;
    const d = context.getImageData(0, 0, width, height).data;
    const L = (i) => 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    let sum = 0, step = 0, lit = 0, n = 0;
    for (let y = 0; y < height - 1; y++) for (let x = 0; x < width - 1; x++) {
      const i = (y * width + x) * 4;
      const l = L(i);
      sum += l; n++; if (l > 40) lit++;
      step += Math.abs(l - L(i + 4)) + Math.abs(l - L(i + width * 4));
    }
    return { mean: sum / n, grain: step / (2 * n), lit: lit / n };
  });

const DESKTOP = { viewport: { width: 1440, height: 900 } };
const MOBILE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };

async function checkRooms(page, size) {
  const nav = page.getByRole("navigation", { name: "Rooms" });
  const hrefs = await nav.locator("a").evaluateAll((links) => links.map((a) => a.getAttribute("href")));
  const path = new URL(page.url()).pathname;
  if (hrefs.join() !== "/work/,/about/,/world/,/links/") problems.push(`${size} ${path} rooms: ${hrefs}`);
  if (path === VINSKAL) {
    if (!await page.locator('.article-back[href="/work/"]').isVisible()) problems.push(`${size} missing project index link`);
  } else if (path !== "/" && !(await nav.locator(`a[href="/${path.split("/")[1]}/"][aria-current]`).isVisible()))
    problems.push(`${size} ${path} missing active room`);
}

/** With nothing pointed at, every card in the strip shows its print, with no stage over it and no film running. */
async function checkRest(page, label) {
  const wrong = await page.locator(".preview-link").evaluateAll((cards) => cards.filter((card) => {
    const print = card.querySelector(".preview-print");
    const stage = card.querySelector(".project-cover");
    const film = card.querySelector("video");
    return !print.checkVisibility({ opacityProperty: true }) || !print.naturalWidth || (stage && getComputedStyle(stage).opacity !== "0") || (film && !film.paused);
  }).map((card) => card.getAttribute("href")));
  if (wrong.length) problems.push(`${label}: ${wrong.join(", ")} should show only a print`);
}

async function checkProjects(page, size) {
  const label = `${size} /work/`;
  await checkRooms(page, size);
  await page.mouse.move(0, 0);
  await page.waitForTimeout(450);
  const entry = page.locator(`main li:has(a[href="${VINSKAL}"])`);
  const preview = entry.locator('img[src="/stages/vinskal.webp"]');
  if (size === "desktop") {
    await page.locator("header nav a").last().focus();
    await page.keyboard.press("Tab");
    if (!await page.locator('button[aria-haspopup="menu"]:focus').count()) problems.push(`${label} keyboard skips the categories`);
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("p");
    await page.screenshot({ path: join(AUDIT, "projects-desktop-menu.png") });
    await page.keyboard.press("Enter");
    if (!await page.getByRole("button", { name: "Category: Products" }).count()) problems.push(`${label} keyboard category`);
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Home");
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => !document.querySelector("main li[aria-hidden=true]"));
    await page.keyboard.press("Tab");
    if (!await page.locator("main li a:focus").count()) problems.push(`${label} keyboard skips entries`);
    await page.locator("main li a:focus").blur();
    // Vinskal may no longer lead the index after the next publication.
    await entry.getByText("Vinskal", { exact: true }).hover();
    await page.mouse.move(0, 0);
    await page.waitForTimeout(650);
    if (await entry.getAttribute("data-active") !== "true" || !await preview.evaluate((img) => getComputedStyle(img.closest(".project-cover")).opacity === "1"))
      problems.push(`${label} hovering the title did not select Vinskal`);
  }
  await preview.evaluate((img) => img.decode());
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  if (overflow > 0 || !(await preview.isVisible()) || await page.locator("h1").innerText() !== "Work")
    problems.push(`${label} invalid index, overflow ${overflow}px`);
  await page.screenshot({ path: join(AUDIT, `projects-${size}.png`), fullPage: true });
  const film = entry.locator("video");
  if (size === "desktop") {
    await film.hover();
    await page.waitForFunction(v => !v.paused && getComputedStyle(v).opacity === "1", await film.elementHandle());
    await page.screenshot({ path: join(AUDIT, "projects-desktop-hover.png") });
    await film.click();
  } else {
    if (await film.getAttribute("src")) problems.push(`${label} unexpected touch playback`);
    await entry.locator(".specimen-preview").tap();
  }
  await page.waitForURL(origin + VINSKAL, { waitUntil: "networkidle" });
  await page.locator(".article-back").click();
  await page.waitForURL(origin + "/work/", { waitUntil: "networkidle" });
  console.log(`${label} ${size === "desktop" ? "keyboard and hover film" : "inline touch preview"}, Vinskal and back, overflow ${overflow}px`);
}

async function checkInspector(page, size, images) {
  const label = `${size} inspector`;
  const dialog = page.getByRole("dialog", { name: "Vinskal screens" });
  const triggers = page.locator('main button[aria-haspopup="dialog"]');
  const end = images.length - 1;
  async function checkFrame(i) {
    await dialog.getByText(`0${i + 1} / 0${images.length}`, { exact: true }).waitFor();
    const src = await dialog.locator("img").evaluate(async (img) => { await img.decode(); return img.currentSrc; });
    if (src !== await images[i].evaluate((img) => img.currentSrc)) problems.push(`${label} wrong image at ${i + 1}`);
  }

  const trigger = triggers.first();
  if (size === "mobile") await trigger.tap();
  else await trigger.click();
  await checkFrame(0);
  await page.waitForTimeout(850);
  if (!await dialog.evaluate((el) => el.contains(document.activeElement) && el.matches(":modal") && el.scrollWidth <= innerWidth))
    problems.push(`${label} modal focus or overflow`);
  await page.screenshot({ path: join(AUDIT, `vinskal-${size}-inspector.png`) });
  await page.keyboard.press("ArrowRight");
  await checkFrame(1);
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
  if (!await trigger.evaluate((el) => document.activeElement === el)) problems.push(`${label} did not restore focus`);

  await triggers.last().click();
  const scroll = await page.evaluate(() => scrollY);
  await checkFrame(end);
  await page.keyboard.press("ArrowLeft");
  await checkFrame(end - 1);
  const next = dialog.getByRole("button", { name: "Next screen" });
  if (size === "mobile") await next.tap();
  else await next.click();
  await checkFrame(end);
  await dialog.getByRole("button", { name: "1:1" }).click();
  if (!await dialog.locator("img").evaluate((el) => el.clientWidth === el.naturalWidth)) problems.push(`${label} zoom failed`);
  await dialog.getByRole("button", { name: "Fit" }).click();
  await dialog.locator("img").click();
  await page.waitForFunction(() => document.querySelector(".inspector-view").scrollLeft > 0);
  await dialog.getByRole("button", { name: "Fit" }).click();
  await page.mouse.click(6, 300);
  await dialog.waitFor({ state: "hidden" });
  if (!await triggers.last().evaluate((el, y) => document.activeElement === el && scrollY === y, scroll))
    problems.push(`${label} lost focus or scroll position`);
  console.log(`${label} ${images.length} screens, arrows, 1:1, fit, Escape, outside click and focus return`);
}

async function checkVinskal(page, size) {
  await checkRooms(page, size);
  const label = `${size} ${VINSKAL}`;
  const header = page.locator("main header");
  if (await header.locator("h1").innerText() !== "Vinskal") problems.push(`${label} missing title`);
  const demo = header.getByRole("link", { name: "Try the demo", exact: true });
  if (!await demo.isVisible() || await demo.getAttribute("href") !== "https://vinskal.com/#/demo")
    problems.push(`${label} missing or incorrect demo link`);

  const captions = await page.locator("figcaption").all();
  const images = await page.locator("main img").all();
  if (images.length < 2 || captions.length !== images.length - 1) problems.push(`${label} expected a hero and captioned screens, got ${images.length} images and ${captions.length} captions`);
  for (const caption of captions) {
    if (await caption.evaluate((el) => el.offsetHeight > parseFloat(getComputedStyle(el).lineHeight) + 1))
      problems.push(`${label} caption wraps: ${await caption.innerText()}`);
  }
  let light = 0;
  for (const image of images) {
    await image.scrollIntoViewIfNeeded();
    const screen = await image.evaluate(async (img) => {
      await img.decode();
      const context = document.createElement("canvas").getContext("2d");
      context.imageSmoothingQuality = "high";
      context.drawImage(img, 0, 0, 1, 1);
      const [r, g, b] = context.getImageData(0, 0, 1, 1).data;
      return {
        src: img.currentSrc,
        loaded: img.complete && img.naturalWidth > 0 && img.naturalWidth >= 2 * img.clientWidth,
        inspectable: !!img.closest('button[aria-haspopup="dialog"]'),
        dark: (r + g + b) / 3 < 90,
      };
    });
    light += !screen.dark;
    if (!screen.loaded || !screen.inspectable || !screen.src.endsWith(".webp")) problems.push(`${label} invalid screen: ${JSON.stringify(screen)}`);
  }
  if (!light || light === images.length) problems.push(`${label} should show both themes, got ${light} light of ${images.length}`);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(800);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  if (overflow > 0) problems.push(`${label} overflows by ${overflow}px`);
  await page.screenshot({ path: join(AUDIT, `vinskal-${size}.png`) });
  await page.screenshot({ path: join(AUDIT, `vinskal-${size}-full.png`), fullPage: true });
  await checkInspector(page, size, images);
  console.log(`${label} header, links, ${images.length} screens at 2x (${light} light), ${captions.length} captions, overflow ${overflow}px`);
}

const FLICK = [2, 8, 20, 45, 65, 54, 42, 36, 33, 28, 25, 18, 13, 9, 6, 5, 4, 3, 2, 2];
const HARD = [4, 20, 60, 110, 160, 190, 180, 165, 150, 122, 98, 79, 62, 48, 37, 28, 20, 14, 9, 5, 3, 1];
const up = (deltas) => deltas.map((dy) => -dy);

// Real input through Chrome's own scrolling. tests/horizon-scroll.test.mjs
// covers the decisions themselves, on a clock it controls.
async function checkGestures(browser, origin, touch) {
  const page = await browser.newPage(touch ? MOBILE : DESKTOP);
  const label = touch ? "touch" : "wheel";
  watch(page, label);
  await page.goto(origin, { waitUntil: "networkidle" });
  const cdp = await page.context().newCDPSession(page);
  const swipe = async (dx, dy) => {
    const send = (type, t) => cdp.send("Input.dispatchTouchEvent", {
      type, touchPoints: t === null ? [] : [{ x: 250 + dx * t, y: 480 + dy * t }],
    });
    await send("touchStart", 0);
    for (let i = 1; i <= 4; i++) await send("touchMove", i / 4);
    await send("touchEnd", null);
  };
  const turn = async (deltas) => { for (const dy of deltas) await page.mouse.wheel(0, dy); };
  if (!touch) await page.mouse.move(700, 300);
  const thumb = page.locator("[data-rail-thumb]");
  const resting = await thumb.evaluate(el => getComputedStyle(el).clipPath);

  const moves = touch
    ? [["swipe up", () => swipe(0, -205), 0.5], ["swipe up", () => swipe(0, -205), 1], ["swipe down", () => swipe(0, 205), 0.5], ["short swipe down", () => swipe(0, 90), 0], ["hard swipe", () => swipe(0, -440), 0.5], ["hard swipe", () => swipe(0, -440), 1], ["hard swipe back", () => swipe(0, 340), 0.5], ["hard swipe back", () => swipe(0, 340), 0]]
    : [["one notch", () => turn([100]), 0.5], ["a flick", () => turn(FLICK), 1], ["a flick up", () => turn(up(FLICK)), 0.5], ["a nudge", () => turn([4, 8, 10]), 0.5], ["one notch up", () => turn([-100]), 0], ["a hard flick", () => turn(HARD), 0.5]];
  let from = 0;
  for (const [name, move, to] of moves) {
    const film = await filmed(page, async () => {
      await move();
      await arrive(page, to, `${label}: ${name} from ${from}`);
    });
    // Straight there: never past the act, and never back.
    const way = Math.sign(to - from);
    if (way) {
      const path = film.map(({ picture }) => (picture - from) * way);
      if (Math.max(...path) > 0.505) problems.push(`${label}: ${name} from ${from} overshot to ${from + way * Math.max(...path)}`);
      if (path.some((p, i) => i && p < path[i - 1] - 0.002)) problems.push(`${label}: ${name} from ${from} backed up on its way`);
      const tallest = film.map(({ clipPath }) => shape(clipPath)).reduce((a, b) => (b.height > a.height ? b : a));
      if (tallest.height < 10 || tallest.width > 5.8) problems.push(`${label}: the pill did not stretch on ${name}: ${tallest.width}x${tallest.height}`);
    }
    // The spring can be settling even after the scroll has stopped.
    await page.waitForFunction(rest => getComputedStyle(document.querySelector("[data-rail-thumb]")).clipPath === rest, resting, { timeout: 4000 });
    await arrive(page, to, `${label}: after ${name}`);
    const shown = await page.evaluate(() => ["h1", '[data-act="2"]', '[data-act="3"]'].map((act) => Number(getComputedStyle(document.querySelector(act)).opacity)));
    if (shown.join() !== [0, 0.5, 1].map((act) => Number(act === to)).join()) problems.push(`${label}: wrong act showing after ${name}: ${shown}`);
    const { width, height } = shape(await thumb.evaluate(el => getComputedStyle(el).clipPath));
    if (width !== 7 || height !== 7) problems.push(`${label}: the pill rests at ${width}x${height}, not 7x7`);
    from = to;
  }

  // The strip scrolls sideways without moving the acts.
  await page.keyboard.press("End");
  await arrive(page, 1, `${label}: End`);
  const row = page.locator(".previews");
  const card = row.locator(`a[href="${VINSKAL}"]`);
  await checkRest(page, `${label}: strip at rest`);
  if (touch) await swipe(-190, 5);
  else {
    await card.hover();
    await page.waitForFunction((a) => [a.querySelector(".project-cover"), a.querySelector("video")].every((el) => getComputedStyle(el).opacity === "1") && !a.querySelector("video").paused, await card.elementHandle());
    await page.mouse.move(2, 2);
    await page.waitForFunction((a) => getComputedStyle(a.querySelector(".project-cover")).opacity === "0", await card.elementHandle());
    await checkRest(page, `${label}: strip after the pointer left`);
    await card.hover();
    await page.mouse.wheel(350, 0);
  }
  await page.waitForFunction((el) => el.scrollLeft > 10, await row.elementHandle());
  await arrive(page, 1, `${label}: sideways in the strip`);
  await row.evaluate((el) => el.scrollTo({ left: 0, behavior: "instant" }));

  // Keys go an act at a time, and a new screen size keeps the act.
  for (const [key, to] of [["PageUp", 0.5], ["ArrowDown", 1], ["Home", 0], ["Space", 0.5]]) {
    await page.keyboard.press(key);
    await arrive(page, to, `${label}: ${key}`);
  }
  const { width, height } = page.viewportSize();
  await page.setViewportSize(touch ? { width: height, height: width } : { width: 1100, height: 640 });
  await arrive(page, 0.5, `${label}: resized in act 2`);
  await page.setViewportSize({ width, height });
  await arrive(page, 0.5, `${label}: resized back`);

  // Dragging the scrollbar leaves the picture wherever it is let go.
  if (!touch) {
    await park(page, 0.28);
    await page.waitForTimeout(500);
    await arrive(page, await places(page).then((at) => at.scroll), "scrollbar at rest");
    if (Math.abs((await places(page)).scroll - 0.28) > 0.002) problems.push("scrollbar: the page moved by itself");
  }

  await page.keyboard.press("End");
  await arrive(page, 1, `${label}: End`);
  if (touch) await card.tap();
  else await card.click();
  await page.waitForURL(origin + VINSKAL, { timeout: 4000 });
  await page.close();
  console.log(`${label}: ${moves.length} gestures, strip, keys, resize and Vinskal preview checked`);
}

/** Swipes a slow phone can lose: one the page never hears start or end, and one made before the page's scripts are in. */
async function checkLostSwipes(browser, origin) {
  // Chrome really does drop these, but only when it is busy. Swallowing them is the same every time.
  await Promise.all([["touchend", "touchcancel"], ["touchstart", "touchend", "touchcancel"]].map(async (lost) => {
    const page = await browser.newPage(MOBILE);
    watch(page, `lost ${lost}`);
    await page.addInitScript((lost) => {
      for (const type of lost) window.addEventListener(type, (e) => e.stopImmediatePropagation(), { capture: true, passive: true });
    }, lost);
    await page.goto(origin, { waitUntil: "networkidle" });
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 250, y: 480 }] });
    for (const y of [420, 360, 300]) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: 250, y }] });
    // Held still before it lifts, so no momentum follows.
    await page.waitForTimeout(150);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: 250, y: 300 }] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await arrive(page, 0.5, `lost ${lost}: swipe`);
    await page.close();
  }));

  const early = await browser.newPage(MOBILE);
  watch(early, "early swipe");
  let scrolled;
  const ready = new Promise((done) => { scrolled = done; });
  await early.route("**/*.js", async (route) => {
    await ready;
    await route.continue();
  });
  await early.goto(origin, { waitUntil: "commit" });
  await early.locator(".acts").waitFor({ state: "attached" });
  await early.waitForFunction(() => {
    window.scrollTo(0, 190);
    return scrollY === 190;
  });
  scrolled();
  await arrive(early, 0.5, "swipe before the scripts");
  await early.close();
  console.log("lost swipes: two dropped touches and an early swipe checked");
}

/** The swipes that used to go wrong on a phone, and its toolbar sliding away. */
async function checkPhone(browser, origin) {
  const page = await browser.newPage(MOBILE);
  watch(page, "phone");
  await page.goto(origin, { waitUntil: "networkidle" });
  const cdp = await page.context().newCDPSession(page);
  const finger = (type, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: y === undefined ? [] : [{ x: 250, y }] });
  const drag = async (...ys) => {
    for (const y of ys) {
      await finger("touchMove", y);
      await page.waitForTimeout(16);
    }
  };

  // A light flick is enough to turn the page. No waits: a busy machine would stretch them into a slow drag.
  await finger("touchStart", 600);
  for (const y of [588, 572, 554]) await finger("touchMove", y);
  await finger("touchEnd");
  await arrive(page, 0.5, "phone: a light flick");

  // A second swipe right behind the first, then the finger rests on the glass. The page stays under it.
  await finger("touchStart", 480);
  await drag(540, 600, 660);
  await finger("touchEnd");
  await finger("touchStart", 480);
  await drag(460, 420, 360, 300);
  await page.waitForTimeout(100);
  const held = (await places(page)).picture;
  await page.waitForTimeout(400);
  const still = (await places(page)).picture;
  if (Math.abs(still - held) > 0.002) problems.push(`phone: the picture moved from ${held} to ${still} under a finger at rest`);
  await finger("touchEnd");
  await arrive(page, 0.5, "phone: let go after resting");

  // Safari's toolbar can shift the page as it slides. That isn't a swipe, and the picture doesn't stir.
  for (const [p, shift] of [[0.5, 80], [0.5, -80], [1, -80]]) {
    await page.keyboard.press(p === 1 ? "End" : "Home");
    if (p === 0.5) await page.keyboard.press("PageDown");
    await arrive(page, p, `phone: act ${p * 2 + 1}`);
    const film = await filmed(page, async () => {
      await page.evaluate((shift) => scrollBy({ top: shift, behavior: "instant" }), shift);
      await page.waitForTimeout(300);
      await arrive(page, p, `phone: a ${shift}px toolbar shift at act ${p * 2 + 1}`);
    });
    if (film.some(({ picture }) => Math.abs(picture - p) > 0.002)) problems.push(`phone: act ${p * 2 + 1} moved with the toolbar`);
  }

  // Up and down over the strip still turns the acts. The strip only takes what goes sideways.
  await finger("touchStart", 480);
  await drag(520, 580, 640);
  await finger("touchEnd");
  await arrive(page, 0.5, "phone: a swipe down over the strip");

  // Whatever else scrolls a phone, it never rests between two acts, before a touch or after.
  await page.evaluate(() => scrollTo(0, 300));
  await arrive(page, 0, "phone: a scroll nobody touched");
  await page.close();

  // Chrome can't show a toolbar here, so its three viewport units are swapped for ones the check can move.
  const bar = await browser.newPage({ ...MOBILE, viewport: { width: 390, height: 664 } });
  watch(bar, "toolbar");
  await bar.route("**/*.css", async (route) => {
    const response = await route.fetch();
    const body = (await response.text()).replace(/(\d*\.?\d+)([sld]vh)\b/g, "calc($1 * var(--$2))");
    await route.fulfill({ response, body: `:root{--svh:6.64px;--lvh:7.45px;--dvh:6.64px}${body}` });
  });
  await bar.goto(origin, { waitUntil: "networkidle" });
  for (const p of [0, 0.5, 1]) {
    if (p) await bar.keyboard.press("PageDown");
    await arrive(bar, p, `toolbar: act ${p * 2 + 1}`);
    const measure = () => bar.evaluate((act) => {
      const box = (selector) => document.querySelector(selector).getBoundingClientRect();
      const canvas = document.querySelector("canvas").height;
      return { canvas, rail: box(".act-rail").top, act: box(act).top, covered: Math.round(box(act).bottom) > innerHeight };
    }, ["h1", ".act-two ul", ".act-three"][p * 2]);
    const shown = await measure();
    await bar.evaluate(() => document.documentElement.style.setProperty("--dvh", "7.45px"));
    await bar.setViewportSize({ width: 390, height: 745 });
    await arrive(bar, p, `toolbar: act ${p * 2 + 1} once it is gone`);
    const gone = await measure();
    if (shown.canvas !== gone.canvas || Math.abs(shown.rail - gone.rail) > 0.5 || Math.abs(shown.act - gone.act) > 0.5 || shown.covered !== gone.covered) problems.push(`toolbar: act ${p * 2 + 1} jumped from ${JSON.stringify(shown)} to ${JSON.stringify(gone)}`);
    if (shown.covered) problems.push(`toolbar: it covers act ${p * 2 + 1}`);
    await bar.evaluate(() => document.documentElement.style.removeProperty("--dvh"));
    await bar.setViewportSize({ width: 390, height: 664 });
  }
  await bar.close();
  console.log("phone: a light flick, a held second swipe, an untouched scroll and the toolbar checked");
}

/** No page shows a scrollbar, and every page still scrolls. Chrome hides them all when headless unless told not to. */
async function checkScrollbars(origin) {
  const bars = await launchChrome([], { ignoreDefaultArgs: ["--hide-scrollbars"] });
  try {
    await checkScrollbarsInBrowser(origin, bars);
  } finally {
    await bars.close();
  }
}

async function checkScrollbarsInBrowser(origin, bars) {
  const thickness = (el) => [el.offsetWidth - el.clientWidth, el.offsetHeight - el.clientHeight];
  await Promise.all(ROUTES.map(async (route) => {
    const page = await bars.newPage(DESKTOP);
    watch(page, `scrollbars ${route}`);
    await page.goto(origin + route, { waitUntil: "networkidle" });
    const width = await page.evaluate(() => innerWidth - document.documentElement.clientWidth);
    if (width) problems.push(`${route} shows a ${width}px scrollbar`);
    if (await page.evaluate(() => document.documentElement.scrollHeight > innerHeight)) {
      await page.keyboard.press("End");
      await page.waitForFunction(() => scrollY > 0, null, { timeout: 4000 }).catch(() => problems.push(`${route} does not scroll from the keyboard`));
    }
    if (route === "/") {
      const strip = await page.locator(".previews").evaluate(thickness);
      if (strip.some(Boolean)) problems.push(`the strip shows a scrollbar: ${strip}`);
    }
    if (route === VINSKAL) {
      await page.locator('button[aria-haspopup="dialog"]').first().click();
      await page.getByRole("dialog").getByRole("button", { name: "1:1" }).click();
      const view = await page.locator(".inspector-view").evaluate(thickness);
      if (view.some(Boolean)) problems.push(`the inspector shows a scrollbar: ${view}`);
    }
  }));
  console.log(`scrollbars: none on ${ROUTES.join(", ")}`);
}

// The light never stands still, except for someone who asked for less motion or isn't looking.
async function checkGlow(browser, origin) {
  const clip = { x: 240, y: 380, width: 960, height: 300 };
  const moved = async (page, name) => {
    const files = ["a", "b"].map((shot) => join(SHOTS, `glow-${name}-${shot}.png`));
    await page.screenshot({ path: files[0], clip });
    await page.waitForTimeout(900);
    await page.screenshot({ path: files[1], clip });
    return difference(browser, ...files);
  };
  const [moving, still] = await Promise.all(["no-preference", "reduce"].map(async (reducedMotion) => {
    const page = await browser.newPage({ ...DESKTOP, reducedMotion });
    watch(page, `glow, ${reducedMotion}`);
    await page.goto(origin, { waitUntil: "networkidle" });
    return page;
  }));
  const alive = await moved(moving, "alive");
  const reduced = await moved(still, "reduced");
  const hide = (hidden) => moving.evaluate((hidden) => {
    Object.defineProperty(document, "hidden", { get: () => hidden, configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
  }, hidden);
  await hide(true);
  const hidden = await moved(moving, "hidden");
  await hide(false);
  const back = await moved(moving, "back");
  console.log(`glow at rest: ${alive.toFixed(2)} levels in 0.9s, ${back.toFixed(2)} after a hidden tab returns, ${hidden.toFixed(2)} hidden, ${reduced.toFixed(2)} with reduced motion`);
  if (alive < 1 || back < 1) problems.push(`the glow is standing still: ${alive}, ${back}`);
  if (hidden > 0.02 || reduced > 0.02) problems.push(`the glow moves when it should not: hidden ${hidden}, reduced ${reduced}`);
  await moving.close();
  await still.close();
}

// Every act fits every screen: nothing overflows, is cut off, collides, or sits under the rail or the scroll cue.
async function checkFit(browser, origin) {
  const sizes = [[320, 568], [390, 664], [390, 844], [667, 375], [844, 390], [768, 1024], [1024, 768], [1920, 1080], [2560, 1440]];
  await Promise.all(sizes.map(async ([width, height]) => {
    const label = `${width}x${height}`;
    const touch = Math.min(width, height) < 768;
    const page = await browser.newPage({ viewport: { width, height }, isMobile: touch, hasTouch: touch });
    watch(page, label);
    await page.goto(origin, { waitUntil: "networkidle" });
    for (const act of [1, 2, 3]) {
      if (act > 1) await page.keyboard.press("PageDown");
      await arrive(page, (act - 1) / 2, `${label} act ${act}`);
      await page.screenshot({ path: join(SHOTS, `fit-${label}-act${act}.png`) });
      const wrong = await page.evaluate((act) => {
        const box = (selector) => document.querySelector(selector).getBoundingClientRect();
        const meet = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
        const text = { 1: "h1 > span", 2: ".act-two :is(h2, a) > span", 3: ".preview-heading > *, .act-three-footer :is(h2 > span, a)" }[act];
        const apart = { 1: ["h1", ".scroll-cue"], 2: [".act-two h2", ".act-two ul"], 3: [".preview-card", ".act-three-footer"] }[act];
        const found = [...document.querySelectorAll(text)].flatMap((el) => {
          const range = document.createRange();
          range.selectNodeContents(el);
          const b = range.getBoundingClientRect();
          return [
            meet(b, box(".act-rail")) && `"${el.textContent}" is under the rail`,
            meet(b, box(".scroll-cue")) && `"${el.textContent}" is under the scroll cue`,
            (b.left < 0 || b.right > innerWidth || b.top < 0 || b.bottom > innerHeight) && `"${el.textContent}" is cut off`,
          ];
        });
        const overflow = document.documentElement.scrollWidth - innerWidth;
        if (box(".scroll-cue").bottom > innerHeight) found.push("the scroll cue is cut off");
        if (act === 2) for (const line of document.querySelectorAll(".act-two h2 > span")) {
          if (line.offsetHeight > 1.5 * parseFloat(getComputedStyle(line).fontSize)) found.push(`"${line.textContent}" wraps`);
        }
        return [...found, meet(...apart.map(box)) && `${apart.join(" meets ")}`, overflow > 0 && `overflows by ${overflow}px`].filter(Boolean);
      }, act);
      for (const what of wrong) problems.push(`${label} act ${act}: ${what}`);
    }
    // The heading may still swap from its fallback face, which nudges its glyphs but no box.
    const shift = await page.evaluate(() => new Promise((done) => {
      new PerformanceObserver((list) => done(list.getEntries().reduce((sum, { value }) => sum + value, 0))).observe({ type: "layout-shift", buffered: true });
      setTimeout(() => done(0), 300);
    }));
    if (shift > 0.01) problems.push(`${label}: layout shifted by ${shift}`);
    await page.close();
  }));
  console.log(`fit: three acts at ${sizes.map((size) => size.join("x")).join(", ")}`);
}

/** Dragging the pill, or anywhere on the rail, moves everything with it. Letting go lands on the nearest act. */
async function checkScrub(browser, origin, touch) {
  const label = touch ? "touch scrub" : "mouse scrub";
  const page = await browser.newPage(touch ? { ...MOBILE, viewport: { width: 768, height: 1024 } } : DESKTOP);
  watch(page, label);
  await page.goto(origin, { waitUntil: "networkidle" });
  const cdp = await page.context().newCDPSession(page);
  const stops = page.locator("[data-scroll-rail] button");
  const first = await stops.first().boundingBox();
  const last = await stops.last().boundingBox();
  const x = first.x + first.width / 2;
  const yAt = (p) => first.y + first.height / 2 + p * (last.y - first.y);
  const send = (type, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: y === undefined ? [] : [{ x, y }] });
  const down = (y) => touch ? send("touchStart", y) : page.mouse.move(x, y).then(() => page.mouse.down());
  const move = (y, dx = 0) => touch ? send("touchMove", y) : page.mouse.move(x + dx, y);
  const up = () => touch ? send("touchEnd") : page.mouse.up();
  /** Moves in small steps, and waits for the picture to be under the pointer. */
  const scrubTo = async (from, p, dx) => {
    for (let i = 1; i <= 8; i++) await move(yAt(from + ((p - from) * i) / 8), dx);
    await arrive(page, p, `${label}: held at ${p}`, { within: 0.004, held: true });
  };

  // By the pill, from each act, and off the pill, which comes to the pointer. A mouse may wander off the rail.
  for (const [grab, stops, to] of [[0, [0.35], 0.5], [0.5, [0.8, 0.72], 0.5], [0.5, [0.9], 1], [1, [0.3, 0.12], 0], [0.7, [0.78], 1], [1, [0.6], 0.5]]) {
    const start = await places(page);
    await down(yAt(grab));
    let from = grab;
    for (const p of stops) {
      await scrubTo(from, p, -120);
      from = p;
    }
    if (grab === 0 || stops[1] === 0.72) await page.screenshot({ path: join(AUDIT, `scrub-${touch ? "mobile" : "desktop"}-${tag(from)}.png`) });
    await page.waitForTimeout(200);
    const held = await places(page);
    if (Math.abs(held.picture - from) > 0.004) problems.push(`${label}: slid from ${from} to ${held.picture} while held`);
    const film = await filmed(page, async () => {
      await up();
      await arrive(page, to, `${label}: let go at ${from}, from ${start.picture.toFixed(2)}`);
    });
    const past = Math.max(...film.map(({ picture }) => (picture - to) * Math.sign(to - from)));
    if (past < 0.002 || past > 0.06) problems.push(`${label}: let go at ${from}, it went ${past.toFixed(4)} past ${to}, which is no bounce`);
  }

  // A stop still answers a tap, and its key.
  const stop = (n) => page.getByRole("button", { name: new RegExp(`^Act ${n}:`) });
  for (const act of [3, 1, 2]) {
    if (touch) await stop(act).tap();
    else await stop(act).click();
    await arrive(page, (act - 1) / 2, `${label}: tapped stop ${act}`);
  }
  await stop(3).focus();
  await page.keyboard.press("Enter");
  await arrive(page, 1, `${label}: Enter on stop 3`);
  await page.close();
  console.log(`${label}: six drags held and let go, stops tapped and keyed`);
}

/** `/` and /about/ are one document: nothing loads, nothing flashes, and neither room's look follows you out. */
async function checkCrossing(browser, origin, size) {
  const page = await browser.newPage(size === "desktop" ? DESKTOP : MOBILE);
  const label = `${size} crossing`;
  watch(page, label);
  await page.goto(origin, { waitUntil: "networkidle" });
  await page.evaluate(() => { window.sameDocument = true; });
  const about = page.getByRole("heading", { level: 1, name: "About & Resume", exact: true });
  /** Shoots until the next room is up. The top edge, clear of both rooms' marks, may change between light and dark once, or from a light room into the dark and out. */
  const watched = async (name, go, there, most = 1) => {
    const files = [];
    await go();
    const deadline = Date.now() + 8000;
    let after = 0;
    while (after < 6 && Date.now() < deadline) {
      const file = join(SHOTS, `crossing-${size}-${name}-${String(files.length).padStart(2, "0")}.png`);
      await page.screenshot({ path: file });
      files.push(file);
      if (await there()) after++;
    }
    if (after < 6) problems.push(`${label}: ${name} never arrived`);
    const lit = [];
    for (const file of files) lit.push(Math.max(...(await coloursAt(browser, file, [[0.5, 0.004]]))[0]) > 60);
    const changes = lit.filter((on, i) => i && on !== lit[i - 1]).length;
    if (changes > most) problems.push(`${label}: ${name} flashed: ${lit.map(Number).join("")}`);
    if (!await page.evaluate(() => window.sameDocument && performance.getEntriesByType("navigation").length === 1 && performance.getEntriesByType("navigation")[0].name === `${location.origin}/`))
      problems.push(`${label}: ${name} loaded a page`);
  };
  const isAbout = async () => new URL(page.url()).pathname === "/about/" && await about.count() > 0;
  const isHome = async () => new URL(page.url()).pathname === "/" && await page.locator(".acts").count() > 0;
  const outside = () => page.evaluate(() => [getComputedStyle(document.documentElement).filter, document.documentElement.dataset.theme, getComputedStyle(document.body).backgroundColor, document.title, localStorage.theme].join("|"));

  for (const [act, selector] of [[1, 'header a[href="/about/"]'], [2, '[data-act="2"] a[href="/about/"]'], [3, 'header a[href="/about/"]']]) {
    if (act > 1) await page.keyboard.press(act === 2 ? "PageDown" : "End");
    await arrive(page, (act - 1) / 2, `${label}: act ${act}`);
    await watched(`act${act}-to-about`, () => page.locator(selector).click(), isAbout);
    if (await page.evaluate(() => scrollY) !== 0) problems.push(`${label}: /about/ did not open at its top`);
    if (await page.getByText("hey, its kaush").count()) problems.push(`${label}: the old headline is back`);
    if (act === 3) {
      // Lamp switched to light. The choice is kept, but stays in the room.
      await page.getByRole("button", { name: "Switch to light mode" }).click();
      await page.waitForFunction(() => getComputedStyle(document.documentElement).filter === "invert(1) hue-rotate(180deg)");
      await page.waitForTimeout(800);
    }
    await watched(`about-to-home-${act}`, () => page.getByRole("link", { name: "Home" }).first().click(), isHome, act === 3 ? 2 : 1);
    await arrive(page, 0, `${label}: home again`);
    const look = await outside();
    if (look !== `none||rgb(9, 8, 16)|Kaush Rajesh|${act === 3 ? "light" : ""}`) problems.push(`${label}: / kept something of /about/: ${look}`);
  }

  // Back and forward cross too. The light lamp is still on in there, and the horizon is where it was left.
  await page.keyboard.press("PageDown");
  await arrive(page, 0.5, `${label}: act 2`);
  await page.locator('[data-act="2"] a[href="/about/"]').click();
  await about.waitFor();
  if (await page.locator("html").getAttribute("data-theme") !== "light") problems.push(`${label}: /about/ forgot its lamp`);
  await page.goBack();
  await page.locator(".acts").waitFor();
  await arrive(page, 0.5, `${label}: Back to act 2`);
  await page.goForward();
  await about.waitFor();
  if (!await page.evaluate(() => window.sameDocument)) problems.push(`${label}: Back or Forward loaded a page`);
  await page.close();
  console.log(`${label}: out from all three acts and home, lamp kept in its room, Back and Forward, one document`);
}

// From act 3's strip into Vinskal and the project index, then the rooms on their own.
async function checkRoomPages(browser, origin, size, horizon) {
  await checkRooms(horizon, size);
  await park(horizon, 1);
  await horizon.locator(`.previews a[href="${VINSKAL}"]`).click();
  await horizon.waitForURL(origin + VINSKAL, { waitUntil: "networkidle" });
  await checkVinskal(horizon, size);
  await horizon.locator(".article-back").click();
  await horizon.waitForURL(origin + "/work/", { waitUntil: "networkidle" });
  await checkProjects(horizon, size);
  await horizon.close();

  for (const route of ["about", "links"]) {
    const page = await browser.newPage(size === "desktop" ? DESKTOP : MOBILE);
    watch(page, `${size} /${route}/`);
    await page.goto(`${origin}/${route}/`, { waitUntil: "networkidle" });
    await page.waitForTimeout(route === "about" ? 2500 : 850);
    if (route === "links") await checkRooms(page, size);
    const file = `${route}-${size}.png`;
    await page.screenshot({ path: join(AUDIT, file) });
    if (size === "desktop") copyFileSync(join(AUDIT, file), join(SHOTS, `${route}.png`));
    const hrefs = await page.locator("a").evaluateAll((links) => links.map((a) => a.getAttribute("href")));
    const dead = hrefs.filter((h) => RETIRED.includes(h));
    if (dead.length) problems.push(`/${route}/ links to retired rooms: ${dead}`);
    if (route === "links") {
      const lists = await page.locator("main section").evaluateAll((sections) => sections.map((el) => [...el.querySelectorAll("a")].map((a) => a.getAttribute("href"))));
      const expected = [["https://www.linkedin.com/in/kaushrajesh", "/Kaushal_Rajesh_Resume.pdf"], ["https://github.com/Kaush10", "https://x.com/kaushreverse", "https://www.instagram.com/kaushrajesh/"]];
      if (JSON.stringify(lists) !== JSON.stringify(expected)) problems.push(`/links/ lists: ${JSON.stringify(lists)}`);
    }
    if (route === "about") {
      if (await page.locator("html").getAttribute("data-theme") !== "dark") problems.push("/about/ should open in the dark theme");
      if (await page.locator("h1").allInnerTexts().then((h) => h.join()) !== "About & Resume") problems.push("/about/ should have one heading, About & Resume");
      await checkFrame(page, size);
    }
    console.log(`${size} /${route}/: ${hrefs.length} links`);
    await page.close();
  }
}

/** /about/'s frame is one sheet: every rule meets both rails, and the rails run unbroken between the first and the last. */
async function checkFrame(page, size) {
  const frame = await page.evaluate(() => {
    const box = (el) => { const { left, right, top, bottom } = el.getBoundingClientRect(); return { left, right, top: top + scrollY, bottom: bottom + scrollY }; };
    return { rules: [...document.querySelectorAll(".frame-rule")].map(box), rails: [...document.querySelectorAll(".frame-rails > span")].map(box) };
  });
  const near = (a, b) => Math.abs(a - b) <= 1.5;
  const [left, right] = frame.rails;
  const [first, last] = [frame.rules[0], frame.rules.at(-1)];
  if (frame.rules.length !== 4 || frame.rails.length !== 2) problems.push(`${size} /about/ frame: ${JSON.stringify(frame)}`);
  if (frame.rules.some((rule) => !near(rule.left, left.left) || !near(rule.right, right.right))) problems.push(`${size} /about/ a rule misses the rails: ${JSON.stringify(frame)}`);
  if (frame.rails.some((rail) => !near(rail.top, first.top) || !near(rail.bottom, last.bottom))) problems.push(`${size} /about/ the rails stop short: ${JSON.stringify(frame)}`);
}

// /about/'s hero: zoomed crops of a flat dark patch and of the wireframe's
// edges, and a grain number (mean step between neighbouring pixels in the
// dark patch, in 8-bit levels; ~0 is velvet, static reads as >1).
// The hero is a shade off black, so the scene's one-level dither shows whole:
// about 0.4 to 0.6, where black used to clip half of it.
async function checkAboutHero(browser, origin) {
  const zoom = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  await zoom.goto(`${origin}/about/`, { waitUntil: "networkidle" });
  await zoom.waitForTimeout(3000);
  await zoom.screenshot({ path: join(SHOTS, "about-zoom-dark.png"), clip: { x: 1000, y: 490, width: 260, height: 60 } });
  await zoom.screenshot({ path: join(SHOTS, "about-zoom-wireframe.png"), clip: { x: 420, y: 237, width: 400, height: 240 } });
  await zoom.close();
  const darkStats = await imageStats(browser, join(SHOTS, "about-zoom-dark.png"));
  console.log(`about dark patch: mean level ${darkStats.mean.toFixed(2)}, grain ${darkStats.grain.toFixed(2)}`);
  if (darkStats.grain > 0.7) problems.push(`/about/ hero is grainy: ${darkStats.grain.toFixed(2)} levels between neighbouring pixels`);
}

// /about/'s entry, frame by frame from navigation. The frame, the title and the text come first,
// so this looks at the band above the title, where only the scene draws.
async function checkAboutEntry(browser, origin) {
  const entry = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const t0 = Date.now();
  await entry.goto(`${origin}/about/`, { waitUntil: "commit" });
  const entryLog = [];
  for (const at of [40, 120, 600, 1200, 1800, 2600, 4000]) {
    await entry.waitForTimeout(Math.max(0, at - (Date.now() - t0)));
    const file = `about-entry-${String(at).padStart(4, "0")}ms.png`;
    await entry.screenshot({ path: join(SHOTS, file), clip: { x: 120, y: 100, width: 1200, height: 300 } });
    const st = await imageStats(browser, join(SHOTS, file));
    const entered = await entry.evaluate(() => "entered" in document.documentElement.dataset);
    entryLog.push(`${at}ms mean ${st.mean.toFixed(1)} lit>40: ${(st.lit * 100).toFixed(1)}%${entered ? " entered" : ""}`);
    if (!entered && st.mean > 21.5) problems.push(`/about/ entry: before the scene is ready its band should be bare (#141416 is 20.2), mean level ${st.mean.toFixed(1)} at ${at}ms`);
  }
  console.log(`about entry: ${entryLog.join(" | ")}`);
  await entry.close();
}

// The horizon must never inherit /about/'s lamp: set it to light there, then load /.
async function checkThemeIsolation(browser, origin) {
  const iso = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await iso.goto(`${origin}/about/`);
  await iso.evaluate(() => localStorage.setItem("theme", "light"));
  await iso.goto(`${origin}/`, { waitUntil: "networkidle" });
  const filter = await iso.evaluate(() => getComputedStyle(document.documentElement).filter + "|" + (document.documentElement.dataset.theme ?? ""));
  if (filter !== "none|") problems.push(`/ inherits /about/ theme: filter|data-theme = ${filter}`);
  // /about/ itself keeps the choice, from the first paint.
  await iso.goto(`${origin}/about/`, { waitUntil: "commit" });
  await iso.locator(".room").waitFor({ state: "attached" });
  if (await iso.evaluate(() => getComputedStyle(document.documentElement).filter) !== "invert(1) hue-rotate(180deg)") problems.push("/about/ forgot its saved light theme");
  await iso.close();
}

// Reduced motion: still renders, scrolls straight to the frame (no spring).
async function checkReducedMotion(browser, origin) {
  const still = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
  watch(still, "reduced-motion /");
  await still.goto(`${origin}/`, { waitUntil: "networkidle" });
  await park(still, 0.5);
  await still.screenshot({ path: join(SHOTS, "reduced-motion-p050.png") });
  // Crossing is a plain cut, and the frame is already drawn.
  await still.evaluate(() => { window.sameDocument = true; });
  await still.locator('[data-act="2"] a[href="/about/"]').click();
  await still.locator(".hero-title").waitFor();
  const drawn = await still.evaluate(() => ({
    same: window.sameDocument,
    entry: document.getAnimations().filter((a) => /chrome-in|rail-trace/.test(a.animationName ?? "")).length,
    rule: getComputedStyle(document.querySelector(".frame-line")).scale,
    label: getComputedStyle(document.querySelector(".hero-title")).opacity,
  }));
  if (JSON.stringify(drawn) !== '{"same":true,"entry":0,"rule":"1","label":"1"}') problems.push(`reduced motion: /about/ enters ${JSON.stringify(drawn)}`);
  await still.goto(origin + "/work/", { waitUntil: "networkidle" });
  await still.locator(`main a[href="${VINSKAL}"]`).first().hover();
  await still.locator(`main a[href="${VINSKAL}"] video`).hover();
  if (await still.locator(".project-cover video[src]").count() || await still.evaluate(() => document.getAnimations().length))
    problems.push("reduced motion: index preview or animation active");
  await still.goto(origin + VINSKAL, { waitUntil: "networkidle" });
  await still.locator('button[aria-haspopup="dialog"]').first().click();
  await still.getByRole("dialog").waitFor();
  if (await still.evaluate(() => document.getAnimations().length)) problems.push("reduced motion: inspector animated");
  await still.getByRole("button", { name: "Close" }).click();
  await still.getByRole("dialog").waitFor({ state: "hidden" });
  await still.close();
}

// No WebGL at all: the same light in CSS, bone and orange to midnight and back.
async function checkNoWebgl(origin) {
  const noGl = await launchChrome(["--disable-3d-apis"]);
  try {
    await checkNoWebglInBrowser(origin, noGl);
  } finally {
    await noGl.close();
  }
}

async function checkNoWebglInBrowser(origin, noGl) {
  const flat = await noGl.newPage({ viewport: { width: 1440, height: 900 } });
  flat.on("pageerror", (err) => problems.push(`no-webgl / pageerror: ${err.message}`));
  await flat.goto(`${origin}/`, { waitUntil: "networkidle" });
  if (await flat.locator('canvas[data-live="true"]').count()) problems.push("no-webgl: the canvas claims to be live");
  // Bone in the corner and orange in the plume, then night, then orange over bone.
  const isBone = ([r, , b]) => r > 225 && r - b < 20;
  const isOrange = ([r, , b]) => r > 200 && r - b > 60;
  const isNight = (c) => Math.max(...c) < 40;
  for (const [p, points] of [[0, [[0.02, 0.2, isBone], [0.5, 0.6, isOrange]]], [0.5, [[0.1, 0.2, isNight], [0.9, 0.7, isNight]]], [1, [[0.5, 0.17, isOrange], [0.5, 0.98, isBone]]]]) {
    await park(flat, p);
    const file = join(SHOTS, `no-webgl-${tag(p)}.png`);
    await flat.screenshot({ path: file });
    const colours = await coloursAt(noGl, file, points.map(([x, y]) => [x, y]));
    points.forEach(([, , is], i) => {
      if (!is(colours[i])) problems.push(`no-webgl fallback at ${p}: ${is.name} fails for rgb(${colours[i]})`);
    });
  }
}

mkdirSync(SHOTS, { recursive: true });
mkdirSync(AUDIT, { recursive: true });
const ship = (from, to) => copyFileSync(join(SHOTS, from), join(AUDIT, to));
for (const route of RETIRED) if (existsSync(join(OUT, route))) problems.push(`out${route} is exported but ${route} is retired`);
for (const route of ROUTES) if (!existsSync(join(OUT, route, "index.html"))) problems.push(`out${route}index.html missing`);
const server = await serve(OUT, REF_DIR);
const origin = `http://127.0.0.1:${server.address().port}`;
let browser;
try {
  browser = await launchChrome(["--use-angle=default", "--ignore-gpu-blocklist"]);
  const desktop = await browser.newPage(DESKTOP);
  watch(desktop, "desktop /");
  await desktop.goto(origin, { waitUntil: "networkidle" });
  await desktop.evaluate(() => document.fonts.ready);
  for (const p of [0, 0.28, 0.5, 0.72, 1]) {
    await park(desktop, p);
    await desktop.screenshot({ path: join(SHOTS, `desktop-${tag(p)}.png`) });
  }
  ship("desktop-p000.png", "act1.png");
  ship("desktop-p050.png", "act2-idle.png");
  ship("desktop-p100.png", "act3.png");
  const act3 = await desktop.evaluate(() => ({
    nav: [...document.querySelectorAll("header nav a")].map((a) => a.getAttribute("href")),
    cta: [...document.querySelectorAll("a")].filter((a) => a.textContent.trim() === "View links").map((a) => a.getAttribute("href")),
    heading: document.querySelector(".act-three-footer h2").textContent,
    hrefs: [...document.querySelectorAll("a")].map((a) => a.getAttribute("href")),
  }));
  console.log(`act 3: heading "${act3.heading}", CTA View links -> ${act3.cta.join(", ")}, nav ${act3.nav.join(" ")}`);
  if (act3.heading !== "Elsewhere & links" || act3.cta.join() !== "/links/") problems.push(`/ act 3: ${JSON.stringify(act3)}`);
  if (act3.hrefs.some((h) => RETIRED.includes(h))) problems.push(`/ links to retired rooms: ${act3.hrefs}`);

  // Act 2 at its stop: the two-line statement over the index.
  // Hovering a row dims its siblings and draws light along its hairline.
  await park(desktop, 0.5);
  const act2 = await desktop.evaluate(() => {
    const act = document.querySelector('[data-act="2"]');
    return {
      lines: [...act.querySelectorAll("h2 > span")].map((s) => s.textContent),
      index: [...act.querySelectorAll("li a")].map((a) => [a.children[0].textContent, a.children[1].textContent, a.getAttribute("href")]),
    };
  });
  console.log(`act 2: "${act2.lines.join(" / ")}", index ${act2.index.map((row) => row.join(" ")).join(", ")}`);
  if (act2.lines.join("|") !== "Brain & cognitive science at UIUC.|Founding designer at Vinskal.") problems.push(`act 2 heading: ${act2.lines}`);
  if (JSON.stringify(act2.index) !== JSON.stringify(ACT2_INDEX)) problems.push(`act 2 index: ${JSON.stringify(act2.index)}`);
  // Not hover(), which may scroll the page itself on its way there.
  const world = await desktop.locator('[data-act="2"] a[href="/world/"]').boundingBox();
  await desktop.mouse.move(world.x + world.width / 2, world.y + world.height / 2);
  await desktop.waitForTimeout(700);
  await desktop.screenshot({ path: join(AUDIT, "act2-hover.png") });
  const dim = await desktop.evaluate(() =>
    [...document.querySelectorAll('[data-act="2"] li a')].map((a) => Number(getComputedStyle(a).opacity).toFixed(2)),
  );
  console.log(`act 2 hover on 02: row opacities ${dim.join(" ")}`);
  if (dim.join() !== "0.32,1.00,0.32") problems.push(`act 2 hover should dim the other rows: ${dim}`);
  await desktop.mouse.move(10, 450);
  const webgl = await desktop.evaluate(() => {
    const c = document.querySelector("canvas");
    return c.dataset.live === "true" && !document.querySelector("[data-css-light]");
  });
  if (!webgl) problems.push("desktop /: WebGL canvas missing or hidden (fallback showing)");
  const overscroll = await desktop.evaluate(() =>
    [document.documentElement, document.body].map((el) => getComputedStyle(el).overscrollBehaviorY).join(","),
  );
  if (overscroll !== "none,none") problems.push(`/ should not rubber-band: overscroll-behavior-y ${overscroll}`);

  // The entire index should already be readable either side of centre.
  for (const p of [0.44, 0.56]) {
    await park(desktop, p);
    const ready = await desktop.locator('[data-act="2"]').evaluate((act) =>
      getComputedStyle(act).opacity === "1" &&
      [...act.querySelectorAll("a")].every((link) => getComputedStyle(link).pointerEvents === "auto")
    );
    if (!ready) problems.push(`Middle act not ready at ${p}`);
  }

  // Act 2's text only shows inside the eclipse: just outside it on either
  // side (coming back up from act 3 included), every part is invisible.
  for (const p of [ECLIPSE.start - 0.004, ECLIPSE.end + 0.004]) {
    await park(desktop, p);
    const visible = await desktop.evaluate(() =>
      [...document.querySelectorAll('[data-act="2"] h2 span, [data-act="2"] li')]
        .map((el) => { let o = 1; for (let n = el; n; n = n.parentElement) o *= Number(getComputedStyle(n).opacity); return o; })
        .reduce((a, b) => Math.max(a, b), 0),
    );
    if (visible > 0.01) problems.push(`act 2 text shows outside the eclipse at p=${p.toFixed(3)} (opacity ${visible.toFixed(2)})`);
  }
  await desktop.screenshot({ path: join(SHOTS, "desktop-eclipse-exit.png") });

  const mobile = await browser.newPage(MOBILE);
  watch(mobile, "mobile /");
  await mobile.goto(origin, { waitUntil: "networkidle" });
  await mobile.evaluate(() => document.fonts.ready);
  for (const p of [0, 0.5, 1]) {
    await park(mobile, p);
    await mobile.screenshot({ path: join(SHOTS, `mobile-${tag(p)}.png`) });
  }

  await park(mobile, 0.5);
  await mobile.screenshot({ path: join(AUDIT, "act2-mobile.png") });
  const phoneOverflow = await mobile.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  console.log(`act 2 mobile: overflow ${phoneOverflow}px`);
  if (phoneOverflow > 0) problems.push(`/ mobile overflows by ${phoneOverflow}px`);

  // One image of the three phone frames, for reviewing at a glance.
  const strip = await browser.newPage({ viewport: { width: 1210, height: 844 } });
  const imgs = ["p000", "p050", "p100"].map((t) => `<img src="data:image/png;base64,${readFileSync(join(SHOTS, `mobile-${t}.png`)).toString("base64")}" style="width:390px;height:844px">`);
  await strip.setContent(`<body style="margin:0;background:#222;display:flex;gap:20px">${imgs.join("")}</body>`);
  await strip.screenshot({ path: join(SHOTS, "mobile-strip.png") });
  await strip.close();

  // Each group's pages have nothing in common, so they run side by side.
  await Promise.all([
    checkRoomPages(browser, origin, "desktop", desktop),
    checkRoomPages(browser, origin, "mobile", mobile),
    checkAboutHero(browser, origin),
  ]);
  await Promise.all([
    checkGestures(browser, origin, false),
    checkGestures(browser, origin, true),
    checkLostSwipes(browser, origin),
    checkPhone(browser, origin),
    checkScrollbars(origin),
    checkReducedMotion(browser, origin),
    checkThemeIsolation(browser, origin),
  ]);
  await Promise.all([
    checkScrub(browser, origin, false),
    checkScrub(browser, origin, true),
    checkCrossing(browser, origin, "desktop"),
    checkCrossing(browser, origin, "mobile"),
  ]);
  await Promise.all([checkGlow(browser, origin), checkAboutEntry(browser, origin), checkNoWebgl(origin)]);
  await checkFit(browser, origin);

  // The pill at rest on each act, side by side.
  {
    const strip = await browser.newPage({ viewport: { width: 3 * 220 + 24, height: 660 } });
    const crops = ["p000", "p050", "p100"].map((t) => `<div style="width:220px;height:660px;overflow:hidden;position:relative"><img src="data:image/png;base64,${readFileSync(join(SHOTS, `desktop-${t}.png`)).toString("base64")}" style="position:absolute;left:-2660px;top:-570px;transform:scale(2);transform-origin:0 0;image-rendering:pixelated"></div>`);
    await strip.setContent(`<body style="margin:0;background:#f0f;display:flex;gap:12px">${crops.join("")}</body>`);
    await strip.screenshot({ path: join(SHOTS, "rail-crops.png") });
    await strip.close();
  }

  if (existsSync(REF_DIR)) {
    const report = [];
    const pairs = [["ref_01_top_light", "desktop-p000.png"], ["ref_02_rising_eclipse", "desktop-p028.png"], ["ref_03_center_dark", "desktop-p050.png"], ["ref_04_emerging_bottom", "desktop-p072.png"], ["ref_05_bottom_light", "desktop-p100.png"]];
    const cmp = await browser.newPage();
    for (const [ref, shot] of pairs) {
      const s = await score(cmp, origin, ref, shot);
      await sideBySide(cmp, ref, shot, `compare-${shot}`);
      report.push(`${ref} vs ${shot}: mean ΔRGB ${s.mean.toFixed(1)}, worst ${s.worst.toFixed(0)}`);
      report.push(`  y    centre ref/shot      x=0.2 ref/shot      edge ref/shot`);
      s.center.forEach((c, i) => report.push(`  ${c}   ${s.mid[i].slice(5)}   ${s.edge[i].slice(5)}`));
    }
    writeFileSync(join(SHOTS, "parity.txt"), report.join("\n") + "\n");
    console.log(report.filter((l) => !l.startsWith("  ")).join("\n"));
  }
} finally {
  await Promise.all([server[Symbol.asyncDispose](), browser?.close()]);
}

if (problems.length) {
  console.error(`\n${problems.length} problem(s):\n${problems.join("\n")}`);
  process.exit(1);
}
console.log(`\nNo console, page, HTTP or WebGL errors. Shots in ${SHOTS}`);
