// Renders the homepage strip and project index prints into public/prints/.
//
//   node scripts/render-prints.mjs                 # all fourteen
//   node scripts/render-prints.mjs corp thock-co-alt
//   node scripts/render-prints.mjs --sheet <dir>   # also write a contact sheet
//
// Each print is one HTML composition at 1700 × 1096 (twice the strip's
// 850 × 548 slot), shot in Chrome and encoded to WebP by Chrome itself, so it
// needs no image library. Photo prints crop the case-study images in
// src/content/projects/; interface prints are rebuilt at print scale.
// The Corp prints use the agent portraits: point CORP_AVATARS at the folder
// that holds S59.svg, S60.svg… or they are skipped.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright-core";

const ROOT = resolve(import.meta.dirname, "..");
const PROJECTS = join(ROOT, "src", "content", "projects");
const OUT = join(ROOT, "public", "prints");
const W = 1700;
const H = 1096;
const CHROME = process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" };
const FONTS = "https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600&family=Geist+Mono:wght@400;500&family=Inter:wght@400;500;600&family=Cormorant+Garamond:wght@500&family=Source+Serif+4:opsz,wght@8..60,400&display=block";

const dataUri = (file, type = "image/webp") => `data:${type};base64,${readFileSync(file).toString("base64")}`;
const shot = (rel) => dataUri(join(PROJECTS, rel));

/** A portrait's full-size artwork, without the SVG wrapper or its title. */
function portrait(id) {
  const svg = readFileSync(join(process.env.CORP_AVATARS, `${id}.svg`), "utf8");
  const [, type, data] = svg.match(/href="data:image\/(\w+);base64,([^"]+)"/);
  return `data:image/${type};base64,${data}`;
}

/** Fill the print with a region of a source image, given in its own pixels. */
function crop(rel, srcWidth, { x, y, w }, filter = "none") {
  const k = W / w;
  return `<div style="position:absolute;inset:0;background:url(${shot(rel)}) no-repeat;
    background-size:${srcWidth * k}px auto;background-position:${-x * k}px ${-y * k}px;filter:${filter}"></div>`;
}

/** Place a region of a source image at (left, top) with scale k, multiplied onto the backdrop. */
function cutout(rel, srcWidth, { x, y, w, h }, { left, top, k }) {
  return `<div style="position:absolute;left:${left}px;top:${top}px;width:${w * k}px;height:${h * k}px;
    background:url(${shot(rel)}) no-repeat;background-size:${srcWidth * k}px auto;
    background-position:${-x * k}px ${-y * k}px;mix-blend-mode:multiply"></div>`;
}

const icon = {
  check: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>`,
  spark: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.5l1.9 6.1 6.1 1.9-6.1 1.9L12 18.5l-1.9-6.1L4 10.5l6.1-1.9z"/></svg>`,
  target: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1" fill="currentColor"/></svg>`,
  office: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M4 20V6l8-3v17M12 9h8v11M4 20h16M7 8h2M7 12h2M7 16h2M15 13h2M15 17h2"/></svg>`,
  pin: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M12 21s-6.5-6.2-6.5-11a6.5 6.5 0 0113 0c0 4.8-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/></svg>`,
  working: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1" opacity=".9"/></svg>`,
};

// --- Vinskal ---------------------------------------------------------------

