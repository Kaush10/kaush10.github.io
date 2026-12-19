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

import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { homedir } from "node:os";
import { extname, join, normalize, resolve } from "node:path";
import { chromium } from "playwright-core";

const ROOT = resolve(import.meta.dirname, "..");
const OUT = join(ROOT, "out");
const SHOTS = join(ROOT, ".verify-shots");
const AUDIT = process.env.AUDIT_DIR ?? SHOTS;
const VINSKAL = "/projects/vinskal/";
const ROUTES = ["/", "/about/", "/links/", "/projects/", VINSKAL];
const RETIRED = ["/room/", "/notes/", "/work/"];
// Act 2's index, in order.
const ACT2_LINKS = ["/about/", VINSKAL, "/Kaushal_Rajesh_Resume.pdf", "/world/"];
const REF_DIR = process.env.HORIZON_REF_DIR ?? join(homedir(), "OpenBot", "Shared", "horizon-ref");
const CHROME = process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" };

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".webp": "image/webp", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".pdf": "application/pdf", ".ico": "image/x-icon", ".txt": "text/plain" };

function serve() {
  const server = createServer((req, res) => {
    const path = decodeURIComponent(new URL(req.url, "http://x").pathname);
    const [base, rel] = path.startsWith("/__ref/") ? [REF_DIR, path.slice(7)] : [OUT, path];
    let file = normalize(join(base, rel));
    if (!file.startsWith(base)) return res.writeHead(403).end();
    if (existsSync(file) && statSync(file).isDirectory()) file = join(file, "index.html");
    if (!existsSync(file)) return res.writeHead(404).end(readFileSync(join(OUT, "404.html")));
    res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream" });
    res.end(readFileSync(file));
  });
  return new Promise((ok) => server.listen(0, "127.0.0.1", () => ok(server)));
}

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

async function scrollToProgress(page, p) {
  await page.evaluate((p) => {
    const track = document.querySelector("main > div");
    const top = track.getBoundingClientRect().top + window.scrollY;
    window.scrollTo({ top: top + p * (track.offsetHeight - window.innerHeight), behavior: "instant" });
  }, p);
  await page.waitForTimeout(250); // allow the shader and text to paint
}


/** Scroll progress through the horizon's track, read from the page. */
const progressOf = (page) =>
  page.evaluate(() => {
    const t = document.querySelector("main > div");
    const top = t.getBoundingClientRect().top + window.scrollY;
    return (window.scrollY - top) / (t.offsetHeight - window.innerHeight);
  });
/** Drop the scroll at p, as a visitor letting go there would. */
const placeAt = (page, p) =>
  page.evaluate((p) => {
    const t = document.querySelector("main > div");
    const top = t.getBoundingClientRect().top + window.scrollY;
    window.scrollTo({ top: top + p * (t.offsetHeight - window.innerHeight), behavior: "instant" });
  }, p);
/** Sample progress every ~30ms for `ms`. */
async function track(page, ms) {
  const samples = [];
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    samples.push([Date.now() - t0, await progressOf(page)]);
    await page.waitForTimeout(30);
  }
  return samples;
}
/**
 * The rail pill every frame for `ms`: its rendered width and height, and its
 * centre's distance from the rail's top and bottom stops, in px.
 */
const samplePill = (page, ms) =>
  page.evaluate(
    (ms) =>
      new Promise((done) => {
        const pill = document.querySelector("[data-rail-thumb]");
        const rail = document.querySelector("[data-scroll-rail]");
        const out = [];
        const t0 = performance.now();
        const tick = (now) => {
          const r = pill.getBoundingClientRect();
          const rail_ = rail.getBoundingClientRect();
          const cy = r.top + r.height / 2;
          out.push({ t: now - t0, w: r.width, h: r.height, fromTop: cy - rail_.top, fromBottom: cy - rail_.bottom, p: (cy - rail_.top) / rail_.height });
          if (now - t0 < ms) requestAnimationFrame(tick);
          else done(out);
        };
        requestAnimationFrame(tick);
      }),
    ms,
  );
const fmt = (n) => n.toFixed(2);
const PILL_REST = { w: 12, h: 3 };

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
      const load = (src) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.src = src; });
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
  for (const [from, to, anchor] of [[0.04, 0.45, 0.28], [0.55, 0.95, 0.72]]) {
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

/** Mean level and grain (mean |neighbour step|) of a saved PNG, measured in Chrome. */
async function imageStats(browser, file) {
  const page = await browser.newPage();
  const data = readFileSync(file).toString("base64");
  const stats = await page.evaluate(async (data) => {
    const img = new Image();
    await new Promise((ok) => { img.onload = ok; img.src = `data:image/png;base64,${data}`; });
    const c = document.createElement("canvas");
    c.width = img.width; c.height = img.height;
    const g = c.getContext("2d"); g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data;
    const L = (i) => 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    let sum = 0, step = 0, lit = 0, n = 0;
    for (let y = 0; y < c.height - 1; y++) for (let x = 0; x < c.width - 1; x++) {
      const i = (y * c.width + x) * 4;
      const l = L(i);
      sum += l; n++; if (l > 40) lit++;
      step += Math.abs(l - L(i + 4)) + Math.abs(l - L(i + c.width * 4));
    }
    return { mean: sum / n, grain: step / (2 * n), lit: lit / n };
  }, data);
  await page.close();
  return stats;
}

const DESKTOP = { viewport: { width: 1440, height: 900 } };
const MOBILE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };

async function checkRooms(page, size) {
  const nav = page.getByRole("navigation", { name: "Rooms" });
  const hrefs = await nav.locator("a").evaluateAll((links) => links.map((a) => a.getAttribute("href")));
  const path = new URL(page.url()).pathname;
  if (hrefs.join() !== "/projects/,/about/,/world/,/links/") problems.push(`${size} ${path} rooms: ${hrefs}`);
  if (path !== "/" && !(await nav.locator(`a[href="/${path.split("/")[1]}/"][aria-current]`).isVisible()))
    problems.push(`${size} ${path} missing active room`);
}

