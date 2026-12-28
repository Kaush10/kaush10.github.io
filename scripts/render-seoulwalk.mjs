// Set SeoulWalk's screens for its article:
//
//   node scripts/render-seoulwalk.mjs [--film]
//
// scripts/seoulwalk/index.html is the redesign, a phone at 392 × 852. prototype.png is the app that people tested, as
// it was. Every picture says on itself which of the two it is, so one can't pass for the other when it travels alone.
// Writes src/content/projects/seoulwalk/*.webp at twice their size on the page. Needs Chrome or CHROME_PATH.
//
// `--film` sets the walkthrough instead, from the take that `node scripts/shoot-stages.mjs seoulwalk` left in
// .verify-shots/takes/. It writes walkthrough.mp4 and its poster, and needs ffmpeg.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { launchChrome } from "./launch-chrome.mjs";
import { chapters, film } from "./seoulwalk/film.mjs";

const source = join(import.meta.dirname, "seoulwalk");
const out = resolve(import.meta.dirname, "../src/content/projects/seoulwalk");
mkdirSync(out, { recursive: true });

const TESTED = "Prototype, spring 2026";
const REDRAWN = "Redesign, drawn after the study";
/** What each side of the comparison points at: how far down the phone, and the words. */
const notes = {
  tested: [[0.195, "The card covers the pin it's about"], [0.325, "The map's bus stops look like buttons"], [0.5, "The menu floats over the map and the chat"]],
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
  .reel { position: relative; width: 440px; height: 990px; display: grid; justify-items: center; align-content: start; gap: 16px; padding-top: 20px }
  .reel.redrawn { background: linear-gradient(97deg, #fdf0d9, #fcd9a6 45%, #f9b272) }
  .glass { height: 852px }
  .reel .chapter { font-size: 20px; line-height: 26px; font-weight: 600; letter-spacing: -.02em }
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

async function webp(page, png, name) {
  const webp = await page.evaluate(async (data) => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const canvas = Object.assign(document.createElement("canvas"), { width: image.width, height: image.height });
    canvas.getContext("2d").drawImage(image, 0, 0);
    return canvas.toDataURL("image/webp", 0.92).split(",")[1];
  }, png.toString("base64"));
  writeFileSync(join(out, `${name}.webp`), Buffer.from(webp, "base64"));
}

async function set(name, width, html) {
  const page = await browser.newPage({ viewport: { width, height: 900 }, deviceScaleFactor: 2 });
  await page.setContent(`<style>${STYLE}</style><body style="width:${width}px">${html}`);
  await page.evaluate(() => Promise.all([...document.images].map((img) => img.decode())));
  const png = await page.locator("body > div").screenshot({ omitBackground: true });
  await webp(page, png, name);
  await page.close();
  console.log(name);
}

/** The film in its phone, with what is going on written under it. Each line fades in as the last one goes. */
async function reel() {
  const FPS = 60, FADE = 0.5, TURN = 0.3;
  const folder = mkdtempSync(join(tmpdir(), "seoulwalk-"));
  const page = await browser.newPage({ viewport: { width: 440, height: 990 }, deviceScaleFactor: 2 });
  const draw = async (name, css = "", line = "") => {
    await page.setContent(`<style>${STYLE} ${css}</style><div class="reel redrawn"><p class="tag">${REDRAWN}</p><div class="phone"><div class="glass"></div></div><p class="chapter">${line}</p></div>`);
    const file = join(folder, `${name}.png`);
    await page.screenshot({ path: file, omitBackground: true });
    return file;
  };
  const files = [
    await draw("phone"),
    // The shape of the glass, in white, as large as the film.
    await draw("glass", ".glass { position: fixed; inset: 0 auto auto 0; width: 392px; border-radius: 54px; background: #fff } .reel.redrawn, .phone { background: #000; box-shadow: none } .tag { visibility: hidden }"),
  ];
  for (const [i, [, line]] of chapters.entries()) files.push(await draw(`line-${i}`, ".reel.redrawn { background: none } .tag, .phone { visibility: hidden }", line));
  const end = (i) => chapters[i + 1]?.[0] ?? film.seconds + 1;
  const steps = [
    "[0:v]scale=in_range=pc:out_range=pc:in_color_matrix=bt601,format=gbrp[screen]",
    "[2:v]crop=784:1704:0:0,format=gray[glass]", "[screen][glass]alphamerge[lit]", "[1:v][lit]overlay=48:158:format=gbrp:shortest=1[b0]",
    ...chapters.flatMap(([from], i) => [
      `[${i + 3}:v]${from ? `fade=in:st=${from + TURN}:d=${TURN}:alpha=1,` : ""}fade=out:st=${end(i)}:d=${TURN}:alpha=1[l${i}]`,
      `[b${i}][l${i}]overlay=format=gbrp[b${i + 1}]`,
    ]),
    `[b${chapters.length}]scale=720:1620:flags=lanczos:out_range=tv:out_color_matrix=bt709,format=yuv420p,split[c][d]`,
    `[c]trim=${FADE},setpts=PTS-STARTPTS[body]`, `[d]trim=0:${FADE},setpts=PTS-STARTPTS[head]`,
    `[body][head]xfade=duration=${FADE}:offset=${film.seconds - 2 * FADE},setparams=range=tv:color_primaries=bt709:color_trc=bt709:colorspace=bt709[v]`,
  ];
  const ffmpeg = (...options) => execFileSync("ffmpeg", ["-v", "error", "-y", ...options], { stdio: "inherit" });
  const movie = join(out, "walkthrough.mp4");
  ffmpeg("-i", resolve(import.meta.dirname, "../.verify-shots/takes/seoulwalk.mkv"),
    ...files.flatMap((file) => ["-loop", "1", "-framerate", String(FPS), "-t", String(film.seconds), "-i", file]),
    "-filter_complex", steps.join(";"), "-map", "[v]", "-an", "-c:v", "libx264", "-preset", "slow", "-crf", "24", "-pix_fmt", "yuv420p", "-maxrate", "3M", "-bufsize", "6M",
    "-movflags", "+faststart", movie);
  const poster = join(folder, "poster.png");
  ffmpeg("-i", movie, "-frames:v", "1", poster);
  await webp(page, readFileSync(poster), "walkthrough");
  await page.close();
  rmSync(folder, { recursive: true, force: true });
  console.log("walkthrough");
}

const stand = (tag, png) => `<p class="tag">${tag}</p><div class="phone">${image(png)}</div>`;

try {
  if (process.argv.includes("--film")) await reel();
  else {
    const names = ["plan", "route", "stop", "detour", "listen", "ask", "home"];
    const [walk, ...rest] = await Promise.all(["walk", ...names].map(screen));
    const sides = [["tested", TESTED, readFileSync(join(source, "prototype.png"))], ["redrawn", REDRAWN, walk]];
    await Promise.all([
      ...names.map((name, i) => set(name, 410, `<div class="single">${stand(REDRAWN, rest[i])}</div>`)),
      // The phone starts 75px down, inside a bezel of 9.
      set("walk", 1440, `<div class="wide">${sides.map(([side, tag, png]) => `<section class="half ${side}"><div class="stand">${stand(tag, png)}</div>
        ${notes[side].map(([down, words]) => `<p class="note" style="top:${84 + down * 852}px">${words}</p>`).join("")}</section>`).join("")}</div>`),
      set("walk-narrow", 440, `<div class="narrow">${sides.map(([side, tag, png]) => `<section class="half ${side}">${stand(tag, png)}
        <ul>${notes[side].map(([, words]) => `<li>${words}</li>`).join("")}</ul></section>`).join("")}</div>`),
    ]);
  }
} finally {
  await browser.close();
}
