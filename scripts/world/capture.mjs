// Capture the studio, one settled frame per stop.
//   node scripts/world/capture.mjs <origin> <folder> [--size 1440x900] [--scale 1] [--stops overview,keyboard]
// Runs headless on the software rasteriser with reduced motion, so it needs no GPU and starts no render loop.
import { mkdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright-core";

export const SOFTWARE_GL = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"];

const [origin, folder, ...rest] = process.argv.slice(2);
const option = (name, fallback) => (rest.includes(`--${name}`) ? rest[rest.indexOf(`--${name}`) + 1] : fallback);

if (origin && folder) {
  const { artifacts } = JSON.parse(readFileSync(new URL("../../src/components/world/plaques.json", import.meta.url), "utf8"));
  const [width, height] = option("size", "1440x900").split("x").map(Number);
  const stops = option("stops", ["overview", ...Object.keys(artifacts)].join()).split(",");
  mkdirSync(resolve(folder), { recursive: true });
  const browser = await chromium.launch({
    headless: true,
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" }),
    args: SOFTWARE_GL,
  });
  try {
    const page = await browser.newPage({
      viewport: { width, height },
      deviceScaleFactor: Number(option("scale", "1")),
      reducedMotion: "reduce",
      hasTouch: width < 700,
      isMobile: width < 700,
    });
    page.on("console", (message) => ["error", "warning"].includes(message.type()) && console.log(message.type(), message.text().slice(0, 600)));
    page.on("pageerror", (error) => console.log("pageerror", error.message.slice(0, 600)));
    for (const stop of stops) {
      const started = Date.now();
      await page.goto(`${origin}/world/#${stop}`);
      await page.reload();
      await page.locator(`canvas[data-view="${stop}"]`).waitFor({ timeout: 90_000 });
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: join(folder, `${width}-${stop}.png`), timeout: 90_000 });
      console.log(stop, `${Date.now() - started} ms`);
    }
  } finally {
    await browser.close();
  }
}