const vinskalMatch = () => {
  const rows = [
    ["spark", "You have most of the skills it asks for", true],
    ["target", "Close to work you’re targeting"],
    ["office", "Hybrid or remote"],
    ["pin", "In one of your places"],
  ];
  return `<style>
    body{background:radial-gradient(ellipse 60% 55% at 22% 22%,#16181c 0%,#0c0d10 70%);color:#f1f1f3;font-family:Geist,sans-serif}
    .top{position:absolute;left:140px;right:140px;top:104px;display:flex;align-items:center;gap:84px}
    .score{display:grid;grid-template-columns:auto 12px;column-gap:34px;align-items:end}
    .num{font:500 300px/.74 "Geist Mono",monospace;letter-spacing:-.06em;color:#5fe9b5}
    .bar{width:12px;height:222px;background:#5fe9b5;border-radius:2px}
    .strong{grid-column:1;justify-self:end;margin-top:40px;font:500 40px/1 "Geist Mono",monospace;letter-spacing:.22em;color:#5fe9b5}
    h2{font-weight:600;font-size:76px;letter-spacing:-.025em}
    .met{display:flex;align-items:center;gap:24px;margin-top:20px;font-size:46px;color:#8d8e96}
    .seg{display:flex;align-items:center;gap:12px}.seg i{width:60px;height:14px;border-radius:2px;background:#5fe9b5}
    .rows{position:absolute;left:140px;right:140px;top:520px}
    .row{display:flex;align-items:center;gap:34px;height:108px;padding:0 40px;border-radius:16px;font-size:46px;color:#e9e9ec}
    .row+.row{margin-top:8px}
    .row svg{width:46px;height:46px;flex:none;color:#8d8e96}
    .row .ok{margin-left:auto;color:#5fe9b5;width:48px;height:48px}
    .row.hi{background:#14221e;box-shadow:inset 6px 0 #5fe9b5;color:#fff}
    .row.hi svg:first-child{color:#5fe9b5}
    .badge{margin-left:auto;font:500 30px/1 "Geist Mono",monospace;letter-spacing:.06em;color:#c9cbd1;border:2px solid #3a3d44;border-radius:8px;padding:12px 16px}
    .badge+.ok{margin-left:0}
  </style>
  <div class="top">
    <div class="score"><div class="num">94</div><div class="bar"></div><div class="strong">STRONG</div></div>
    <div><h2>How you line up</h2><div class="met">4 of 4 met <span class="seg"><i></i><i></i><i></i><i></i></span></div></div>
  </div>
  <div class="rows">
    ${rows.map(([name, text, hi]) => `<div class="row${hi ? " hi" : ""}">${icon[name]}<span>${text}</span>${hi ? `<span class="badge">HIGH IMPACT</span>` : ""}<span class="ok">${icon.check}</span></div>`).join("")}
  </div>`;
};

const vinskalLetter = () => `<style>
    body{background:#09090b;color:#ededf0;font-family:Geist,sans-serif}
    .head{position:absolute;left:170px;right:170px;top:118px;display:flex;align-items:center;justify-content:space-between}
    .title{font-size:58px;font-weight:600;letter-spacing:-.02em}.title span{color:#7c7c86;font-weight:400}
    .tailor{display:flex;align-items:center;gap:16px;height:96px;padding:0 38px;border:2px solid #f02484;border-radius:14px;color:#ff4f9b;font-size:44px;font-weight:600;background:#f024840f}
    .tailor svg{width:38px;height:38px}
    .by{position:absolute;left:170px;top:258px;display:flex;align-items:center;gap:16px;font-size:42px;color:#8a8a93}
    .by svg{width:36px;height:36px;color:#f02484}.by b{color:#ededf0;font-weight:600}
    .page{position:absolute;left:170px;right:170px;top:372px;bottom:-40px;background:#161619;border:2px solid #232328;border-radius:18px;padding:80px 116px;
      font:400 60px/1.6 "Source Serif 4",Georgia,serif;color:#e6e6ea}
    .page p+p{margin-top:40px}
    u{text-decoration:underline dotted #f884bc;text-decoration-thickness:4px;text-underline-offset:16px}
    .fade{position:absolute;left:0;right:0;bottom:0;height:300px;background:linear-gradient(transparent,#09090b 92%)}
  </style>
  <div class="head"><div class="title">Cover letter <span>for OpenAI</span></div><div class="tailor">${icon.spark}Tailor</div></div>
  <div class="by">${icon.spark}<b>Tailored by Vinskal</b> · run 1 of 2</div>
  <div class="page">
    <p>Hello OpenAI Dots team,</p>
    <p>Keeping someone oriented while work runs <u>asynchronously in the background</u> is one of the more <u>interesting frontend problems right now.</u></p>
  </div>
  <div class="fade"></div>`;

// --- Corp ------------------------------------------------------------------

const corpBase = `body{background:radial-gradient(ellipse 80% 70% at 50% 45%,#10131c 0%,#090a0d 70%);color:#f3f3f5;font-family:Inter,sans-serif}
  .pfp{border-radius:50%;background-size:cover;background-position:center;flex:none}`;

