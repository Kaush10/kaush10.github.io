// Film what plays on the devices at /projects/, whole screens at a time:
//
//   node scripts/shoot-stages.mjs [slug ...] [--look]
//
// The web products are filmed from their public demos, a frame at a time, so a slow
// machine films as smoothly as a fast one. Ridu Station is cut from its walkthrough,
// and only from Today, Agents and Codex. Wirt Dash is cut from its preview, closer in
// and under the HUD. `--look` saves the first frame of each scene
// to .verify-shots/ and films nothing. Needs ffmpeg, and Chrome or CHROME_PATH.
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { launchChrome } from "./launch-chrome.mjs";
import { serve } from "./serve-export.mjs";

const root = resolve(import.meta.dirname, "..");
const VIEW = { width: 1200, height: 750 };
/** Filmed larger than it is shown, so it comes out clean. */
const SCALE = 4 / 3;
const FPS = 60;
const FADE = 0.5;

const vinskal = "https://vinskal.com/#/demo";
const rnr = "https://www.rnrcustomhomes.com";
const thock = "https://thockco.com";
const kslop = "https://kaushrajesh.com/kslop";
const corp = "/company-demo/index.html#/apps/company";

/** `scroll` is how far the scene travels, in the page or in the first thing on it that scrolls. `press` says which key goes down at which second. */
const films = {
  vinskal: [
    { url: `${vinskal}/my-apps`, ready: "Your packages", seconds: 3.4, scroll: [0, 620] },
    { url: `${vinskal}/my-apps/sent`, ready: "Draft a follow-up", seconds: 2.8, scroll: [0, 420] },
    { url: `${vinskal}/studio`, ready: "Base Résumé", seconds: 2.6, scroll: [0, 130] },
  ],
  corp: [
    { url: `${corp}/now`, ready: "Heartbeat", seconds: 3.4, scroll: [0, 260] },
    { url: `${corp}/S59`, ready: "Mara Ellis", seconds: 3.4 },
  ],
  "rr-custom-homes": [
    { url: rnr, ready: "Our Craft.", seconds: 3.4, scroll: [0, 900] },
    { url: `${rnr}/gallery`, ready: "Our Work", seconds: 3, scroll: [0, 900] },
    { url: `${rnr}/process`, ready: "Transparent Building", seconds: 2.8, scroll: [0, 760] },
  ],
  "thock-co": [
    { url: thock, ready: "see the boards", seconds: 3.4, scroll: [0, 760] },
    { url: `${thock}/builds/bauer-lite`, ready: "sound test", seconds: 3, scroll: [0, 420] },
  ],
  kslop: [
    { url: `${kslop}/`, ready: "Drive I-90 into Chicago", seconds: 4, press: { 0: "ArrowRight", 1.4: "ArrowRight" } },
    { url: `${kslop}/games/nightline-90/`, ready: "Last played", seconds: 3.2, scroll: [0, 520] },
  ],
};

/** From and to, in seconds of the walkthrough: Yixuan's discs, a Codex page, Today. Remielle's discs are on the phone behind. */
const RIDU = [[25.6, 29.4], [55.4, 59.2], [8.9, 12.6]];

/**
 * What the browser saves is a JPEG. Without the exact way from its colours to a film's, players crush the blacks.
 * The film is as large as a sharp display draws it and no larger, as browsers shrink films roughly.
 */
const WEB = "scale=1200:750:flags=lanczos:in_range=pc:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709";
const previews = (name) => join(root, "public/previews", `${name}.mp4`);
/** slug: the clips, then what is done to each of them. */
const cuts = {
  "ridu-station": [RIDU.map(([from, to]) => ({ file: previews("ridu-iphone-walkthrough"), from, seconds: to - from })), "scale=552:1200:flags=lanczos"],
  "wirt-dash": [[{ file: previews("wirt-dash"), from: 3.1, seconds: 7 }], "crop=900:564:150:156,scale=1600:1002:flags=lanczos,cas=.4"],
};

const args = process.argv.slice(2);
const look = args.includes("--look");
const picked = args.filter((arg) => arg !== "--look");
const known = [...Object.keys(films), ...Object.keys(cuts)];
const unknown = picked.find((slug) => !known.includes(slug));
if (unknown) throw new Error(`Unknown film: ${unknown}`);
const wanted = (slug) => !picked.length || picked.includes(slug);

const shots = join(root, ".verify-shots");
const stages = join(root, "public/stages");
mkdirSync(shots, { recursive: true });
mkdirSync(stages, { recursive: true });

/** Runs ffmpeg, and hands back its input to write frames to. */
function ffmpeg(options) {
  const child = spawn("ffmpeg", ["-v", "error", "-y", ...options], { stdio: ["pipe", "inherit", "inherit"], windowsHide: true });
  const done = new Promise((ok, fail) => child.on("error", fail).on("close", (code) => (code ? fail(new Error(`ffmpeg ${code}`)) : ok())));
  return { stdin: child.stdin, done };
}

