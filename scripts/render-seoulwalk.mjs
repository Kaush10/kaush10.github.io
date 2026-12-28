// Set SeoulWalk's screens for its article:
//
//   node scripts/render-seoulwalk.mjs
//
// scripts/seoulwalk/index.html is the redesign, a phone at 392 × 852. prototype.png is the app that people tested, as
// it was. Every picture says on itself which of the two it is, so one can't pass for the other when it travels alone.
// Writes src/content/projects/seoulwalk/*.webp at twice their size on the page. Needs Chrome or CHROME_PATH.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { launchChrome } from "./launch-chrome.mjs";

const source = join(import.meta.dirname, "seoulwalk");
const out = resolve(import.meta.dirname, "../src/content/projects/seoulwalk");
mkdirSync(out, { recursive: true });

const TESTED = "Prototype, spring 2026";
const REDRAWN = "Redesign, drawn after the study";
/** What each side of the comparison points at: how far down the phone, and the words. */
const notes = {
  tested: [[0.195, "The card covers the pin it's about"], [0.325, "The map's own bus stops look like something to tap"], [0.5, "The menu floats over the map and the chat"]],
  redrawn: [[0.115, "The next stop stays on screen"], [0.35, "Only the route and you have color"], [0.86, "The question sits with the place"]],
};

const STYLE = `
  * { box-sizing: border-box; margin: 0 }
  body { font: 17px/1.35 system-ui, sans-serif; letter-spacing: -.012em; color: #141413; -webkit-font-smoothing: antialiased }
  .tag { width: max-content; padding: 0 15px; border-radius: 17px; background: #fbfaf7; box-shadow: inset 0 0 0 1px rgb(20 20 19 / .3); font-size: 15px; font-weight: 600; line-height: 34px }
  .phone { width: 410px; padding: 9px; border-radius: 63px; background: #17181b; box-shadow: inset 0 0 0 1.5px #55565b }
  .phone img { display: block; width: 392px; height: 852px; border-radius: 54px }
  .single { width: 410px; display: grid; justify-items: center; gap: 16px }
  .wide { position: relative; width: 1440px; height: 960px; display: grid; grid-template-columns: 1fr 1fr }
  .half { position: relative }
  .tested { background: linear-gradient(#dfded9, #cfcec8) }
  .redrawn { background: linear-gradient(97deg, #fdf0d9, #fcd9a6 45%, #f9b272) }
  .wide .stand { position: absolute; top: 26px; display: grid; justify-items: center; gap: 15px }
  .wide .tested .stand { right: 44px }
  .wide .redrawn .stand { left: 44px }
  .wide .note { position: absolute; width: 214px; translate: 0 -50%; font-size: 21px; line-height: 27px; letter-spacing: -.02em; text-wrap: balance }
  .wide .tested .note { left: 34px }
  .wide .redrawn .note { right: 34px }
  .narrow { width: 440px }
  .narrow .half { display: grid; justify-items: center; gap: 16px; padding: 22px 0 28px }
  .narrow ul { padding: 0; list-style: none; width: 392px; display: grid; gap: 8px; font-size: 19px; line-height: 25px }
`;
const browser = await launchChrome();
const image = (png) => `<img src="data:image/png;base64,${png.toString("base64")}">`;

/** The screen by itself, three times over. It is set down to size on the page it goes on. */
async function screen(name) {
  const page = await browser.newPage({ viewport: { width: 392, height: 852 }, deviceScaleFactor: 3, reducedMotion: "reduce" });
  await page.goto(`${pathToFileURL(join(source, "index.html"))}#${name}`);
  await page.evaluate(() => Promise.all([...document.images].map((img) => img.decode())));
  const png = await page.screenshot();
  await page.close();
  return png;
}

async function set(name, width, html) {
  const page = await browser.newPage({ viewport: { width, height: 900 }, deviceScaleFactor: 2 });
  await page.setContent(`<style>${STYLE}</style><body style="width:${width}px">${html}`);
  await page.evaluate(() => Promise.all([...document.images].map((img) => img.decode())));
  const png = await page.locator("body > div").screenshot({ omitBackground: true });
  const webp = await page.evaluate(async (data) => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const canvas = Object.assign(document.createElement("canvas"), { width: image.width, height: image.height });
    canvas.getContext("2d").drawImage(image, 0, 0);
    return canvas.toDataURL("image/webp", 0.92).split(",")[1];
  }, png.toString("base64"));
  writeFileSync(join(out, `${name}.webp`), Buffer.from(webp, "base64"));
  await page.close();
  console.log(name);
}

const stand = (tag, png) => `<p class="tag">${tag}</p><div class="phone">${image(png)}</div>`;

try {
  const [walk, route, ask, home] = await Promise.all(["walk", "route", "ask", "home"].map(screen));
  const sides = [["tested", TESTED, readFileSync(join(source, "prototype.png"))], ["redrawn", REDRAWN, walk]];
  await Promise.all([
    ...Object.entries({ route, ask, home }).map(([name, png]) => set(name, 410, `<div class="single">${stand(REDRAWN, png)}</div>`)),
    // The phone starts 75px down, inside a bezel of 9.
    set("walk", 1440, `<div class="wide">${sides.map(([side, tag, png]) => `<section class="half ${side}"><div class="stand">${stand(tag, png)}</div>
      ${notes[side].map(([down, words]) => `<p class="note" style="top:${84 + down * 852}px">${words}</p>`).join("")}</section>`).join("")}</div>`),
    set("walk-narrow", 440, `<div class="narrow">${sides.map(([side, tag, png]) => `<section class="half ${side}">${stand(tag, png)}
      <ul>${notes[side].map(([, words]) => `<li>${words}</li>`).join("")}</ul></section>`).join("")}</div>`),
  ]);
} finally {
  await browser.close();
}