/** A Heartbeat-style step trace: shipped blocks rising off a quiet baseline. */
function heartbeat(width, height) {
  const cols = [.2, .85, .3, .7, .25, .9, .35, .6, .2, .8, .4, .95];
  const step = width / cols.length;
  let d = `M0 ${height}`;
  cols.forEach((v, i) => {
    const x0 = i * step + step * .18;
    const x1 = (i + 1) * step - step * .18;
    const y = height - v * height;
    d += ` L${x0.toFixed(1)} ${height} L${x0.toFixed(1)} ${y.toFixed(1)} L${x1.toFixed(1)} ${y.toFixed(1)} L${x1.toFixed(1)} ${height}`;
  });
  d += ` L${width} ${height}`;
  return d;
}

const corpWorking = () => {
  const trace = heartbeat(686, 120);
  return `<style>${corpBase}
    .hero{position:absolute;left:150px;top:243px;width:500px;height:500px;box-shadow:0 0 0 10px #090a0d,0 0 0 16px #3d6fc7,0 40px 140px #2c62b466}
    .status{position:absolute;left:556px;top:648px;width:56px;height:56px;border-radius:50%;background:#8aa9f2;box-shadow:0 0 0 12px #090a0d,0 0 30px #8aa9f2}
    .card{position:absolute;left:760px;right:130px;top:200px;height:696px;padding:58px 62px;border-radius:44px;border:2px solid #2c62b4aa;overflow:hidden;
      background:linear-gradient(160deg,#111a2e 0%,#0a0d15 62%);box-shadow:0 50px 120px #0009}
    .who{display:flex;align-items:baseline;gap:20px;font-size:46px;font-weight:600}.who span{color:#8a8b95;font-weight:400;font-size:42px}
    .task{margin:24px 0 42px;font-size:80px;line-height:1.04;font-weight:600;letter-spacing:-.028em}
    .pill{display:inline-flex;align-items:center;gap:18px;height:88px;padding:0 36px 0 18px;border-radius:44px;background:#161a26;border:2px solid #2d3650;font-size:42px;font-weight:600}
    .pill i{display:grid;place-items:center;width:56px;height:56px;border-radius:50%;background:#232a3d;color:#a9c0ff}.pill i svg{width:34px}
    .pill span{color:#8a8b95;font-weight:400}
    .beat{position:absolute;left:62px;bottom:62px;width:686px;height:120px;overflow:visible}
    .end{position:absolute;left:734px;bottom:168px;width:28px;height:28px;border-radius:50%;background:#8aa9f2;box-shadow:0 0 24px #8aa9f2}
  </style>
  <div class="pfp hero" style="background-image:url(${portrait("S65")})"></div>
  <div class="status"></div>
  <div class="card">
    <div class="who">Mara Ellis <span>Builder</span></div>
    <div class="task">Keep the last open notebook</div>
    <div class="pill"><i>${icon.working}</i>Working <span>3m 3s</span></div>
    <svg class="beat" viewBox="0 0 686 120" fill="none"><path d="${trace}" stroke="#c9d6f7" stroke-opacity=".55" stroke-width="3" style="filter:drop-shadow(0 0 8px #8aa9f2)"/></svg>
    <span class="end"></span>
  </div>`;
};

const corpRelease = () => {
  const seats = [["S65", "#3d6fc7"], ["S60", "#d87858"], ["S61", "#3d6fc7"]];
  return `<style>${corpBase}
    .seats{position:absolute;left:0;right:0;top:150px;display:flex;justify-content:center;align-items:center;gap:40px}
    .seats .pfp{width:280px;height:280px;box-shadow:0 0 0 10px #0b0c11,0 0 0 16px var(--ring),0 30px 90px #000a}
    .free{width:280px;height:280px;border-radius:50%;border:5px dashed #2e3240;display:grid;place-items:center;color:#4a4f60;font-size:44px}
    .label{position:absolute;left:0;right:0;top:500px;text-align:center;font-size:46px;color:#8a8b95}.label b{color:#f3f3f5;font-weight:600}
    .train{position:absolute;left:130px;right:130px;top:680px;height:184px;border-radius:92px;border:2px solid #262a36;
      background:linear-gradient(180deg,#14161d,#0c0d12);display:flex;align-items:center;gap:24px;padding:0 62px;box-shadow:0 40px 100px #0008}
    .dot{width:30px;height:30px;border-radius:50%;background:#8aa9f2;box-shadow:0 0 24px #8aa9f2;flex:none}
    .ship{font-size:48px;font-weight:600}.what{font-size:48px;color:#a3a4ad;white-space:nowrap}
    .bars{margin-left:auto;display:flex;gap:12px}.bars i{width:60px;height:10px;border-radius:5px;background:#2b2e38}.bars i:first-child{background:linear-gradient(90deg,#8aa9f2 55%,#2b2e38 55%)}
    .time{font:500 48px/1 "Geist Mono",monospace;color:#d7d8de;margin-left:8px}
  </style>
  <div class="seats">${seats.map(([id, ring]) => `<div class="pfp" style="--ring:${ring};background-image:url(${portrait(id)})"></div>`).join("")}<div class="free">Free</div></div>
  <div class="label"><b>3 of 4 seats</b> working</div>
  <div class="train"><span class="dot"></span><span class="ship">Shipping</span><span class="what">Keep the last open notebook</span>
    <span class="bars"><i></i><i></i><i></i></span><span class="time">0:05</span></div>`;
};

