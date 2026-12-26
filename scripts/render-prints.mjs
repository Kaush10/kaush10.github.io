// Render the project covers at 2× the homepage's 850 × 548 slot, and a taller plate
// of each for the stage on /projects/:
//
//   node --experimental-strip-types --no-warnings scripts/render-prints.mjs [slug ...]
//
// Side by side they are one walk through the light at `/`, in the colours
// measured there: each cover picks up where the one before left off, from the
// white heat at the limb out to rose, and the last four are the night on its
// other side: into its blue edge, then away from it. Needs Chrome or CHROME_PATH.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { HANGING_BODY, HANGING_PLUME } from "../src/components/horizon/horizon-optics.ts";
import { launchChrome } from "./launch-chrome.mjs";

const COVER = { width: 425, height: 274 };
/** The stage is about square. It crops a plate from the top and the right, where the drawings run off anyway. */
const PLATE = { width: 440, height: 424 };
/** Every third stop: the finer ones show as faint bands at this size. */
const RAMP = HANGING_PLUME.filter((_, i) => i % 3 === 2);
/** The part of it the row covers. Past this it fades to the page's own bone. */
const PLUME = [0.075, 0.77];

// The drawing's width, right and top, then the wordmark: an image that wide, some text, or both.
// A project without a film has `screens` for its plate instead: two of its pictures, one over the other.
const covers = [
  { slug: "vinskal", drawing: [322, -48, -4], mark: 206 },
  { slug: "corp", drawing: [350, -76, -14], text: "Corp" },
  { slug: "ridu-station", drawing: [366, -84, -46], mark: 244 },
  { slug: "thorddd", drawing: [318, -34, -34], text: "ThorDDD", screens: ["session", "canvas"] },
  { slug: "rr-custom-homes", drawing: [330, -44, -18], mark: 86, text: "Custom<br>Homes" },
  { slug: "thock-co", drawing: [322, -62, -22], mark: 240 },
  { slug: "cyberworlds", drawing: [322, -49, -20], mark: 236, night: [0.62, 0.02] },
  { slug: "nightline-90", drawing: [322, -49, -20], mark: 200, night: [0.26, 0.02] },
  { slug: "wirt-dash", drawing: [300, -56, -14], mark: 152, night: [0.02, 0.62] },
  { slug: "fuhdev", drawing: [300, -34, 4], mark: 150, night: [0.62, 0.26], screens: ["seat", "shout"] },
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

function sheet({ slug, drawing, mark, text = "", night, screens }, index, plate) {
  const { height } = plate ? PLATE : COVER;
  const [width, right, top] = plate ? drawing.map((size, i) => size * 1.34 + (i === 2 ? 14 : 0)) : drawing;
  const image = mark ? `<img width="${mark}" src="${data(`prints/${slug}.png`, "png")}">` : "";
  const [ink, paper] = night ? ["#fccf90", "#0a1a30"] : ["#141413", "#fdf3df"];
  const picture = plate && screens
    ? screens.map((name) => `<img class="screen" src="${data(`../src/content/projects/${slug}/${name}.webp`, "webp")}">`).join("")
    : readFileSync(join(import.meta.dirname, "prints", `${slug}.svg`));
  return `<!doctype html><meta charset="utf-8"><style>
    body { margin:0; height:${height}px; overflow:hidden; background:${light(index, night)} }
    svg { position:absolute; overflow:visible; width:${width}px; right:${right}px; top:${top}px;
      color:${ink}; fill:none; stroke:currentColor; stroke-width:1.35; stroke-linejoin:round }
    .ink { fill:currentColor }
    .paper { fill:${paper} }
    .cut { stroke:${paper} }
    .fine { stroke-width:.9 }
    .screen { position:absolute; left:26px; top:28px; width:300px; border-radius:3px;
      box-shadow:0 0 0 .5px rgb(0 0 0 / .5), 0 18px 34px -14px rgb(9 8 16 / .6) }
    .screen + .screen { left:114px; top:132px }
    h1 { position:absolute; left:22px; bottom:23px; margin:0; display:flex; align-items:center; gap:10px;
      ${plate ? "transform-origin:0 100%; scale:1.14;" : ""}
      color:${night ? "#f4f3ef" : ink}; font:700 48px/.9 Arial,sans-serif; letter-spacing:-.06em }
    .rr-custom-homes { font-size:31px }
    .wirt-dash img { filter:grayscale(1) brightness(1.25) }
  </style>
  ${picture}
  <h1 class="${slug}">${image}${text}</h1>`;
}

const selected = process.argv.slice(2);
for (const slug of selected) {
  if (!covers.some((entry) => entry.slug === slug)) throw new Error(`Unknown cover: ${slug}`);
}

const browser = await launchChrome(["--disable-gpu"]);
async function print(entry, index, plate) {
  const page = await browser.newPage({ viewport: plate ? PLATE : COVER, deviceScaleFactor: 4 });
  await page.setContent(sheet(entry, index, plate));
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
  writeFileSync(join(import.meta.dirname, "../public/prints", `${entry.slug}${plate ? "-stage" : ""}.webp`), Buffer.from(webp, "base64"));
  await page.close();
}
try {
  for (const [index, entry] of covers.entries()) {
    if (selected.length && !selected.includes(entry.slug)) continue;
    await Promise.all([print(entry, index, false), print(entry, index, true)]);
    console.log(entry.slug);
  }
} finally {
  await browser.close();
}