/** Dissolves the clips into each other, and the last one into the first, so the loop has no seam. */
async function cut(slug, clips, way) {
  const steps = clips.map(({ from = 0, seconds }, i) =>
    `[${i}:v]trim=${from}:${from + seconds},setpts=PTS-STARTPTS,fps=${FPS},${way},format=yuv420p[c${i}]`);
  let total = clips[0].seconds;
  let last = "c0";
  for (let i = 1; i < clips.length; i++) {
    steps.push(`[${last}][c${i}]xfade=duration=${FADE}:offset=${(total - FADE).toFixed(3)}[x${i}]`);
    total += clips[i].seconds - FADE;
    last = `x${i}`;
  }
  steps.push(`[${last}]split[a][b]`, `[a]trim=${FADE},setpts=PTS-STARTPTS[body]`, `[b]trim=0:${FADE},setpts=PTS-STARTPTS[head]`,
    `[body][head]xfade=duration=${FADE}:offset=${(total - 2 * FADE).toFixed(3)}[v]`);
  await ffmpeg([...clips.flatMap(({ file }) => ["-i", file]), "-filter_complex", steps.join(";"), "-map", "[v]", "-an", "-threads", "4",
    "-c:v", "libx264", "-preset", "slow", "-crf", "25", "-maxrate", "3M", "-bufsize", "6M", "-pix_fmt", "yuv420p", "-color_range", "tv", "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709",
    "-movflags", "+faststart", join(stages, `${slug}.mp4`)]).done;
  // A device's picture is rendered with the first frame on its screen, as sharp as it was filmed
  if (slug !== "wirt-dash") await ffmpeg(["-ss", String((clips[0].from ?? 0) + FADE), "-i", clips[0].file, "-frames:v", "1",
    "-c:v", "libwebp", "-quality", "92", join(root, "assets/blender/screens", `${slug}.webp`)]).done;
  console.log(slug);
}

const ease = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

async function shoot(browser, origin, slug, reels) {
  const page = await browser.newPage({ viewport: VIEW, deviceScaleFactor: SCALE, colorScheme: "dark", bypassCSP: true });
  const motion = await page.context().newCDPSession(page);
  await motion.send("Animation.enable");
  await page.clock.install();
  const clips = [];
  for (const [i, { url, ready, seconds, scroll = [0, 0], press = {} }] of films[slug].entries()) {
    /** Opens the page and goes through the scene once, to bring in what waits to be scrolled to. */
    const open = async () => {
      await page.goto("about:blank");
      await page.goto(url.startsWith("/") ? origin + url : url, { waitUntil: "domcontentloaded" });
      await page.getByText(ready).first().waitFor({ timeout: 40000 });
      const scroller = await page.evaluateHandle(() => [...document.querySelectorAll("*")].find((el) =>
        el.scrollHeight > el.clientHeight + 40 && el.clientWidth > innerWidth / 2 && /auto|scroll/.test(getComputedStyle(el).overflowY)) ?? document.scrollingElement);
      await scroller.evaluate(async (el, to) => {
        el.style.scrollBehavior = "auto";
        for (let y = 0; y <= to + innerHeight; y += 250) {
          el.scrollTop = y;
          await new Promise((done) => setTimeout(done, 90));
        }
        el.scrollTop = 0;
      }, scroll[1]);
      return scroller;
    };
    // The second time all of it is at hand, and whatever plays on arrival is still at its start
    await open();
    const scroller = await open();
    await page.waitForFunction(() => [...document.images].every((img) => {
      const { top, bottom } = img.getBoundingClientRect();
      return img.complete || bottom < 0 || top > 2 * innerHeight;
    }), null, { timeout: 30000 });
    await page.waitForTimeout(1200);
    if (look) {
      await page.screenshot({ path: join(shots, `film-${slug}-${i}.png`) });
      continue;
    }
    const frames = Math.round(seconds * FPS);
    const file = join(reels, `${slug}-${i}.mkv`);
    const reel = ffmpeg(["-f", "image2pipe", "-c:v", "mjpeg", "-framerate", String(FPS), "-i", "-", "-c", "copy", file]);
    // A frame takes several times longer to save than to show. What moves by itself waits for it.
    await motion.send("Animation.setPlaybackRate", { playbackRate: 0.2 });
    await page.clock.pauseAt(await page.evaluate(() => Date.now() + 100));
    const at = (frame) => Math.round(frame * 1000 / FPS);
    for (let frame = 0; frame < frames; frame++) {
      // The scene rests at both ends, under the dissolves.
      const t = Math.min(1, Math.max(0, (frame / FPS - FADE) / (seconds - 2 * FADE)));
      await scroller.evaluate((el, y) => { el.scrollTop = y; }, scroll[0] + (scroll[1] - scroll[0]) * ease(t));
      const key = press[frame / FPS];
      if (key) await page.keyboard.press(key);
      await page.clock.runFor(at(frame + 1) - at(frame));
      reel.stdin.write(await page.screenshot({ type: "jpeg", quality: 95 }));
    }
    reel.stdin.end();
    await reel.done;
    await motion.send("Animation.setPlaybackRate", { playbackRate: 1 });
    await page.clock.resume();
    clips.push({ file, seconds });
  }
  await page.close();
  if (!look) await cut(slug, clips, WEB);
}

const reels = mkdtempSync(join(tmpdir(), "stages-"));
const server = await serve(join(root, "public"));
const browser = await launchChrome();
try {
  const web = Object.keys(films).filter(wanted);
  await Promise.all([
    ...web.map((slug) => shoot(browser, `http://127.0.0.1:${server.address().port}`, slug, reels)),
    ...Object.entries(cuts).filter(([slug]) => wanted(slug) && !look).map(([slug, [clips, way]]) => cut(slug, clips, way)),
  ]);
} finally {
  await browser.close();
  server.close();
  rmSync(reels, { recursive: true, force: true });
}