// --- Ridu Station ----------------------------------------------------------

const stone = `body{background:radial-gradient(ellipse 75% 80% at 50% 42%,#f3f2ee 0%,#e4e2dc 80%)}`;

const riduBezel = () => `<style>${stone}</style>
  ${cutout("ridu-station/hero-light.webp", 2560, { x: 0, y: 0, w: 2560, h: 1380 }, { left: 145, top: 155, k: 1410 / 2560 })}`;

const riduGlance = () => `<style>${stone}</style>
  ${cutout("ridu-station/glance-dark.webp", 2560, { x: 1530, y: 20, w: 1010, h: 580 }, { left: 120, top: 290, k: .8 })}
  ${cutout("ridu-station/glance-dark.webp", 2560, { x: 1630, y: 670, w: 820, h: 940 }, { left: 1000, top: 160, k: .8 })}`;

// --- ThorDDD ---------------------------------------------------------------

function thor(dark) {
  const c = dark
    ? { bg: "radial-gradient(ellipse 80% 80% at 35% 45%,#28282b 0%,#1b1b1d 75%)", shell: "#2c2c2f", edge: "#3d3d42", text: "#f2f2f2", sub: "#a1a1a6", pill: "#173b23", pillText: "#4fdc7c", rule: "#333338", key: "#2a2a2e", keyEdge: "#57575d", shadow: "#0009" }
    : { bg: "radial-gradient(ellipse 80% 80% at 35% 45%,#fbfbfb 0%,#ebebeb 75%)", shell: "#2b2b2d", edge: "#2b2b2d", text: "#1b1b1b", sub: "#6b6b70", pill: "#e3f5e8", pillText: "#11883a", rule: "#dedede", key: "#ffffff", keyEdge: "#8d8d92", shadow: "#0004" };
  return `<style>
    body{background:${c.bg};font-family:"Segoe UI Variable Display","Segoe UI",sans-serif;color:${c.text}}
    .mono{font-family:"Cascadia Mono",Consolas,monospace}
    .dev{position:absolute;left:130px;top:118px;width:740px;transform:scale(.86);transform-origin:0 0;margin-top:58px;filter:drop-shadow(0 46px 60px ${c.shadow})}
    .half{position:relative;background:${c.shell};border:3px solid ${c.edge};border-radius:56px}
    .top{height:440px;padding:32px}.bottom{height:392px;margin-top:22px;display:grid;place-items:center}
    .hinge{position:absolute;left:92px;right:92px;top:452px;height:16px;border-radius:8px;background:#19191b}
    .screen{height:100%;border-radius:18px;background:linear-gradient(180deg,#121214,#1d1d20);padding:30px 34px;display:flex;flex-direction:column;color:#f2f2f2}
    .screen small{font-size:26px;letter-spacing:.08em;color:#9a9aa0}
    .screen b{margin-top:auto;font-size:56px;font-weight:700;letter-spacing:-.01em}
    .screen span{font-size:30px;color:#a7a7ad;margin-top:6px}
    .bottom .screen{width:432px;height:auto;aspect-ratio:16/9;padding:26px 28px}
    .bottom b{font-size:46px}
    .stick{position:absolute;width:80px;height:80px;border-radius:50%;background:#38383c;border:2px solid #47474c}
    .pad{position:absolute;left:41px;top:240px;width:70px;height:70px}
    .pad:before,.pad:after{content:"";position:absolute;background:#3c3c40;border-radius:6px}
    .pad:before{left:23px;top:0;width:24px;height:70px}.pad:after{top:23px;left:0;width:70px;height:24px}
    .btn{position:absolute;width:24px;height:24px;border-radius:50%;background:#3c3c40}
    .panel{position:absolute;left:860px;right:120px;top:232px}
    .ok{display:inline-flex;align-items:center;gap:18px;height:78px;padding:0 34px 0 28px;border-radius:39px;background:${c.pill};color:${c.pillText};font-size:40px;font-weight:600}
    .ok i{width:22px;height:22px;border-radius:50%;background:currentColor}
    h2{margin:34px 0 8px;font-size:84px;font-weight:600;letter-spacing:-.02em}
    .id{font-size:36px;color:${c.sub}}
    .rows{margin-top:56px}
    .r{display:flex;align-items:center;gap:24px;height:104px;font-size:44px;white-space:nowrap}.r+.r{border-top:2px solid ${c.rule}}
    .r em{font:600 24px/1 "Cascadia Mono",Consolas,monospace;font-style:normal;display:grid;place-items:center;width:48px;height:36px;border:2.5px solid ${c.keyEdge};border-radius:7px;color:${c.sub};background:${c.key}}
    .r .mono{margin-left:auto;color:${c.sub};font-size:42px}
  </style>
  <div class="dev">
    <div class="half top"><div class="screen mono"><small>TOP</small><b>2560 × 1440</b><span>120 Hz · 99 Mbps</span></div></div>
    <div class="hinge"></div>
    <div class="half bottom">
      <div class="stick" style="left:36px;top:72px"></div><div class="pad"></div>
      <div class="screen mono"><small>BOTTOM</small><b>1920 × 1080</b><span>120 Hz · 48 Mbps</span></div>
      <div class="btn" style="left:646px;top:70px"></div><div class="btn" style="left:616px;top:100px"></div><div class="btn" style="left:676px;top:100px"></div><div class="btn" style="left:646px;top:130px"></div>
      <div class="stick" style="right:36px;bottom:72px"></div>
    </div>
  </div>
  <div class="panel">
    <div class="ok"><i></i>Connected</div>
    <h2>Ayn Thor is ready</h2>
    <div class="id mono">USB 3.2</div>
    <div class="rows">
      <div class="r"><em>1</em>Top screen<span class="mono">2560 × 1440</span></div>
      <div class="r"><em>2</em>Bottom screen<span class="mono">1920 × 1080</span></div>
    </div>
  </div>`;
}