async function checkProjects(page, size) {
  const label = `${size} /projects/`;
  await checkRooms(page, size);
  await page.mouse.move(0, 0);
  await page.waitForTimeout(450);
  const entry = page.locator(`main li:has(a[href="${VINSKAL}"])`);
  const preview = entry.locator("img");
  if (size === "desktop") {
    await page.locator("header nav a").last().focus();
    await page.keyboard.press("Tab");
    if (!await page.locator("main li a:focus").count()) problems.push(`${label} keyboard skips entries`);
    await page.locator("main li a:focus").blur();
    // Vinskal may no longer lead the index after the next publication.
    await entry.getByText("Vinskal", { exact: true }).hover();
    await page.mouse.move(0, 0);
    await page.waitForTimeout(650);
    if (!await preview.evaluate((img) => getComputedStyle(img.closest("a")).opacity === "1"))
      problems.push(`${label} hovering the title did not select Vinskal`);
  }
  await preview.evaluate((img) => img.decode());
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  if (overflow > 0 || !(await preview.isVisible()) || await page.locator("h1").innerText() !== "Projects")
    problems.push(`${label} invalid index, overflow ${overflow}px`);
  await page.screenshot({ path: join(AUDIT, `projects-${size}.png`), fullPage: true });
  const lens = entry.locator(".specimen-lens");
  if (size === "desktop") {
    const bounds = await preview.boundingBox();
    await preview.hover({ position: { x: bounds.width * .65, y: bounds.height * .29 } });
    await page.waitForTimeout(750);
    if (!await lens.evaluate((el) => getComputedStyle(el).opacity === "1" && getComputedStyle(el).clipPath.startsWith("circle(")))
      problems.push(`${label} lens did not engage`);
    await page.screenshot({ path: join(AUDIT, "projects-desktop-hover.png") });
    await preview.click();
  } else {
    if (await lens.isVisible()) problems.push(`${label} unexpected touch lens`);
    await preview.tap();
  }
  await page.waitForURL(origin + VINSKAL, { waitUntil: "networkidle" });
  await page.getByRole("link", { name: "← All projects" }).click();
  await page.waitForURL(origin + "/projects/", { waitUntil: "networkidle" });
  console.log(`${label} ${size === "desktop" ? "keyboard and pointer lens" : "inline touch preview"}, Vinskal and back, overflow ${overflow}px`);
}

async function checkInspector(page, size, images) {
  const label = `${size} inspector`;
  const dialog = page.getByRole("dialog", { name: "Vinskal screens" });
  const triggers = page.locator('main button[aria-haspopup="dialog"]');
  async function checkFrame(i) {
    await dialog.getByText(`0${i + 1} / 04`, { exact: true }).waitFor();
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
  await checkFrame(3);
  await page.keyboard.press("ArrowLeft");
  await checkFrame(2);
  const next = dialog.getByRole("button", { name: "Next screen" });
  if (size === "mobile") await next.tap();
  else await next.click();
  await checkFrame(3);
  await dialog.getByRole("button", { name: "1:1" }).click();
  if (!await dialog.locator("img").evaluate((el) => el.clientWidth === el.naturalWidth)) problems.push(`${label} zoom failed`);
  await dialog.getByRole("button", { name: "Fit" }).click();
  await dialog.locator("img").click();
  await page.waitForFunction(() => document.querySelector("dialog img").parentElement.scrollLeft > 0);
  await dialog.getByRole("button", { name: "Fit" }).click();
  await page.mouse.click(6, 300);
  await dialog.waitFor({ state: "hidden" });
  if (!await triggers.last().evaluate((el, y) => document.activeElement === el && scrollY === y, scroll))
    problems.push(`${label} lost focus or scroll position`);
  console.log(`${label} four screens, arrows, 1:1, fit, Escape, outside click and focus return`);
}

async function checkVinskal(page, size) {
  await checkRooms(page, size);
  const label = `${size} ${VINSKAL}`;
  const header = page.locator("main header");
  if (await header.locator("h1").innerText() !== "Vinskal") problems.push(`${label} missing title`);
  if (!/Founding Designer\s*\/\s*2026 — present/.test(await header.innerText()))
    problems.push(`${label} incorrect role or year`);
  for (const [name, href] of [["Try the demo", "https://vinskal.com/#/demo"], ["vinskal.com", "https://vinskal.com"]]) {
    const link = header.getByRole("link", { name, exact: true });
    if (!(await link.isVisible()) || await link.getAttribute("href") !== href)
      problems.push(`${label} missing or incorrect ${name} link`);
  }

  const specs = await page.locator("dl dd").allTextContents();
  if (specs.join("|") !== "Founding Designer|Product design, front-end architecture, and candidate telemetry|2026 — present")
    problems.push(`${label} incorrect specs: ${specs}`);
  const captions = await page.locator("figcaption").all();
  const images = await page.locator("main img").all();
  if (captions.length !== 3 || images.length !== 4) problems.push(`${label} expected a hero and three captioned screens`);
  for (const caption of captions) {
    if (await caption.evaluate((el) => el.offsetHeight > parseFloat(getComputedStyle(el).lineHeight) + 1))
      problems.push(`${label} caption wraps: ${await caption.innerText()}`);
  }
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
    if (!screen.loaded || !screen.inspectable || !screen.dark || !screen.src.endsWith(".webp")) problems.push(`${label} invalid screen: ${JSON.stringify(screen)}`);
  }
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(800);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  if (overflow > 0) problems.push(`${label} overflows by ${overflow}px`);
  await page.screenshot({ path: join(AUDIT, `vinskal-${size}.png`) });
  await page.screenshot({ path: join(AUDIT, `vinskal-${size}-full.png`), fullPage: true });
  await checkInspector(page, size, images);
  console.log(`${label} header, links, specs, ${images.length} dark screens at 2x, ${captions.length} captions, overflow ${overflow}px`);
}

