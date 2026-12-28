// Film what plays on the devices at /work/, whole screens at a time:
//
//   node scripts/shoot-stages.mjs [slug ...] [--look]
//
// The web products are filmed from their public demos, and SeoulWalk from its redesign in scripts/seoulwalk/,
// a frame at a time, so a slow machine films as smoothly as a fast one. Ridu Station is cut from its walkthrough,
// and only from Today, Agents and Codex. Wirt Dash is cut from its preview, closer in
// and under the HUD. `--look` saves the first frame of each scene
// to .verify-shots/ and films nothing. VINSKAL_DEMO_URL films another build of that demo.
// What Vinskal's laptops show goes to .verify-shots/takes/, for scripts/render-stages.mjs to put on them. So does
// SeoulWalk's take, for scripts/render-seoulwalk.mjs to put in its article.
// Needs ffmpeg, and Chrome or CHROME_PATH.
import { spawn } from "node:child_process";
import { copyFileSync, mkdirSync } from "node:fs";
import { withRenderFolder } from "./render-folder.mjs";
import { basename, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { launchChrome } from "./launch-chrome.mjs";
import { film as walkthrough, glimpse } from "./seoulwalk/film.mjs";
import { serve } from "./serve-export.mjs";

const root = resolve(import.meta.dirname, "..");
const VIEW = { width: 1200, height: 750 };
/** Filmed larger than it is shown, so it comes out clean. */
const SCALE = 4 / 3;
const FPS = 60;
const FADE = 0.5;
/** Frames from one typed key to the next. */
const KEY = 2;
/** Frames that go by before the camera rolls, for everything that plays on arrival. */
const SETTLE = 3 * FPS;

const vinskal = process.env.VINSKAL_DEMO_URL ?? "https://vinskal.com/#/demo";
const rnr = "https://www.rnrcustomhomes.com";
const thock = "https://thockco.com";
const kslop = "https://kaushrajesh.com/kslop";
const corp = "/company-demo/index.html#/apps/company";
const seoulwalk = pathToFileURL(join(root, "scripts/seoulwalk/index.html"));

/**
 * `scroll` is how far the scene travels, in the page or in the first thing on it that scrolls. Without it nothing is
 * scrolled. `cues` are what a hand does in the scene: at which second, one of `hands` or "type", and on what. A cue
 * before second 0 is off camera. "skip" leaves out so many seconds, so a room that fades in from black is cut to when it is all there. `after` lets a live demo run on until its words are in it, and for so many seconds more.
 * `rooms` are the ones a single take goes through. They are opened once beforehand, as nothing loads while the clock stands still.
 *
 * Never scroll a chat: its log keeps itself at the latest message and loads older ones at the top, so a scroll on every
 * frame makes it jump, empty and fill again on camera.
 */
const films = {
  // One take, so nothing has to load under a dissolve: Mara's work and what her helper found, a post-mortem in the
  // mail, a release that waits for a yes, the release line, every running step, and the whole company.
  corp: [
    {
      url: `${corp}/S59`, ready: "Mara Ellis", rooms: ["S59/mail", "S65", "releases", "picture", "now", "S59"], after: ["Run the whole suite on the joined version", 2], seconds: 18.4,
      cues: [[-2.8, "click", ".k-task-plan-head [data-plan-toggle] >> nth=0"], [-2.4, "click", "[data-subagent^=slow-pages] >> visible=true >> nth=-1"],
        [-1.4, "click", ".k-chat-jump"], [-1, "show", ".k-subchat-said table"], [1.6, "click", ".k-subchat >> text=Worked 26s"], [2.3, "click", ".k-subchat >> text=Read src/pages.ts"],
        [5, "go", "S59/mail"], [5, "skip", 0.6], [6.3, "click", "text=Post-mortem: the station search"],
        [8.2, "click", ".ca-row[data-id=S65]"], [8.2, "skip", 0.6], [8.2, "show", "text=What changes"],
        [9.6, "click", "text=Approve"], [9.6, "skip", 0.6], [11, "go", "releases"], [11, "skip", 0.6],
        [13.2, "go", "picture"], [13.2, "skip", 0.6], [15.2, "click", ".ca-now"], [15.2, "skip", 0.6]],
    },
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
  seoulwalk: [{ url: `${seoulwalk}#plan`, ready: "Check this route", ...walkthrough }],
  kslop: [
    { url: `${kslop}/`, ready: "Drive I-90 into Chicago", seconds: 4, cues: [[0, "press", "ArrowRight"], [1.4, "press", "ArrowRight"]] },
    { url: `${kslop}/games/nightline-90/`, ready: "Last played", seconds: 3.2, scroll: [0, 520] },
  ],
};

/**
 * What is on the laptops in a showcase (assets/blender/stages.py): one long scene for each, on a screen the shape of its panel.
 * The first runs half a second longer than the film, for the loop to dissolve in. `light` is the product's light mode.
 * The height is even, as half a row at the bottom of the picture shows up as a white line.
 */
const TAKE = { width: 1344, height: 872 };
const takes = {
  vinskal: {
    front: {
      url: `${vinskal}/applications`, ready: "Your packages", seconds: 18.3,
      cues: [[1.9, "click", "role=link[name=/^Jobs/]"],
        [2.6, "click", "role=textbox"], [2.7, "type", "Senior software engineer working on infrastructure"], [4.5, "press", "Enter"],
        [11.4, "click", "role=link[name=/^Studio/]"], [13.4, "click", "text=Frontend Software"], [14.1, "click", "role=tab[name=/^Résumé/]"], [15.0, "press", "t"]],
    },
    beside: {
      url: `${vinskal}/today`, ready: "Read it before it goes anywhere.", seconds: 11.5, light: true,
      cues: [[-2.9, "click", "role=link[name=/^Applications/]"], [-1.9, "click", "role=link[name=/^Today/]"],
        [3.6, "click", "text=Review application"], [4.8, "click", "role=tab[name=/^Questions/]"], [6.1, "click", "role=button[name=/^Answer/]"]],
    },
  },
};

/** Lets the page go on without filming it, until it is ready to be filmed. */
async function hold(page, ready, what) {
  for (let ran = 0; !(await ready()); ran += 16) {
    if (ran > 5000) throw new Error(`Still waiting for ${what}`);
    await page.clock.runFor(16);
  }
}

const hands = {
  click: (page, selector) => page.click(selector),
  press: (page, key) => page.keyboard.press(key),
  /** SeoulWalk's next screen, when time has gone by in between. */
  play: (page, screen) => page.evaluate((screen) => window.play(screen), screen),
  /** Corp's own router, for a room that takes more than one click. */
  go: (page, path) => page.evaluate((to) => window.companyDemoLocation.assign(`/apps/company/${to}`), path),
  show: async (page, selector) => {
    const there = page.locator(selector).first();
    await hold(page, () => there.isVisible(), selector);
    await there.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
    // A chat pulls back to its end unless it hears of the scroll, and it hears of it with the next frame
    await picture(page);
  },
};

/** From and to, in seconds of the walkthrough: Yixuan's discs, a Codex page, Today. Remielle's discs are on the phone behind. */
const RIDU = [[5, 8.8], [15, 18.8], [0, 3.7]];

/**
 * What the browser saves is a JPEG. Without the exact way from its colours to a film's, players crush the blacks.
 * The film is as large as a sharp display draws it and no larger, as browsers shrink films roughly.
 */
const WEB = "scale=1200:750:flags=lanczos:in_range=pc:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709";
/** A phone instead of a laptop, at the size and the scale it is filmed. Its film is as large as Ridu Station's. */
const phones = { seoulwalk: [{ width: 392, height: 852 }, 2] };
const previews = (name) => join(root, "public/previews", `${name}.mp4`);
/** slug: the clips, then what is done to each of them. */
const cuts = {
  "ridu-station": [RIDU.map(([from, to]) => ({ file: previews("ridu-iphone-walkthrough"), from, seconds: to - from })), "scale=552:1200:flags=lanczos"],
  "wirt-dash": [[{ file: previews("wirt-dash"), from: 3.1, seconds: 7 }], "crop=900:564:150:156,scale=1600:1002:flags=lanczos,cas=.4"],
};

const args = process.argv.slice(2);
const look = args.includes("--look");
const picked = args.filter((arg) => arg !== "--look");
const known = [...Object.keys(films), ...Object.keys(cuts), ...Object.keys(takes)];
const unknown = picked.find((slug) => !known.includes(slug));
if (unknown) throw new Error(`Unknown film: ${unknown}`);
const wanted = (slug) => !picked.length || picked.includes(slug);

const shots = join(root, ".verify-shots");
const stages = join(root, "public/stages");
const screens = join(shots, "takes");
mkdirSync(screens, { recursive: true });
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
    `[body][head]xfade=duration=${FADE}:offset=${(total - 2 * FADE).toFixed(3)},setparams=range=tv:color_primaries=bt709:color_trc=bt709:colorspace=bt709[v]`);
  await ffmpeg([...clips.flatMap(({ file }) => ["-i", file]), "-filter_complex", steps.join(";"), "-map", "[v]", "-an", "-threads", "4",
    "-c:v", "libx264", "-preset", "slow", "-crf", "25", "-maxrate", "3M", "-bufsize", "6M", "-pix_fmt", "yuv420p",
    "-movflags", "+faststart", join(stages, `${slug}.mp4`)]).done;
  // A device's picture is rendered with the first frame on its screen, as sharp as it was filmed
  if (slug !== "wirt-dash") await ffmpeg(["-ss", String((clips[0].from ?? 0) + FADE), "-i", clips[0].file, "-frames:v", "1",
    "-c:v", "libwebp", "-quality", "92", join(root, "assets/blender/screens", `${slug}.webp`)]).done;
  console.log(slug);
}

