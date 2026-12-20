// Render the seven Mineral jackets at 2× the homepage's 850 × 548 slot.
// node scripts/render-prints.mjs [slug ...]  (Chrome or CHROME_PATH)
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright-core";

const jackets = [
  ["vinskal", "Products", "2026", "#E4E0D5", 229],
  ["corp", "Products", "2026", "#D6DAD4", 0, "Corp"],
  ["ridu-station", "Apps & Tools", "2026", "#E2DBCE", 270],
  ["thorddd", "Apps & Tools", "2026", "#D3D7D6", 0, "ThorDDD"],
  ["rr-custom-homes", "Web & Client", "2026", "#E6DED2", 90, "Custom<br>Homes"],
  ["thock-co", "Web & Client", "2025", "#DCDAD0", 268],
  ["wirt-dash", "Experiments", "2026", "#D4DAD5", 185],
];

function title(slug, width, text = "") {
  if (!width) return text;
  const png = readFileSync(join(import.meta.dirname, "prints", slug + ".png"));
  return `<img width="${width}" src="data:image/png;base64,${png.toString("base64")}">${text}`;
}

function jacket([slug, category, year, paper, width, text], index) {
  const drawing = readFileSync(join(import.meta.dirname, "prints", slug + ".svg"), "utf8");
  return `<!doctype html><meta charset="utf-8"><style>
    body { margin:0; background:${paper}; color:#1D211F; font:13px/15px Consolas,monospace }
    header { margin:20px 24px 0; display:grid; grid-template-columns:63px 1fr auto; height:25px;
      text-transform:uppercase; border-bottom:1px solid #777B73 }
    b { font-size:14px }
    span { letter-spacing:.045em }
    svg { position:absolute; top:60px; right:24px; width:178px; color:#385F56;
      fill:none; stroke:currentColor; stroke-width:2; stroke-linejoin:round }
    .ink { fill:currentColor }
    .paper { fill:${paper} }
    .cut { stroke:${paper} }
    .fine { stroke-width:1.2 }
    h1 { position:absolute; left:20px; top:191px; margin:0;
      font:700 57px/62px Arial,sans-serif; letter-spacing:-.065em }
    h1:has(img) { display:flex; align-items:center; top:auto; left:24px; bottom:31px }
    .rr-custom-homes { gap:10px; font-size:37px; line-height:33px }
    h1.ridu-station { bottom:25px }
    h1.wirt-dash { bottom:27px }
  </style>
  <header><b>0${index + 1}</b><span>${category}</span>${year}</header>
  ${drawing}
  <h1 class="${slug}">${title(slug, width, text)}</h1>`;
}

const selected = process.argv.slice(2);
for (const slug of selected) {
  if (!jackets.some(([name]) => name === slug)) throw new Error(`Unknown jacket: ${slug}`);
}

const browser = await chromium.launch({
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" }),
  args: ["--disable-gpu"],
});
try {
  const page = await browser.newPage({ viewport: { width: 425, height: 274 }, deviceScaleFactor: 4 });
  for (const [index, entry] of jackets.entries()) {
    const [slug] = entry;
    if (selected.length && !selected.includes(slug)) continue;
    await page.setContent(jacket(entry, index));
    await page.evaluate(() => document.fonts.ready);
    const png = await page.screenshot();
    const webp = await page.evaluate(async data => {
      const image = new Image();
      image.src = "data:image/png;base64," + data;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = image.width;
      canvas.height = image.height;
      canvas.getContext("2d").drawImage(image, 0, 0);
      return canvas.toDataURL("image/webp", .97).split(",")[1];
    }, png.toString("base64"));
    writeFileSync(join(import.meta.dirname, "../public/prints", slug + ".webp"), Buffer.from(webp, "base64"));
    console.log(slug);
  }
} finally {
  await browser.close();
}
