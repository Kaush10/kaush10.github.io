// Capture the studio, one settled frame per stop.
//   node scripts/world/capture.mjs <origin> <folder> [--size 1440x900] [--scale 1] [--stops overview,keyboard] [--mood twilight] [--fallback]
// Writes <desktop|mobile>-<size>-<stop>[-<mood>]-<scale>x.png. --fallback captures the whole directory page without WebGL.
// Runs headless on the software rasteriser with reduced motion, so it needs no GPU and starts no render loop.
import { mkdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const SOFTWARE_GL = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"];
export const NO_GL = ["--disable-3d-apis"];

/** True when this module is the script Node was started with. */
export function isMain(metaUrl) {
  if (!process.argv[1]) return false;
  const [entry, file] = [resolve(process.argv[1]), fileURLToPath(metaUrl)];
  return process.platform === "win32" ? entry.toLowerCase() === file.toLowerCase() : entry === file;
}

export async function launchChrome(args) {
  const { chromium } = await import("playwright-core");
  return chromium.launch({
    headless: true,
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" }),
    args,
  });
}

/** Context options for a viewport. A phone on its side is still a phone. */
export function deviceFor(width, height) {
  const mobile = Math.min(width, height) < 600;
  return { name: mobile ? "mobile" : "desktop", options: { viewport: { width, height }, hasTouch: mobile, isMobile: mobile } };
}

/** Wait until the camera rests on `stop` and the frame that allows for the plaque is drawn. */
export async function settled(page, stop, timeout = 90_000) {
  await page.locator(`canvas.ready[data-view="${stop}"]`).waitFor({ timeout });
  await page.evaluate(async () => {
    await document.fonts.ready;
    for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
  });
}

async function main([origin, folder, ...rest]) {
  if (!origin || !folder) throw new Error("Usage: capture.mjs <origin> <folder> [--size WxH] [--scale N] [--stops a,b] [--mood name] [--fallback]");
  const option = (name, fallback) => (rest.includes(`--${name}`) ? rest[rest.indexOf(`--${name}`) + 1] : fallback);
  const { artifacts } = JSON.parse(readFileSync(new URL("../../src/components/world/plaques.json", import.meta.url), "utf8"));
  const size = option("size", "1440x900");
  const scale = Number(option("scale", "1"));
  const mood = option("mood", "afterHours");
  const fallback = rest.includes("--fallback");
  const stops = fallback ? ["fallback"] : option("stops", ["overview", ...Object.keys(artifacts)].join()).split(",");
  const device = deviceFor(...size.split("x").map(Number));
  mkdirSync(resolve(folder), { recursive: true });
  const browser = await launchChrome(fallback ? NO_GL : SOFTWARE_GL);
  try {
    const storageState = { cookies: [], origins: [{ origin: new URL(origin).origin, localStorage: [{ name: "world-mood", value: mood }] }] };
    const page = await browser.newPage({ ...device.options, deviceScaleFactor: scale, reducedMotion: "reduce", storageState });
    page.on("console", (message) => ["error", "warning"].includes(message.type()) && console.log(message.type(), message.text().slice(0, 600)));
    page.on("pageerror", (error) => console.log("pageerror", error.message.slice(0, 600)));
    for (const stop of stops) {
      const started = Date.now();
      // A change of hash alone would keep the page, so leave it first.
      await page.goto("about:blank");
      await page.goto(`${origin}/world/${fallback ? "" : `#${stop}`}`);
      if (fallback) await page.locator(".directory").waitFor();
      else {
        await page.locator(`canvas[data-mood="${mood}"]`).waitFor({ timeout: 90_000 });
        await settled(page, stop);
      }
      const file = `${device.name}-${size}-${stop}${mood === "afterHours" ? "" : `-${mood}`}-${scale}x.png`;
      await page.screenshot({ path: join(folder, file), fullPage: fallback, timeout: 90_000 });
      console.log(file, `${Date.now() - started} ms`);
    }
  } finally {
    await browser.close();
  }
}

if (isMain(import.meta.url)) await main(process.argv.slice(2));