// --- R&R Custom Homes ------------------------------------------------------

const rrHome = () => `<style>
    .title{position:absolute;left:120px;bottom:118px;font:500 158px/.98 "Cormorant Garamond",serif;color:#fff;letter-spacing:-.005em;text-shadow:0 2px 40px #0004}
    .shade{position:absolute;inset:0;background:linear-gradient(200deg,transparent 40%,#0000004d 100%)}
  </style>
  ${crop("rr-custom-homes/home.webp", 2880, { x: 1234, y: 250, w: 1646 })}
  <div class="shade"></div>
  <div class="title">Your Vision.<br>Our Craft.</div>`;

const rrGallery = () => crop("rr-custom-homes/gallery.webp", 2880, { x: 790, y: 800, w: 636 });

// --- Thock Co --------------------------------------------------------------

const thockErgo = () => crop("thock-co/neo-ergo.webp", 2400, { x: 120, y: 408, w: 2160 });
const thockAzoth = () => crop("thock-co/azoth.webp", 2400, { x: 760, y: 250, w: 1400 }, "brightness(1.1) contrast(1.04)");

// --- Wirt Dash -------------------------------------------------------------

const wirtTitle = () => crop("wirt-dash/title.webp", 2880, { x: 1600, y: 540, w: 1280 });
const wirtRooftops = () => crop("wirt-dash/rooftops.webp", 2880, { x: 983, y: 177, w: 1897 });

// --- Rendering -------------------------------------------------------------

