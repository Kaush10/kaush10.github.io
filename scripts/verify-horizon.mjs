// Visual check for the rooms, run against the static export:
//
//   npm run build && node scripts/verify-horizon.mjs
//
// Serves out/, drives Chrome through the horizon's scroll and the other rooms,
// writes screenshots to .verify-shots/, and fails on any console error,
// page error or WebGL shader error. When the reference frames are present
// (HORIZON_REF_DIR, default ~/OpenBot/Shared/horizon-ref) it also scores each
// act against its frame: mean RGB distance over a grid that skips text, plus
// the centre and edge colour columns side by side.

import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { homedir } from "node:os";
import { extname, join, normalize, resolve } from "node:path";
import { chromium } from "playwright-core";

const ROOT = resolve(import.meta.dirname, "..");
const OUT = join(ROOT, "out");
const SHOTS = join(ROOT, ".verify-shots");
const REF_DIR = process.env.HORIZON_REF_DIR ?? join(homedir(), "OpenBot", "Shared", "horizon-ref");
const CHROME = process.env.CHROME_PATH ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".pdf": "application/pdf", ".ico": "image/x-icon", ".txt": "text/plain" };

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
    // Failed loads are reported with their URL by the response listener below.
    if (text.startsWith("Failed to load resource")) return;
    if (msg.type() === "error" || /THREE\.WebGL|GL_INVALID|WebGL: /i.test(text)) problems.push(`${label} console.${msg.type()}: ${text}`);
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
  await page.waitForTimeout(1600); // the scroll spring settles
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

const server = await serve();
const origin = `http://127.0.0.1:${server.address().port}`;
mkdirSync(SHOTS, { recursive: true });
const browser = await chromium.launch({ executablePath: CHROME, args: ["--use-angle=default", "--ignore-gpu-blocklist"] });