// Exercise the shipped scroll handlers, including momentum after a single
// gesture and touch swipes that begin on the horizontal strip.
async function checkGestures(browser, origin) {
  for (const touch of [false, true]) {
    const page = await browser.newPage(touch ? MOBILE : DESKTOP);
    const label = touch ? "touch" : "wheel";
    watch(page, label);
    await page.goto(origin, { waitUntil: "networkidle" });
    const cdp = await page.context().newCDPSession(page);
    const swipe = async (dx, dy) => {
      const send = (type, t) => cdp.send("Input.dispatchTouchEvent", {
        type, touchPoints: t === null ? [] : [{ x: 265 + dx * t, y: 480 + dy * t }],
      });
      await send("touchStart", 0);
      for (let i = 1; i <= 4; i++) await send("touchMove", i / 4);
      await send("touchEnd", null);
    };
    const row = page.locator(".previews");
    const card = row.locator(`a[href="${VINSKAL}"]`);
    for (const [direction, target] of [[1, 0.5], [1, 1], [-1, 0.5], [-1, 0]]) {
      if (touch) await swipe(0, direction * -205);
      else {
        await page.mouse.wheel(0, direction * 900);
        for (const amount of [520, 300, 210, 130, 90, 40, 20, 8, 2]) {
          await page.mouse.wheel(0, direction * amount);
        }
      }
      // The glide is still moving at this point, with the destination legible.
      await page.waitForTimeout(430);
      const visible = await page.evaluate((target) => {
        const opacity = (selector) => Number(getComputedStyle(document.querySelector(selector)).opacity);
        const acts = [opacity("h1"), opacity('[data-act="2"]'), opacity('[data-act="3"]')];
        return acts.every((value, i) => value === Number(i === target * 2));
      }, target);
      if (!visible) problems.push(`${label}: wrong text visible approaching ${target}`);
      await page.waitForTimeout(160);
      const p = await progressOf(page);
      if (Math.abs(p - target) > 0.001) problems.push(`${label}: expected ${target}, got ${p}`);
      if (target !== 1) continue;

      const bounds = await card.boundingBox();
      if (!bounds || bounds.y < 0 || bounds.y + bounds.height > (await page.locator(".elsewhere-footer").boundingBox()).y)
        problems.push(`${label}: preview clipped or covers footer`);
      const titleFits = await card.locator(".preview-caption").evaluate((caption) => {
        const style = getComputedStyle(caption);
        return style.fontFamily === getComputedStyle(document.querySelector(".elsewhere h2")).fontFamily &&
          parseFloat(style.fontSize) >= 24 && caption.firstElementChild.scrollWidth <= caption.firstElementChild.clientWidth;
      });
      if (!titleFits) problems.push(`${label}: preview title too small, clipped, or in the wrong font`);
      if (touch) {
        await swipe(-190, 5);
        await page.waitForTimeout(500);
        if (await row.evaluate((el) => el.scrollLeft < 10) || await progressOf(page) !== 1)
          problems.push("Horizontal preview swipe moved the wrong axis");
      } else {
        await card.hover();
        await page.waitForTimeout(300);
        if (!await card.locator(".preview-alternate").evaluate((el) => getComputedStyle(el).opacity === "1"))
          problems.push("Vinskal hover preview missing");
      }
    }
    await page.keyboard.press("PageDown");
    await page.waitForTimeout(100);
    if (await progressOf(page) !== 0.5) problems.push("PageDown skipped the middle act");
    if (touch) {
      await page.setViewportSize({ width: 844, height: 390 });
      await page.waitForTimeout(200);
      if (await progressOf(page) !== 0.5) problems.push("Rotation lost the middle act");
      await page.setViewportSize(MOBILE.viewport);
      await page.waitForTimeout(200);
    }
    await page.keyboard.press("End");
    await page.waitForTimeout(100);
    if (touch) await card.tap();
    else await card.click();
    await page.waitForURL(origin + VINSKAL, { timeout: 4000 });
    await page.close();
    console.log(`${label}: all four section changes and Vinskal preview checked`);
  }
}

