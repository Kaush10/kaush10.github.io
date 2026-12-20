// Render the seven Mineral jackets at 2× the homepage's 850 × 548 slot.
// node scripts/render-prints.mjs [slug ...]  (Chrome or CHROME_PATH)
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright-core";

const jackets = [
  ["vinskal", "Vinskal", "Products", "2026", "#E4E0D5"],
  ["corp", "Corp", "Products", "2026", "#D6DAD4"],
  ["ridu-station", "Ridu Station", "Apps & Tools", "2026", "#E2DBCE"],
  ["thorddd", "ThorDDD", "Apps & Tools", "2026", "#D3D7D6"],
  ["rr-custom-homes", "R&R Custom Homes", "Web & Client", "2026", "#E6DED2"],
  ["thock-co", "Thock & Co.", "Web & Client", "2025", "#DCDAD0"],
  ["wirt-dash", "Wirt Dash", "Experiments", "2026", "#D4DAD5"],
];

// Eleven strokes per mark, drawn in the same 160 × 100 field.
function mark(i) {
  return Array.from({ length: 11 }, (_, k) => {
    return [
      `M${10 + k * 7} 14 l32 78 32 -78`,
      `M${57 + k * 9} 87 A38 38 0 1 1 ${57 + k * 9} 17`,
      `M${5 + k * 3} 74 Q80 ${-58 + k * 14} ${155 - k * 3} 74`,
      `M${6 + k * 3} ${8 + k * 3.6} h${148 - k * 6} M${36 - k * 2} ${56 + k * 3.6} h${88 + k * 4}`,
      `M${9 + k * 5} 92 V${52 + k * 3} L80 ${6 + k * 4} L${151 - k * 5} ${52 + k * 3} V92`,
      `M${5 + k * 10.5} 60 l20 -46 h24 l-20 46z M${5 + k * 10.5} 66 v16 h24 l20 -46`,
      `M${4 + k * 4} ${94 - k * 3} h34 v-20 h34 v-20 h34 v-20 h10`,
    ][i];
  }).join(" ");
}

function jacket([slug, title, category, year, paper], index) {
  const name = slug === "rr-custom-homes" ? "R&amp;R Custom<br>Homes" : title;
  return `<!doctype html><meta charset="utf-8"><style>
    body { margin:0; background:${paper}; color:#1D211F; font:13px/15px Consolas,monospace }
    header { margin:20px 24px 0; display:grid; grid-template-columns:63px 1fr auto; height:25px;
      text-transform:uppercase; border-bottom:1px solid #777B73 }
    b { font-size:14px }
    span { letter-spacing:.045em }
    svg { position:absolute; top:61px; left:243px }
    h1 { position:absolute; left:20px; top:191px; margin:0;
      font:700 57px/62px Arial,sans-serif; letter-spacing:-.065em }
    /* The R and H have the same 3.25px side bearing. Align both stems with the rule. */
    .long { font-size:45px; line-height:42px; top:160px; left:20.75px; text-align:left }
  </style>
  <header><b>0${index + 1}</b><span>${category}</span>${year}</header>
  <svg width="160" height="100"><path d="${mark(index)}" fill="none" stroke="#44675E" stroke-width="2"/></svg>
  <h1 class="${name.includes("<br>") ? "long" : ""}">${name}</h1>`;
}

const selected = process.argv.slice(2);
for (const slug of selected) {
  if (!jackets.some(([name]) => name === slug)) throw new Error(`Unknown jacket: ${slug}`);
}

const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" });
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