try {
  const desktop = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  watch(desktop, "desktop /");
  await desktop.goto(`${origin}/`, { waitUntil: "networkidle" });
  await desktop.evaluate(() => document.fonts.ready);
  for (const p of [0, 0.28, 0.5, 0.72, 1]) {
    await scrollToProgress(desktop, p);
    await desktop.screenshot({ path: join(SHOTS, `desktop-${tag(p)}.png`) });
  }
  const webgl = await desktop.evaluate(() => {
    const c = document.querySelector("canvas");
    return c && c.style.visibility !== "hidden" && !!c.getContext("webgl2");
  });
  if (!webgl) problems.push("desktop /: WebGL canvas missing or hidden (fallback showing)");

  // Act 2's text only shows inside the eclipse: just outside it on either
  // side (coming back up from act 3 included), every part is invisible.
  for (const p of [ECLIPSE.start - 0.004, ECLIPSE.end + 0.004]) {
    await scrollToProgress(desktop, p);
    const visible = await desktop.evaluate(() =>
      [...document.querySelectorAll("h2")[0].querySelectorAll("span"), document.querySelectorAll("h2")[0].parentElement.querySelector('a[href="/room/"]')]
        .map((el) => { let o = 1; for (let n = el; n; n = n.parentElement) o *= Number(getComputedStyle(n).opacity); return o; })
        .reduce((a, b) => Math.max(a, b), 0),
    );
    if (visible > 0.01) problems.push(`act 2 text shows outside the eclipse at p=${p.toFixed(3)} (opacity ${visible.toFixed(2)})`);
  }
  await desktop.screenshot({ path: join(SHOTS, "desktop-eclipse-exit.png") });

  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  watch(mobile, "mobile /");
  await mobile.goto(`${origin}/`, { waitUntil: "networkidle" });
  await mobile.evaluate(() => document.fonts.ready);
  for (const p of [0, 0.5, 1]) {
    await scrollToProgress(mobile, p);
    await mobile.screenshot({ path: join(SHOTS, `mobile-${tag(p)}.png`) });
  }

  // One image of the three phone frames, for reviewing at a glance.
  const strip = await browser.newPage({ viewport: { width: 1210, height: 844 } });
  const imgs = ["p000", "p050", "p100"].map((t) => `<img src="data:image/png;base64,${readFileSync(join(SHOTS, `mobile-${t}.png`)).toString("base64")}" style="width:390px;height:844px">`);
  await strip.setContent(`<body style="margin:0;background:#222;display:flex;gap:20px">${imgs.join("")}</body>`);
  await strip.screenshot({ path: join(SHOTS, "mobile-strip.png") });
  await strip.close();

  for (const route of ["room", "notes", "links"]) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    watch(page, `/${route}/`);
    await page.goto(`${origin}/${route}/`, { waitUntil: "networkidle" });
    await page.waitForTimeout(route === "room" ? 2500 : 400);
    await page.screenshot({ path: join(SHOTS, `${route}.png`) });
    if (route === "room") {
      const theme = await page.evaluate(() => document.documentElement.dataset.theme);
      if (theme !== "dark") problems.push(`/room/: expected data-theme=dark, got ${theme}`);
    }
    await page.close();
  }

  // The room's hero: zoomed crops of a flat dark patch and of the wireframe's
  // edges, and a grain number (mean step between neighbouring pixels in the
  // dark patch, in 8-bit levels; ~0 is velvet, static reads as >1).
  const zoom = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  await zoom.goto(`${origin}/room/`, { waitUntil: "networkidle" });
  await zoom.waitForTimeout(3000);
  await zoom.screenshot({ path: join(SHOTS, "room-zoom-dark.png"), clip: { x: 90, y: 600, width: 360, height: 200 } });
  await zoom.screenshot({ path: join(SHOTS, "room-zoom-wireframe.png"), clip: { x: 420, y: 120, width: 400, height: 240 } });
  await zoom.close();
  const darkStats = await imageStats(browser, join(SHOTS, "room-zoom-dark.png"));
  console.log(`room dark patch: mean level ${darkStats.mean.toFixed(2)}, grain ${darkStats.grain.toFixed(2)}`);
  if (darkStats.grain > 0.5) problems.push(`/room/ hero is grainy: ${darkStats.grain.toFixed(2)} levels between neighbouring pixels`);

  // The room's entry, frame by frame from navigation.
  const entry = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const t0 = Date.now();
  await entry.goto(`${origin}/room/`, { waitUntil: "commit" });
  const entryLog = [];
  for (const at of [40, 120, 600, 1200, 1800, 2600, 4000]) {
    await entry.waitForTimeout(Math.max(0, at - (Date.now() - t0)));
    const file = `room-entry-${String(at).padStart(4, "0")}ms.png`;
    await entry.screenshot({ path: join(SHOTS, file) });
    const st = await imageStats(browser, join(SHOTS, file));
    const entered = await entry.evaluate(() => "entered" in document.documentElement.dataset);
    entryLog.push(`${at}ms mean ${st.mean.toFixed(1)} lit>40: ${(st.lit * 100).toFixed(1)}%${entered ? " entered" : ""}`);
    if (!entered && st.mean > 1) problems.push(`/room/ entry: before the scene is ready the page should be black, mean level ${st.mean.toFixed(1)} at ${at}ms`);
  }
  console.log(`room entry: ${entryLog.join(" | ")}`);
  await entry.close();

  // The horizon must never inherit the room's lamp: set it to light there, then load /.
  const iso = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await iso.goto(`${origin}/room/`);
  await iso.evaluate(() => localStorage.setItem("theme", "light"));
  await iso.goto(`${origin}/`, { waitUntil: "networkidle" });
  const filter = await iso.evaluate(() => getComputedStyle(document.documentElement).filter + "|" + (document.documentElement.dataset.theme ?? ""));
  if (filter !== "none|") problems.push(`/ inherits room theme: filter|data-theme = ${filter}`);
  await iso.close();

  // Reduced motion: still renders, scrolls straight to the frame (no spring).
  const still = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
  watch(still, "reduced-motion /");
  await still.goto(`${origin}/`, { waitUntil: "networkidle" });
  await scrollToProgress(still, 0.5);
  await still.screenshot({ path: join(SHOTS, "reduced-motion-p050.png") });
  await still.close();

  // No WebGL at all: the canvas hides and the CSS stage still goes bone -> midnight -> bone.
  const noGl = await chromium.launch({ executablePath: CHROME, args: ["--disable-3d-apis"] });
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
console.log(`\nNo console, page or WebGL errors. Shots in ${SHOTS}`);