// A trackpad can start a new swipe before the old momentum stream ends.
// Reproduce gradual acceleration and direction changes, not just wheel notches.
async function checkTrackpad(browser, origin) {
  const page = await browser.newPage(DESKTOP);
  watch(page, "trackpad gestures");
  await page.goto(origin, { waitUntil: "networkidle" });
  const replay = (deltas) => page.evaluate(async (deltas) => {
    for (const deltaY of deltas) {
      const event = new WheelEvent("wheel", { deltaY, bubbles: true, cancelable: true });
      if (document.body.dispatchEvent(event)) window.scrollBy(0, deltaY);
      await new Promise((resolve) => setTimeout(resolve, 16));
    }
  }, deltas);
  const flick = [2, 8, 20, 45, 65, 54, 42, 36, 33, 28, 25, 18, 13, 9, 6, 5, 4, 3, 2, 2];
  const light = [1, 2, 4, 6, 8, 9, 10, 11, 10, 9, 7, 5, 4, 3, 2, 1];
  await replay(flick.slice(0, 9));
  const early = await progressOf(page);
  if (early < 0.04 || early > 0.24) problems.push(`trackpad: abrupt or delayed start at ${early}`);
  await replay([...flick.slice(9), ...Array(18).fill(1)]);
  if (await progressOf(page) !== 0.5) problems.push("trackpad: momentum missed the middle");
  await replay(light);
  await page.waitForTimeout(450);
  if (await progressOf(page) !== 1) problems.push("trackpad: second lighter swipe ignored");
  await replay(light.map((dy) => -dy));
  await page.waitForTimeout(450);
  if (await progressOf(page) !== 0.5) problems.push("trackpad: light upward swipe missed the middle");
  await replay(flick.slice(0, 12));
  await replay(light.map((dy) => -dy));
  await page.waitForTimeout(450);
  if (await progressOf(page) !== 0.5) problems.push("trackpad: mid-glide reversal failed");
  await replay(Array(16).fill(2));
  const slow = await progressOf(page);
  await page.waitForTimeout(950);
  if (slow <= 0.5 || slow >= 0.53 || await progressOf(page) !== 0.5)
    problems.push(`trackpad: fine scroll did not settle from ${slow}`);

  // A sustained drag around 210 px/s should follow the fingers even after
  // covering several times the distance of a short flick.
  const drag = Array.from({ length: 60 }, (_, i) => 3 + i % 2);
  await replay(drag);
  const moved = await page.evaluate(() => scrollY - innerHeight);
  if (Math.abs(moved - 210) > 1) problems.push(`trackpad: 210px manual drag moved ${moved}px`);
  await page.waitForTimeout(950);
  if (await progressOf(page) !== 0.5) problems.push("trackpad: manual drag missed the middle on release");

  // A little extra pressure, even after landing, still belongs to the
  // first swipe. A stray opposite tick should not release that swipe.
  for (const [name, extra] of [
    ["mid-glide bump", [9, 13, 18, 13, 9, 5, 3, 1]],
    ["continued pressure", [...Array(18).fill(4), 9, 12, 10, 9, 7, 6, 4, 2, 1]],
    ["direction jitter", [-1, 8, 12, 16, 10, 4, 1]],
  ]) {
    await page.keyboard.press("Home");
    await replay([...flick, ...extra]);
    await page.waitForTimeout(600);
    if (await progressOf(page) !== 0.5) problems.push(`trackpad: ${name} skipped the middle`);
  }
  await replay([4, 8, 10, 8, 3]);
  await page.waitForTimeout(950);
  if (await progressOf(page) !== 0.5) problems.push("trackpad: small nudge advanced a whole section");
  await page.keyboard.press("Home");
  await replay([110]);
  await page.waitForTimeout(170);
  await replay([54, 36, 20, 12, 6, 3]);
  await page.waitForTimeout(370);
  if (await progressOf(page) !== 0.5) problems.push("trackpad: delayed momentum skipped the middle");
  await page.mouse.move(355, 380);
  await page.mouse.wheel(2, 80);
  await page.waitForTimeout(105);
  await page.mouse.wheel(6, 3);
  await page.waitForTimeout(550);
  if (await progressOf(page) !== 1) problems.push("trackpad: diagonal drift interrupted a swipe");
  await page.locator(".previews").hover();
  await page.mouse.wheel(350, 0);
  await page.waitForTimeout(500);
  if (!await page.locator(".previews").evaluate((row) => row.scrollLeft > 0) || await progressOf(page) !== 1)
    problems.push("trackpad: horizontal swipe did not stay in preview strip");
  await page.close();
  console.log("Trackpad acceleration, momentum, second swipe, reversal and fine scroll checked");
}

const server = await serve();
const origin = `http://127.0.0.1:${server.address().port}`;
mkdirSync(SHOTS, { recursive: true });
mkdirSync(AUDIT, { recursive: true });
const ship = (from, to) => copyFileSync(join(SHOTS, from), join(AUDIT, to));
for (const route of RETIRED) if (existsSync(join(OUT, route))) problems.push(`out${route} is exported but ${route} is retired`);
for (const route of ROUTES) if (!existsSync(join(OUT, route, "index.html"))) problems.push(`out${route}index.html missing`);
const browser = await chromium.launch({ ...CHROME, args: ["--use-angle=default", "--ignore-gpu-blocklist"] });