const PRINTS = {
  "vinskal": vinskalMatch,
  "vinskal-alt": vinskalLetter,
  "corp": corpWorking,
  "corp-alt": corpRelease,
  "ridu-station": riduBezel,
  "ridu-station-alt": riduGlance,
  "thorddd": () => thor(false),
  "thorddd-alt": () => thor(true),
  // The hero photo is blurred on the live site, so the sharp gallery room leads.
  "rr-custom-homes": rrGallery,
  "rr-custom-homes-alt": rrHome,
  "thock-co": thockErgo,
  "thock-co-alt": thockAzoth,
  "wirt-dash": wirtTitle,
  "wirt-dash-alt": wirtRooftops,
};
const QUALITY = { "thock-co": .84, "thock-co-alt": .84, "wirt-dash": .84, "wirt-dash-alt": .84, "rr-custom-homes": .84, "rr-custom-homes-alt": .84 };

const page = (body) => `<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="${FONTS}">
  <style>*{box-sizing:border-box;margin:0;padding:0}html,body{width:${W}px;height:${H}px;overflow:hidden}body{position:relative;-webkit-font-smoothing:antialiased}</style>
  </head><body>${body}</body></html>`;

async function encodeWebp(tab, png, quality) {
  const url = await tab.evaluate(async ({ png, quality }) => {
    const img = new Image();
    img.src = `data:image/png;base64,${png}`;
    await img.decode();
    const canvas = Object.assign(document.createElement("canvas"), { width: img.width, height: img.height });
    canvas.getContext("2d").drawImage(img, 0, 0);
    return canvas.toDataURL("image/webp", quality);
  }, { png: png.toString("base64"), quality });
  if (!url.startsWith("data:image/webp")) throw new Error("this Chrome cannot encode WebP");
  return Buffer.from(url.split(",")[1], "base64");
}

async function contactSheet(browser, dir) {
  const slugs = Object.keys(PRINTS).filter((name) => !name.endsWith("-alt"));
  const cell = (file) => `<img src="${dataUri(join(OUT, file))}">`;
  const html = `<!doctype html><style>body{margin:0;padding:48px;background:#f5f5f2;font:15px/1.3 system-ui;color:#555}
    .grid{display:grid;grid-template-columns:repeat(7,380px);gap:28px 24px}img{display:block;width:380px;aspect-ratio:1.55;object-fit:cover;border-radius:4px}
    h3{grid-column:1/-1;margin:8px 0 -14px;font-weight:500}p{margin:8px 0 0}</style>
    <div class="grid"><h3>Default</h3>${slugs.map((s) => `<div>${cell(`${s}.webp`)}<p>${s}</p></div>`).join("")}
    <h3>Hover (-alt)</h3>${slugs.map((s) => `<div>${cell(`${s}-alt.webp`)}<p>${s}-alt</p></div>`).join("")}</div>`;
  const tab = await browser.newPage({ viewport: { width: 7 * 380 + 6 * 24 + 96, height: 760 }, deviceScaleFactor: 2 });
  await tab.setContent(html);
  mkdirSync(dir, { recursive: true });
  const file = join(dir, "desktop-thumbnails-contact-sheet.png");
  await tab.screenshot({ path: file, fullPage: true });
  await tab.close();
  console.log(`sheet ${file}`);
}

const args = process.argv.slice(2);
const sheetAt = args.indexOf("--sheet");
const sheetDir = sheetAt >= 0 ? resolve(args.splice(sheetAt, 2)[1]) : undefined;
const unknown = args.filter((name) => !PRINTS[name] && !PRINTS[`${name}`]);
if (unknown.length) throw new Error(`unknown print: ${unknown.join(", ")} (known: ${Object.keys(PRINTS).join(", ")})`);
const names = args.length ? args : Object.keys(PRINTS);

const browser = await chromium.launch(CHROME);
try {
  const tab = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  for (const name of names) {
    if (name.startsWith("corp") && !(process.env.CORP_AVATARS && existsSync(process.env.CORP_AVATARS))) {
      console.log(`skip ${name}: set CORP_AVATARS to the portrait folder`);
      continue;
    }
    await tab.setContent(page(PRINTS[name]()), { waitUntil: "networkidle" });
    await tab.evaluate(() => document.fonts.ready);
    const webp = await encodeWebp(tab, await tab.screenshot({ type: "png" }), QUALITY[name] ?? .9);
    writeFileSync(join(OUT, `${name}.webp`), webp);
    console.log(`${name}.webp ${(webp.length / 1024).toFixed(0)} KB`);
  }
  if (sheetDir) await contactSheet(browser, sheetDir);
} finally {
  await browser.close();
}