/** What Corp shows in place of a room or a chat that is not there yet. A frame with one of these in it is a flicker in the film. */
const LOADING = "[data-app-loading], [data-loading], .demo-loading, .k-skeleton";

/** A page at rest paints nothing, and Chrome waits a second or more for a frame to save. A pixel nobody can see keeps it painting. */
async function picture(page) {
  let taken = false;
  const shot = page.screenshot({ type: "jpeg", quality: 95 }).finally(() => { taken = true; });
  for (let on = 0; !taken; on ^= 1) await page.evaluate((on) => {
    const pixel = document.getElementById("film-pixel") ?? document.documentElement.appendChild(Object.assign(document.createElement("i"), { id: "film-pixel" }));
    pixel.style.cssText = `position:fixed;top:0;left:0;width:1px;height:1px;pointer-events:none;background:rgb(0 0 0/${on ? 0.4 : 0.8}%)`;
  }, on);
  return shot;
}

const ease = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

async function shoot(browser, origin, file, { url, ready, rooms = [], after, seconds, scroll, cues = [], light }, viewport = VIEW, deviceScaleFactor = SCALE) {
  const reel = basename(file, ".mkv");
  const page = await browser.newPage({ viewport, deviceScaleFactor, colorScheme: light ? "light" : "dark", bypassCSP: true });
  const motion = await page.context().newCDPSession(page);
  await motion.send("Animation.enable");
  await page.clock.install({ time: new Date().setHours(9, 41, 0, 0) });
  /** Opens the page and goes through the scene once, to bring in what waits to be scrolled to. */
  const open = async () => {
    await page.goto("about:blank");
    await page.goto(url.startsWith("/") ? origin + url : url, { waitUntil: "domcontentloaded" });
    await page.getByText(ready).first().waitFor({ timeout: 40000 });
    const scroller = await page.evaluateHandle(() => [...document.querySelectorAll("*")].find((el) =>
      el.scrollHeight > el.clientHeight + 40 && el.clientWidth > innerWidth / 2 && /auto|scroll/.test(getComputedStyle(el).overflowY)) ?? document.scrollingElement);
    if (scroll) await scroller.evaluate(async (el, to) => {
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
  const loading = page.locator(LOADING).filter({ visible: true });
  for (const room of rooms) {
    await hands.go(page, room);
    await page.waitForTimeout(400);
    await loading.first().waitFor({ state: "hidden" });
  }
  const stop = async () => page.clock.pauseAt(await page.evaluate(() => Date.now() + 100));
  if (after) {
    await stop();
    const [words, more] = after;
    const there = page.getByText(words).first();
    for (let minutes = 0; !(await there.isVisible()); minutes += 1 / 30) {
      if (minutes > 10) throw new Error(`${reel}: "${words}" never came`);
      await page.clock.fastForward(2000);
    }
    await page.clock.runFor(more * 1000);
  }
  if (look) {
    await page.screenshot({ path: join(shots, `film-${reel}.png`) });
    return page.close();
  }
  const film = ffmpeg(["-f", "image2pipe", "-c:v", "mjpeg", "-framerate", String(FPS), "-i", "-", "-c", "copy", file]);
  // When a cue fails, the clip is let go of and can be deleted
  page.once("close", () => film.stdin.end());
  // A <details> opens in a pseudo-element that getAnimations leaves out, so DevTools steps that one
  const folds = new Map();
  motion.on("Animation.animationStarted", ({ animation: { id, name, source } }) => {
    if (/^(height|content-visibility)$/.test(name)) folds.set(id, { time: 0, end: source.duration });
  });
  // The page's clock and its animations stand still, and take one step a frame together
  await motion.send("Animation.setPlaybackRate", { playbackRate: 0 });
  if (!after) await stop();
  const at = (frame) => Math.round(frame * 1000 / FPS);
  const pass = async (step) => {
    await page.clock.runFor(step);
    // Motion starts an animation by the page's clock, which is ahead of the browser's own, so what is yet to start starts now.
    // What runs on a scroll timeline goes by the scroll alone.
    await page.evaluate((step) => {
      for (const animation of document.getAnimations()) {
        if (animation.timeline !== document.timeline || animation.playState !== "running") continue;
        animation.currentTime = Math.max(0, animation.currentTime) + step * animation.playbackRate;
      }
    }, step);
    for (const [id, fold] of folds) {
      fold.time += step;
      // One that was cut short is gone by now
      await motion.send("Animation.seekAnimations", { animations: [id], currentTime: fold.time }).catch(() => {});
      if (fold.time > fold.end) folds.delete(id);
    }
  };
  for (let frame = -SETTLE; frame < Math.round(seconds * FPS); frame++) {
    // The scene rests at both ends, under the dissolves.
    const t = Math.min(1, Math.max(0, (frame / FPS - FADE) / (seconds - 2 * FADE)));
    if (scroll) await scroller.evaluate((el, y) => { el.scrollTop = y; }, scroll[0] + (scroll[1] - scroll[0]) * ease(t));
    for (const [second, hand, what] of cues) {
      const since = frame - Math.round(second * FPS);
      if (hand === "skip") { for (let i = 0; !since && i < what * FPS; i++) await pass(at(i + 1) - at(i)); }
      else if (hand !== "type") { if (!since) await hands[hand](page, what); }
      else if (since >= 0 && since % KEY === 0 && since / KEY < what.length) await page.keyboard.type(what[since / KEY]);
    }
    await pass(at(frame + 1) - at(frame));
    if (frame < 0) continue;
    // Chrome gets one frame of its own to paint the step. Without it a blurred panel is now and then caught half drawn.
    await page.waitForTimeout(25);
    await hold(page, async () => !(await loading.count()), `${reel} to load at ${(frame / FPS).toFixed(2)} s`);
    film.stdin.write(await picture(page));
  }
  film.stdin.end();
  await film.done;
  await page.close();
  return { file, seconds };
}

async function record(browser, server, reels) {
  const origin = `http://127.0.0.1:${server.address().port}`;
  for (const slug of Object.keys(films).filter(wanted)) {
    const clips = await Promise.all(films[slug].map((scene, i) => shoot(browser, origin, join(reels, `${slug}-${i}.mkv`), scene, ...(phones[slug] ?? []))));
    if (look) continue;
    if (slug === "seoulwalk") {
      const [{ file }] = clips;
      copyFileSync(file, join(screens, "seoulwalk.mkv"));
      clips.splice(0, 1, ...glimpse.map(([from, seconds]) => ({ file, from, seconds })));
    }
    await cut(slug, clips, phones[slug] ? WEB.replace("1200:750", "552:1200") : WEB);
  }
  for (const slug of Object.keys(takes).filter(wanted)) {
    await Promise.all(Object.entries(takes[slug]).map(([screen, scene]) => shoot(browser, origin, join(screens, `${slug}-${screen}.mkv`), scene, TAKE, 1.5)));
  }
  if (!look) for (const [slug, [clips, way]] of Object.entries(cuts).filter(([slug]) => wanted(slug))) await cut(slug, clips, way);
}

await withRenderFolder("stages-", async reels => {
  const server = await serve(join(root, "public"));
  let browser;
  try {
    browser = await launchChrome();
    await record(browser, server, reels);
  } finally {
    await Promise.all([browser?.close(), server[Symbol.asyncDispose]()]);
  }
});