try {
  const desktop = await browser.newPage(DESKTOP);
  watch(desktop, "desktop /");
  // Frames between the acts are parked with ?tune=1, which turns the scroll's
  // gravity off; the tuner panel itself is hidden from the shots.
  await desktop.goto(`${origin}/?tune=1`, { waitUntil: "networkidle" });
  await desktop.addStyleTag({ content: "[data-tuner]{display:none!important}" });
  await desktop.evaluate(() => document.fonts.ready);
  for (const p of [0, 0.28, 0.5, 0.72, 1]) {
    await scrollToProgress(desktop, p);
    await desktop.screenshot({ path: join(SHOTS, `desktop-${tag(p)}.png`) });
  }
  ship("desktop-p000.png", "act1.png");
  ship("desktop-p050.png", "act2-idle.png");
  ship("desktop-p100.png", "act3.png");
  const act3 = await desktop.evaluate(() => ({
    nav: [...document.querySelectorAll("header nav a")].map((a) => a.getAttribute("href")),
    cta: [...document.querySelectorAll("a")].filter((a) => a.textContent.trim() === "View links").map((a) => a.getAttribute("href")),
    heading: document.querySelectorAll("h2")[1]?.textContent,
    hrefs: [...document.querySelectorAll("a")].map((a) => a.getAttribute("href")),
  }));
  console.log(`act 3: heading "${act3.heading}", CTA View links -> ${act3.cta.join(", ")}, nav ${act3.nav.join(" ")}`);
  if (act3.heading !== "Elsewhere& links" || act3.cta.join() !== "/links/") problems.push(`/ act 3: ${JSON.stringify(act3)}`);
  if (act3.hrefs.some((h) => RETIRED.includes(h))) problems.push(`/ links to retired rooms: ${act3.hrefs}`);

  // Act 2 at its stop: the two-line statement over the four-row index.
  // Hovering a row dims its siblings and draws light along its hairline.
  await scrollToProgress(desktop, 0.5);
  const act2 = await desktop.evaluate(() => {
    const act = document.querySelector('[data-act="2"]');
    const r = act.querySelector("nav").getBoundingClientRect();
    return {
      lines: [...act.querySelectorAll("h2 > span")].map((s) => s.textContent),
      links: [...act.querySelectorAll("li a")].map((a) => [a.getAttribute("href"), a.getAttribute("target")]),
      width: Math.round(r.width),
    };
  });
  console.log(`act 2: "${act2.lines.join(" / ")}", index ${act2.links.map(([h]) => h).join(" ")}, ${act2.width}px wide`);
  if (act2.lines.join("|") !== "Design & systems at UIUC.|Founding designer at Vinskal.") problems.push(`act 2 heading: ${act2.lines}`);
  if (act2.links.map(([h]) => h).join() !== ACT2_LINKS.join() || act2.links.some(([, target], i) => target !== (i === 2 ? "_blank" : null)))
    problems.push(`act 2 index: ${JSON.stringify(act2.links)}`);
  if (act2.width > 576) problems.push(`act 2 column ${act2.width}px, wider than 36rem`);
  const vinskal = desktop.locator(`[data-act="2"] a[href="${VINSKAL}"]`);
  if (!(await vinskal.innerText()).includes("shipped product · live demo")) problems.push("act 2 Vinskal note changed");
  await vinskal.hover();
  await desktop.waitForTimeout(700);
  await desktop.screenshot({ path: join(AUDIT, "act2-hover.png") });
  const dim = await desktop.evaluate(() =>
    [...document.querySelectorAll('[data-act="2"] li a')].map((a) => Number(getComputedStyle(a).opacity).toFixed(2)),
  );
  console.log(`act 2 hover on 02: row opacities ${dim.join(" ")}`);
  if (dim.join() !== "0.32,1.00,0.32,0.32") problems.push(`act 2 hover should dim the other rows: ${dim}`);
  await desktop.mouse.move(10, 450);
  const webgl = await desktop.evaluate(() => {
    const c = document.querySelector("canvas");
    return c && c.style.visibility !== "hidden" && !!c.getContext("webgl2");
  });
  if (!webgl) problems.push("desktop /: WebGL canvas missing or hidden (fallback showing)");
  const overscroll = await desktop.evaluate(() =>
    [document.documentElement, document.body].map((el) => getComputedStyle(el).overscrollBehaviorY).join(","),
  );
  if (overscroll !== "none,none") problems.push(`/ should not rubber-band: overscroll-behavior-y ${overscroll}`);

  // The entire index should already be readable either side of centre.
  for (const p of [0.44, 0.56]) {
    await scrollToProgress(desktop, p);
    const ready = await desktop.locator('[data-act="2"]').evaluate((act) =>
      getComputedStyle(act).opacity === "1" &&
      [...act.querySelectorAll("li")].every((row) => getComputedStyle(row).pointerEvents === "auto")
    );
    if (!ready) problems.push(`Middle act not ready at ${p}`);
  }

  // Act 2's text only shows inside the eclipse: just outside it on either
  // side (coming back up from act 3 included), every part is invisible.
  for (const p of [ECLIPSE.start - 0.004, ECLIPSE.end + 0.004]) {
    await scrollToProgress(desktop, p);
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
  await mobile.goto(`${origin}/?tune=1`, { waitUntil: "networkidle" });
  await mobile.addStyleTag({ content: "[data-tuner]{display:none!important}" });
  await mobile.evaluate(() => document.fonts.ready);
  for (const p of [0, 0.5, 1]) {
    await scrollToProgress(mobile, p);
    await mobile.screenshot({ path: join(SHOTS, `mobile-${tag(p)}.png`) });
  }

  await scrollToProgress(mobile, 0.5);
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

  for (const [size, horizon] of [["desktop", desktop], ["mobile", mobile]]) {
    await checkRooms(horizon, size);
    await scrollToProgress(horizon, 0.5);
    await horizon.locator(`[data-act="2"] a[href="${VINSKAL}"]`).click();
    await horizon.waitForURL(origin + VINSKAL, { waitUntil: "networkidle" });
    await checkVinskal(horizon, size);
    await horizon.locator('header nav a[href="/projects/"]').click();
    await horizon.waitForURL(origin + "/projects/", { waitUntil: "networkidle" });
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
      if (route === "links" && hrefs.filter((h) => /^https?:|\.pdf$/.test(h)).length !== 6)
        problems.push("/links/ should list 6 links");
      if (route === "about" && await page.locator("html").getAttribute("data-theme") !== "dark")
        problems.push("/about/ should open in the dark theme");
      console.log(`${size} /${route}/: ${hrefs.length} links`);
      await page.close();
    }
  }

  // /about/'s hero: zoomed crops of a flat dark patch and of the wireframe's
  // edges, and a grain number (mean step between neighbouring pixels in the
  // dark patch, in 8-bit levels; ~0 is velvet, static reads as >1).
  const zoom = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  await zoom.goto(`${origin}/about/`, { waitUntil: "networkidle" });
  await zoom.waitForTimeout(3000);
  await zoom.screenshot({ path: join(SHOTS, "about-zoom-dark.png"), clip: { x: 90, y: 600, width: 360, height: 200 } });
  await zoom.screenshot({ path: join(SHOTS, "about-zoom-wireframe.png"), clip: { x: 420, y: 120, width: 400, height: 240 } });
  await zoom.close();
  const darkStats = await imageStats(browser, join(SHOTS, "about-zoom-dark.png"));
  console.log(`about dark patch: mean level ${darkStats.mean.toFixed(2)}, grain ${darkStats.grain.toFixed(2)}`);
  if (darkStats.grain > 0.5) problems.push(`/about/ hero is grainy: ${darkStats.grain.toFixed(2)} levels between neighbouring pixels`);

  // /about/'s entry, frame by frame from navigation.
  const entry = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const t0 = Date.now();
  await entry.goto(`${origin}/about/`, { waitUntil: "commit" });
  const entryLog = [];
  for (const at of [40, 120, 600, 1200, 1800, 2600, 4000]) {
    await entry.waitForTimeout(Math.max(0, at - (Date.now() - t0)));
    const file = `about-entry-${String(at).padStart(4, "0")}ms.png`;
    await entry.screenshot({ path: join(SHOTS, file) });
    const st = await imageStats(browser, join(SHOTS, file));
    const entered = await entry.evaluate(() => "entered" in document.documentElement.dataset);
    entryLog.push(`${at}ms mean ${st.mean.toFixed(1)} lit>40: ${(st.lit * 100).toFixed(1)}%${entered ? " entered" : ""}`);
    if (!entered && st.mean > 1) problems.push(`/about/ entry: before the scene is ready the page should be black, mean level ${st.mean.toFixed(1)} at ${at}ms`);
  }
  console.log(`about entry: ${entryLog.join(" | ")}`);
  await entry.close();


  await checkGestures(browser, origin);
  await checkTrackpad(browser, origin);

  // Fine scrolls still settle gently after the visitor lets go.
  const wells = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  watch(wells, "wells /");
  await wells.goto(`${origin}/`, { waitUntil: "networkidle" });
  const wellLog = [];
  for (const [from, to] of [[0.24, 0], [0.26, 0.5], [0.74, 0.5], [0.76, 1]]) {
    await placeAt(wells, from);
    const samples = await track(wells, 2600);
    const start = samples.find(([, p]) => Math.abs(p - from) > 0.002)?.[0];
    const settled = samples.find(([, p]) => Math.abs(p - to) < 0.002)?.[0];
    const end = samples[samples.length - 1][1];
    // Smooth: only ever moves toward the stop, never past it or back.
    const dir = Math.sign(to - from);
    const backwards = samples.slice(1).some(([, p], i) => (p - samples[i][1]) * dir < -0.0005);
    const overshoot = samples.some(([, p]) => (p - to) * dir > 0.002);
    wellLog.push(`${from} -> ${end.toFixed(4)} (starts ${start}ms, settles ${settled}ms)`);
    if (Math.abs(end - to) > 0.002) problems.push(`well ${from} -> ${to}: ended at ${end.toFixed(4)}`);
    if (start === undefined || start < 250) problems.push(`well ${from}: pull should wait for rest, started at ${start}ms`);
    if (backwards || overshoot) problems.push(`well ${from} -> ${to}: not smooth (backwards ${backwards}, overshoot ${overshoot})`);
    if (to === 0.5) {
      await wells.waitForTimeout(900);
      const act2 = await wells.evaluate(() => {
        const act = document.querySelector('[data-act="2"]');
        const links = [...act.querySelectorAll("li a")];
        const opacity = (el) => { let o = 1; for (let n = el; n; n = n.parentElement) o *= Number(getComputedStyle(n).opacity); return o; };
        const hits = links.map((link) => {
          const r = link.getBoundingClientRect();
          return link.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
        });
        return { min: Math.min(...[...act.querySelectorAll("h2 span")].map(opacity), ...links.map(opacity)), clickable: links.length === 4 && hits.every(Boolean) };
      });
      wellLog.push(`  act 2 at rest: min opacity ${act2.min.toFixed(3)}, all 4 links clickable ${act2.clickable}`);
      if (act2.min < 0.99 || !act2.clickable) problems.push(`act 2 not fully shown at p=0.5 after ${from}: ${JSON.stringify(act2)}`);
      await wells.screenshot({ path: join(SHOTS, `well-${tag(from)}-to-p050.png`) });
    }
  }

  // A wheel mid-pull stops it on the spot.
  await placeAt(wells, 0.3);
  let moving = false;
  for (let i = 0; i < 60 && !moving; i++) {
    await wells.waitForTimeout(25);
    moving = Math.abs((await progressOf(wells)) - 0.3) > 0.004;
  }
  await wells.evaluate(() => document.body.dispatchEvent(new WheelEvent("wheel", { deltaY: 1, bubbles: true })));
  const atWheel = await progressOf(wells);
  await wells.waitForTimeout(220);
  const after = await progressOf(wells);
  wellLog.push(`wheel mid-pull: pulling ${moving}, p ${atWheel.toFixed(4)} -> ${after.toFixed(4)} 220ms later`);
  if (!moving || Math.abs(after - atWheel) > 0.0015) problems.push(`wheel did not stop the pull: ${atWheel.toFixed(4)} -> ${after.toFixed(4)}`);

  // The pill. At rest on the top stop: the 12x3 horizontal bar.
  await placeAt(wells, 0);
  await wells.waitForTimeout(1500);
  const [rest] = await samplePill(wells, 0);
  // Gliding (the pull from 0.2 back to 0): a vertical droplet.
  await placeAt(wells, 0.2);
  const glideFrames = await samplePill(wells, 1700);
  const tallest = glideFrames.reduce((a, b) => (b.h > a.h ? b : a));
  // Wheel pushed into the top stop, then the bottom: flattened against the
  // end, its centre never more than the 1px press away from the stop.
  await wells.mouse.move(700, 450);
  const crashAt = async (edge) => {
    const frames = samplePill(wells, 600);
    await wells.waitForTimeout(60);
    await wells.mouse.wheel(0, edge === "top" ? -120 : 120);
    const f = await frames;
    const key = edge === "top" ? "fromTop" : "fromBottom";
    return {
      flattest: f.reduce((a, b) => (b.h < a.h ? b : a)),
      drift: Math.max(...f.map((x) => Math.abs(x[key]))),
      end: f[f.length - 1],
    };
  };
  const top = await crashAt("top");
  await placeAt(wells, 1);
  await wells.waitForTimeout(2200);
  const bottom = await crashAt("bottom");
  // A real flick into the top: the pill squashes as it arrives, not after.
  // Parked first at 0.15 with gravity off (?tune=1), so only the flick moves it.
  const flicker = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  watch(flicker, "flick /");
  await flicker.goto(`${origin}/?tune=1`, { waitUntil: "networkidle" });
  await placeAt(flicker, 0.15);
  await flicker.waitForTimeout(1800);
  await flicker.mouse.move(700, 450);
  const flickFrames = samplePill(flicker, 1400);
  await flicker.mouse.wheel(0, -900);
  const flick = await flickFrames;
  await flicker.close();
  const arrived = flick.find((f) => Math.abs(f.fromTop) < 2.5);
  const squashed = flick.find((f) => f.h < 2.6);
  const lag = arrived && squashed ? squashed.t - arrived.t : NaN;

  wellLog.push(`pill rest ${fmt(rest.w)}x${fmt(rest.h)}px, centre ${fmt(rest.fromTop)}px from top stop`);
  wellLog.push(`pill gliding: tallest ${fmt(tallest.w)}x${fmt(tallest.h)}px`);
  wellLog.push(`pill top crash: ${fmt(top.flattest.w)}x${fmt(top.flattest.h)}px, max centre drift ${fmt(top.drift)}px, back to ${fmt(top.end.w)}x${fmt(top.end.h)}`);
  wellLog.push(`pill bottom crash: ${fmt(bottom.flattest.w)}x${fmt(bottom.flattest.h)}px, max centre drift ${fmt(bottom.drift)}px, back to ${fmt(bottom.end.w)}x${fmt(bottom.end.h)}`);
  const flickFlat = flick.reduce((a, b) => (b.h < a.h ? b : a));
  wellLog.push(`pill flick into top: squash ${Number.isNaN(lag) ? "missing" : `${lag.toFixed(0)}ms after arriving within 2.5px`}, flattest ${fmt(flickFlat.w)}x${fmt(flickFlat.h)}px at ${flickFlat.t.toFixed(0)}ms (arrived ${arrived ? arrived.t.toFixed(0) : "never"}ms)`);
  if (Math.abs(rest.w - 12) > 0.3 || Math.abs(rest.h - 3) > 0.3 || Math.abs(rest.fromTop) > 0.6)
    problems.push(`pill at rest should be 12x3 on the stop: ${JSON.stringify(rest)}`);
  if (tallest.h < 6 || tallest.w > 9) problems.push(`pill did not stretch while gliding: ${fmt(tallest.w)}x${fmt(tallest.h)}`);
  for (const [edge, c] of [["top", top], ["bottom", bottom]]) {
    if (c.flattest.h > 2.3 || c.flattest.w < 15) problems.push(`pill did not squash at the ${edge}: ${fmt(c.flattest.w)}x${fmt(c.flattest.h)}`);
    if (c.drift > 1.6) problems.push(`pill left the ${edge} stop during the crash: ${fmt(c.drift)}px`);
    if (Math.abs(c.end.w - 12) > 0.3 || Math.abs(c.end.h - 3) > 0.3) problems.push(`pill did not settle after the ${edge} crash: ${fmt(c.end.w)}x${fmt(c.end.h)}`);
  }
  if (Number.isNaN(lag) || lag > 80) problems.push(`flick into the top: squash ${Number.isNaN(lag) ? "never came" : `came ${lag.toFixed(0)}ms late`}`);

  // Mac trackpad regression: a fast flick lands the real scroll at the bottom
  // while the pill is still mid-rail, and the trackpad's inertia keeps sending
  // decaying wheel events for ~0.9s. One crash, at the end, and a clean return.
  {
    const mac = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    watch(mac, "trackpad /");
    await mac.goto(`${origin}/?tune=1`, { waitUntil: "networkidle" });
    await placeAt(mac, 0.5);
    await mac.waitForTimeout(1800);
    const frames = samplePill(mac, 2200);
    await placeAt(mac, 1);
    await mac.evaluate(
      () =>
        new Promise((done) => {
          const t0 = performance.now();
          const id = setInterval(() => {
            const t = performance.now() - t0;
            if (t > 900) return clearInterval(id), done();
            window.dispatchEvent(new WheelEvent("wheel", { deltaY: 70 * Math.exp(-t / 280) + 1, bubbles: true }));
          }, 16);
        }),
    );
    const f = await frames;
    const midRail = f.filter((x) => x.p > 0.05 && x.p < 0.95);
    const widest = Math.max(...midRail.map((x) => x.w));
    // An impact is the height dropping into a squash after being at rest or stretched.
    let impacts = 0;
    let armed = true;
    for (const x of f) {
      if (armed && x.h < 2.4) {
        impacts++;
        armed = false;
      }
      if (!armed && x.h > 2.85) armed = true;
    }
    const firstSquash = f.findIndex((x) => x.h < 2.4);
    const recovery = firstSquash >= 0 ? f.slice(firstSquash) : [];
    const puff = recovery.length ? Math.max(...recovery.map((x) => x.h)) : NaN;
    const end = f[f.length - 1];

    // After a 250ms pause, a fresh push into the same end squashes once more.
    await mac.waitForTimeout(250);
    const fresh = samplePill(mac, 700);
    await mac.waitForTimeout(40);
    await mac.evaluate(() => window.dispatchEvent(new WheelEvent("wheel", { deltaY: 40, bubbles: true })));
    const g = await fresh;
    const freshFlat = g.reduce((a, b) => (b.h < a.h ? b : a));
    const freshEnd = g[g.length - 1];
    await mac.close();

    wellLog.push(`trackpad flick: widest mid-rail ${fmt(widest)}px, impacts ${impacts}, tallest in recovery ${fmt(puff)}px, rests ${fmt(end.w)}x${fmt(end.h)}`);
    wellLog.push(`trackpad fresh push after 250ms: ${fmt(freshFlat.w)}x${fmt(freshFlat.h)}px, back to ${fmt(freshEnd.w)}x${fmt(freshEnd.h)}`);
    if (widest > PILL_REST.w + 0.5) problems.push(`trackpad flick: crashed mid-rail (width ${fmt(widest)}px)`);
    if (impacts !== 1) problems.push(`trackpad flick: ${impacts} impacts, expected exactly 1`);
    if (!(puff <= PILL_REST.h + 0.4)) problems.push(`trackpad flick: rebound puffed to ${fmt(puff)}px tall`);
    if (Math.abs(end.w - 12) > 0.3 || Math.abs(end.h - 3) > 0.3) problems.push(`trackpad flick: did not settle (${fmt(end.w)}x${fmt(end.h)})`);
    if (freshFlat.h > 2.4 || Math.abs(freshEnd.w - 12) > 0.3) problems.push(`fresh push after a pause: ${fmt(freshFlat.w)}x${fmt(freshFlat.h)}, ended ${fmt(freshEnd.w)}x${fmt(freshEnd.h)}`);
  }
  await wells.close();

  // Tuning mode parks wherever it is left.
  const parked = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await parked.goto(`${origin}/?tune=1`, { waitUntil: "networkidle" });
  await placeAt(parked, 0.28);
  await parked.waitForTimeout(2000);
  const parkedAt = await progressOf(parked);
  wellLog.push(`?tune=1 at 0.28: ${parkedAt.toFixed(4)} after 2s`);
  if (Math.abs(parkedAt - 0.28) > 0.001) problems.push(`?tune=1 should park at 0.28, drifted to ${parkedAt.toFixed(4)}`);
  await parked.close();
  for (const line of wellLog) console.log(line);

  // The pill at rest on each act, side by side.
  {
    const strip = await browser.newPage({ viewport: { width: 3 * 220 + 24, height: 660 } });
    const crops = ["p000", "p050", "p100"].map((t) => `<div style="width:220px;height:660px;overflow:hidden;position:relative"><img src="data:image/png;base64,${readFileSync(join(SHOTS, `desktop-${t}.png`)).toString("base64")}" style="position:absolute;left:-2660px;top:-720px;transform:scale(2);transform-origin:0 0;image-rendering:pixelated"></div>`);
    await strip.setContent(`<body style="margin:0;background:#f0f;display:flex;gap:12px">${crops.join("")}</body>`);
    await strip.screenshot({ path: join(SHOTS, "rail-crops.png") });
    await strip.close();
  }

  // The horizon must never inherit /about/'s lamp: set it to light there, then load /.
  const iso = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await iso.goto(`${origin}/about/`);
  await iso.evaluate(() => localStorage.setItem("theme", "light"));
  await iso.goto(`${origin}/`, { waitUntil: "networkidle" });
  const filter = await iso.evaluate(() => getComputedStyle(document.documentElement).filter + "|" + (document.documentElement.dataset.theme ?? ""));
  if (filter !== "none|") problems.push(`/ inherits /about/ theme: filter|data-theme = ${filter}`);
  await iso.close();

  // Reduced motion: still renders, scrolls straight to the frame (no spring).
  const still = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
  watch(still, "reduced-motion /");
  await still.goto(`${origin}/`, { waitUntil: "networkidle" });
  await scrollToProgress(still, 0.5);
  await still.screenshot({ path: join(SHOTS, "reduced-motion-p050.png") });
  await still.goto(origin + "/projects/", { waitUntil: "networkidle" });
  await still.locator(`main a[href="${VINSKAL}"]`).first().hover();
  await still.locator(`main a[href="${VINSKAL}"] img`).hover();
  if (await still.locator(".specimen-lens").first().isVisible() || await still.evaluate(() => document.getAnimations().length))
    problems.push("reduced motion: index lens or animation active");
  await still.goto(origin + VINSKAL, { waitUntil: "networkidle" });
  await still.locator('button[aria-haspopup="dialog"]').first().click();
  await still.getByRole("dialog").waitFor();
  if (await still.evaluate(() => document.getAnimations().length)) problems.push("reduced motion: inspector animated");
  await still.getByRole("button", { name: "Close" }).click();
  await still.getByRole("dialog").waitFor({ state: "hidden" });
  await still.close();

  // No WebGL at all: the canvas hides and the CSS stage still goes bone -> midnight -> bone.
  const noGl = await chromium.launch({ ...CHROME, args: ["--disable-3d-apis"] });
  const flat = await noGl.newPage({ viewport: { width: 1440, height: 900 } });
  flat.on("pageerror", (err) => problems.push(`no-webgl / pageerror: ${err.message}`));
  await flat.goto(`${origin}/`, { waitUntil: "networkidle" });
  const stage = [];
  for (const p of [0, 0.5, 1]) {
    await scrollToProgress(flat, p);
    stage.push(await flat.evaluate(() => getComputedStyle(document.querySelector("main .sticky > div")).backgroundColor));
    await flat.screenshot({ path: join(SHOTS, `no-webgl-${tag(p)}.png`) });
  }
  const hidden = await flat.evaluate(() => document.querySelector("canvas").style.visibility === "hidden");
  if (!hidden || stage.join() !== "rgb(238, 238, 234),rgb(9, 8, 16),rgb(238, 238, 234)")
    problems.push(`no-webgl fallback: canvas hidden=${hidden}, stage ${stage.join(" | ")}`);
  await noGl.close();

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
  await browser.close();
  server.close();
}

if (problems.length) {
  console.error(`\n${problems.length} problem(s):\n${problems.join("\n")}`);
  process.exit(1);
}
console.log(`\nNo console, page, HTTP or WebGL errors. Shots in ${SHOTS}`);
