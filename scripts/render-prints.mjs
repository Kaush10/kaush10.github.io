// Render the project covers at 2× the homepage's 850 × 548 slot:
//
//   node --experimental-strip-types --no-warnings scripts/render-prints.mjs [slug ...]
//
// Side by side they are one walk through the light at `/`, in the colours
// measured there: each cover picks up where the one before left off, from the
// white heat at the limb out to rose, and the last five are the night on its
// other side: into its blue edge, then away from it. Needs Chrome or CHROME_PATH.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { HANGING_BODY, HANGING_PLUME } from "../src/components/horizon/horizon-optics.ts";
import { launchChrome } from "./launch-chrome.mjs";
import { missingInk } from "./print-ink.mjs";

const COVER = { width: 425, height: 274 };
/** Every third stop: the finer ones show as faint bands at this size. */
const RAMP = HANGING_PLUME.filter((_, i) => i % 3 === 2);
/** The part of it the row covers. Past this it fades to the page's own bone. */
const PLUME = [0.075, 0.77];

// The drawing's width, right and top, then the wordmark: an image that wide, some text, or both.
const covers = [
  { slug: "vinskal", drawing: [322, -48, -4], mark: 206 },
  { slug: "corp", drawing: [350, -76, -14], text: "Corp" },
  { slug: "ridu-station", drawing: [366, -84, -46], mark: 244 },
  { slug: "thorddd", drawing: [318, -34, -34], text: "ThorDDD" },
  { slug: "rr-custom-homes", drawing: [330, -44, -18], mark: 86, text: "Custom<br>Homes" },
  { slug: "thock-co", drawing: [322, -62, -22], mark: 240 },
  { slug: "seoulwalk", drawing: [294, -32, 15], text: "Seoul&#8202;Walk" },
  { slug: "cyberworlds", drawing: [322, -49, -20], mark: 236, night: [0.62, 0.02] },
  { slug: "nightline-90", drawing: [322, -49, -20], mark: 200, night: [0.26, 0.02] },
  { slug: "wirt-dash", drawing: [300, -56, -14], mark: 152, night: [0.02, 0.62] },
  { slug: "kslop", drawing: [322, -34, 4], mark: 150, night: [0.62, 0.26] },
  { slug: "fuhdev", drawing: [300, -34, 4], mark: 150, night: [0.26, 0.02] },
];

/** The stretch of a ramp from one point to another, left to right across the cover. */
const across = (ramp, from, to) => {
  const stops = ramp.map(([t, hex]) => [(100 * (t - from)) / (to - from), hex]).sort(([a], [b]) => a - b);
  return `linear-gradient(97deg, ${stops.map(([at, hex]) => `${hex} ${at.toFixed(1)}%`).join(",")})`;
};

function light(index, night) {
  if (night) return across(HANGING_BODY, ...night);
  const step = (PLUME[1] - PLUME[0]) / covers.filter((entry) => !entry.night).length;
  return across(RAMP, PLUME[0] + index * step, PLUME[0] + (index + 1) * step);
}

const data = (path, type) => `data:image/${type};base64,${readFileSync(join(import.meta.dirname, path)).toString("base64")}`;

function sheet({ slug, drawing, mark, text = "", night }, index) {
  const [width, right, top] = drawing;
  const image = mark ? `<img width="${mark}" src="${data(`prints/${slug}.png`, "png")}">` : "";
  const [ink, paper] = night ? ["#fccf90", "#0a1a30"] : ["#141413", "#fdf3df"];
  return `<!doctype html><meta charset="utf-8"><style>
    body { margin:0; height:${COVER.height}px; overflow:hidden; background:${light(index, night)} }
    svg { position:absolute; overflow:visible; width:${width}px; right:${right}px; top:${top}px;
      color:${ink}; fill:none; stroke:currentColor; stroke-width:1.35; stroke-linejoin:round }
    .ink { fill:currentColor }
    .paper { fill:${paper} }
    .cut { stroke:${paper} }
    .fine { stroke-width:.9 }
    h1 { position:absolute; left:22px; bottom:23px; margin:0; display:flex; align-items:center; gap:10px;
      color:${night ? "#f4f3ef" : ink}; font:700 48px/.9 Arial,sans-serif; letter-spacing:-.06em }
    .rr-custom-homes { font-size:31px }
    .wirt-dash img { filter:grayscale(1) brightness(1.25) }
  </style>
  ${readFileSync(join(import.meta.dirname, "prints", `${slug}.svg`))}
  <h1 class="${slug}">${image}${text}</h1>`;
}

const selected = process.argv.slice(2);
for (const slug of selected) {
  if (!covers.some((entry) => entry.slug === slug)) throw new Error(`Unknown cover: ${slug}`);
}

const browser = await launchChrome(["--disable-gpu"]);
async function print(entry, index) {
  const page = await browser.newPage({ viewport: COVER, deviceScaleFactor: 4 });
  await page.setContent(sheet(entry, index));
  // A new browser can paint the light a frame before the drawing and the wordmark.
  await page.evaluate(async () => {
    await Promise.all([document.fonts.ready, ...[...document.images].map(image => image.decode())]);
    await new Promise(painted => requestAnimationFrame(() => requestAnimationFrame(painted)));
  });
  const png = await page.screenshot();
  const webp = await page.evaluate(async data => {
    const image = new Image();
    image.src = "data:image/png;base64," + data;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = image.width;
    canvas.height = image.height;
    canvas.getContext("2d").drawImage(image, 0, 0);
    return canvas.toDataURL("image/webp", .94).split(",")[1];
  }, png.toString("base64"));
  const missing = await missingInk(page, "data:image/webp;base64," + webp);
  if (missing.length) throw new Error(`${entry.slug} rendered without its ${missing.join(" or ")}. The print was not replaced.`);
  writeFileSync(join(import.meta.dirname, "../public/prints", `${entry.slug}.webp`), Buffer.from(webp, "base64"));
  await page.close();
}
try {
  for (const [index, entry] of covers.entries()) {
    if (selected.length && !selected.includes(entry.slug)) continue;
    await print(entry, index);
    console.log(entry.slug);
  }
} finally {
  await browser.close();
}
