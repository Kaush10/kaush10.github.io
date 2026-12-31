// Render the devices on the /work/ stages, and the pictures that fill the others:
//
//   node scripts/render-stages.mjs [slug ...] [--draft] [--resume]
//
// A game fills its stage with the first frame of its film, or with a still, and every stage carries its wordmark.
// A device shows the first frame of its film (scripts/shoot-stages.mjs), so the film starts where the picture
// stops. assets/blender/stages.py models and lights it on the processor, on four threads at low priority.
// `--light` draws the backdrops and stops there.
// Writes public/stages/ and src/components/paper/stages.json. Needs ffmpeg, Chrome or CHROME_PATH, and
// Blender 5.3 or BLENDER_PATH. `--draft` renders small and rough into .verify-shots/ and writes neither.
//
// A showcase is a film of the laptops themselves, from what scripts/shoot-stages.mjs shot for their screens. Blender draws it
// on the graphics processor, a frame at a time into .verify-shots/. `--resume` keeps the frames that are there already.
import { execFileSync, spawn } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { constants, setPriority } from "node:os";
import { withRenderFolder } from "./render-folder.mjs";
import { join, resolve } from "node:path";
import { launchChrome } from "./launch-chrome.mjs";

const root = resolve(import.meta.dirname, "..");
const stages = join(root, "public/stages");
const places = join(root, "src/components/paper/stages.json");
const devices = ["corp", "ridu-station", "thorddd", "rr-custom-homes", "thock-co", "seoulwalk", "kslop"];
const showcases = ["vinskal"];
/** Fuh You Dev! keeps its crew, and leaves out the menu to their left. */
const scenes = {
  cyberworlds: ["public/stages/cyberworlds.mp4"],
  "nightline-90": ["public/stages/nightline-90.mp4"],
  "wirt-dash": ["public/stages/wirt-dash.mp4"],
  fuhdev: ["src/content/projects/fuhdev/title.webp", "crop=1500:1690:1370:0"],
};
/** The light behind each device is the horizon's, from its white heat out to rose, and its night. A showcase has its own. */
const lights = {
  corp: "radial-gradient(120% 90% at 42% 34%, #fffdf8, #f8f1e4 46%, #e6dac6)",
  "ridu-station": "radial-gradient(130% 100% at 24% 12%, #fdf3df, #fce0b2 34%, #fbbd7c 66%, #f0955a)",
  thorddd: "radial-gradient(90% 64% at 52% 44%, #2f6a98, #1a4a72 44%, #0d284a 78%, #071a33)",
  "rr-custom-homes": "linear-gradient(168deg, #f7f0e3, #ecdcc0 58%, #d3b78c)",
  "thock-co": "radial-gradient(90% 66% at 46% 40%, #6d2a62, #3a1640 46%, #180b20 88%)",
  seoulwalk: "radial-gradient(130% 100% at 24% 12%, #fbe9e2, #f4c6b8 36%, #e3988c 70%, #c97a76)",
  kslop: "radial-gradient(84% 62% at 50% 42%, #2c4257, #182635 44%, #0c131c 80%, #080c13)",
};
/** Over a game: 220px from the top for the rooms' links, and a third from the bottom for the wordmark. */
const shades = {
  dusk: "linear-gradient(rgb(5 7 14 / .84), rgb(5 7 14 / .74) 64px, rgb(5 7 14 / .3) 128px, transparent)",
  night: "linear-gradient(transparent, rgb(5 7 14 / .62))",
};
/** The wordmarks in scripts/prints/, dark or in their own colours. These two turn white, for a dark stage. */
const WHITE = ["vinskal", "thock-co"];
/** What is on a second screen, next to the one with the film. */
const WALKTHROUGH = join(root, "public/previews/ridu-iphone-walkthrough.mp4");
const REMIELLE = 10;
/** SeoulWalk's second phone, from scripts/render-seoulwalk.mjs, without the label and the bezel it has in the article. */
const ROUTE = join(root, "src/content/projects/seoulwalk/route.webp");

const args = process.argv.slice(2);
const draft = args.includes("--draft");
const light = args.includes("--light");
const resume = args.includes("--resume");
const picked = args.filter((arg) => !arg.startsWith("--"));
const all = [...showcases, ...devices, ...Object.keys(scenes)];
const unknown = picked.find((slug) => !all.includes(slug));
if (unknown) throw new Error(`Unknown stage: ${unknown}`);
const among = (slugs) => slugs.filter((slug) => !picked.length || picked.includes(slug));
const wanted = among(devices);

const ffmpeg = (...options) => execFileSync("ffmpeg", ["-v", "error", "-y", ...options], { windowsHide: true, stdio: "inherit" });
const data = (path, type) => `data:image/${type};base64,${readFileSync(join(root, path)).toString("base64")}`;

const webp = (from, filter, to, quality) => ffmpeg("-i", from, "-frames:v", "1", "-vf", filter,
  "-c:v", "libwebp", "-quality", String(quality), "-compression_level", "6", "-preset", "picture", join(stages, to));
/** Draws the light in the browser, and keeps every step of it: a compressed gradient shows its bands. */
async function shine(browser, pictures) {
  const draw = async (name, image, width, height) => {
    const page = await browser.newPage({ viewport: { width, height } });
    await page.setContent(`<body style="margin:0; height:100vh; background:${image}">`);
    const file = join(pictures, `light-${name}.png`);
    await page.screenshot({ path: file, omitBackground: true });
    await page.close();
    ffmpeg("-i", file, "-c:v", "libwebp", "-lossless", "1", "-compression_level", "6", join(stages, "light", `${name}.webp`));
  };
  for (const slug of wanted) await draw(slug, lights[slug], 480, 480);
  for (const [name, image] of Object.entries(shades)) await draw(name, image, 4, 220);
}

/** ThorDDD has no film. Its window sits on the desk it streams, and the handheld shows both halves of that. */
async function thor(browser, pictures) {
  const [peaks, valley] = ["peaks", "valley"].map((name) => data(`assets/blender/screens/${name}.svg`, "svg+xml"));
  const draw = async (name, width, height, html) => {
    const page = await browser.newPage({ viewport: { width, height } });
    await page.setContent(`<style>body { margin:0; height:100vh; display:grid; place-items:center; background-size:cover; background-position:50% }</style>${html}`);
    await page.evaluate(() => Promise.all([...document.images].map((img) => img.decode())));
    await page.screenshot({ path: join(pictures, `${name}.png`) });
    await page.close();
  };
  await draw("thor-top", 1600, 900, `<body style="background-image:url(${peaks})">`);
  await draw("thor-bottom", 1240, 1080, `<body style="background-image:url(${valley})">`);
  await draw("thorddd", 2000, 1250, `<body style="background-image:linear-gradient(rgb(4 12 34 / .5), rgb(4 12 34 / .5)), url(${peaks})">
    <img src="${data("src/content/projects/thorddd/session.webp", "webp")}" style="width:1580px; border-radius:16px; box-shadow:0 0 0 1px rgb(255 255 255 / .16), 0 40px 90px rgb(0 0 0 / .55)">`);
}

const blender = (pictures, to, slugs) => new Promise((done, fail) => {
  const child = spawn(process.env.BLENDER_PATH ?? "blender", [
    "--background", "--factory-startup", "-noaudio", "-t", "4", "--python-exit-code", "1",
    "--python", join(root, "assets/blender/stages.py"), "--", pictures, to, draft ? "0.4" : "1", join(root, ".verify-shots/takes"), ...slugs,
  ], { stdio: ["ignore", "pipe", "inherit"], windowsHide: true });
  const stop = () => child.kill();
  const signals = ["SIGINT", "SIGTERM", "SIGHUP"];
  for (const signal of signals) process.once(signal, stop);
  child.once("error", fail);
  child.once("close", (code, signal) => {
    for (const name of signals) process.off(name, stop);
    if (code === 0) done();
    else fail(new Error(`Blender ${signal ?? code}`));
  });
  if (child.pid) {
    try {
      setPriority(child.pid, constants.priority.PRIORITY_BELOW_NORMAL);
    } catch (error) {
      child.kill();
      fail(error);
    }
  }
  child.stdout.on("data", (text) => { for (const line of String(text).split("\n")) if (/rendered|Error|File /.test(line)) console.log(line.trim()); });
});

/** The picture in both sizes, and what the page has to know to lay it out. */
function place(slug, from, format, quality) {
  const placed = JSON.parse(readFileSync(places, "utf8"));
  placed[slug] = JSON.parse(readFileSync(join(from, `${slug}.json`), "utf8"));
  writeFileSync(places, JSON.stringify(placed, null, 2) + "\n");
  for (const [width, tag] of [[2000, ""], [1000, "-1000"]]) {
    webp(join(from, `${slug}.png`), `scale='min(iw,${width})':-2:flags=lanczos,format=${format}`, `${slug}${tag}.webp`, quality);
  }
}

await withRenderFolder("stages-", async folder => {
  const pictures = join(folder, "screens");
  const out = draft ? join(root, ".verify-shots/stages") : folder;
  // Frames take long enough to be worth keeping.
  const reels = draft ? out : join(root, ".verify-shots/showcase");
  for (const dir of [pictures, out, reels]) mkdirSync(dir, { recursive: true });
  for (const dir of ["marks", "light"]) mkdirSync(join(stages, dir), { recursive: true });
  if (!draft) {
    for (const slug of among(all)) {
      if (scenes[slug]?.[1]) webp(join(root, scenes[slug][0]), scenes[slug][1], `${slug}.webp`, 88);
      else if (scenes[slug]) for (const [width, tag] of [[1920, ""], [1200, "-1200"]]) {
        webp(join(root, scenes[slug][0]), `scale=${width}:-2:flags=lanczos+accurate_rnd:in_range=tv:in_color_matrix=bt709,format=bgra`, `${slug}${tag}.webp`, 88);
      }
      const mark = join(root, "scripts/prints", `${slug}.png`);
      if (existsSync(mark)) webp(mark, `format=rgba,${WHITE.includes(slug) ? "lutrgb=r=244:g=243:b=239," : ""}scale='min(iw,560)':-1:flags=lanczos`, `marks/${slug}.webp`, 92);
    }
  }
  const drawThor = !light && wanted.includes("thorddd");
  if (!draft || drawThor) {
    const browser = await launchChrome(["--disable-gpu"]);
    try {
      if (!draft) await shine(browser, pictures);
      if (drawThor) await thor(browser, pictures);
    } finally {
      await browser.close();
    }
  }
  for (const slug of light ? [] : wanted) {
    if (slug === "thorddd") continue;
    // The page laps the film over the edge of the screen, so the picture is cropped by the same amount. Without this the first frame jumps.
    ffmpeg("-i", join(root, "assets/blender/screens", `${slug}.webp`), "-vf", "format=rgb24,crop=iw/1.006:ih/1.006", join(pictures, `${slug}.png`));
    if (slug === "ridu-station") ffmpeg("-ss", String(REMIELLE), "-i", WALKTHROUGH, "-frames:v", "1", join(pictures, "ridu-remielle.png"));
    if (slug === "seoulwalk") ffmpeg("-i", ROUTE, "-vf", "format=rgb24,crop=784:1704:18:118", join(pictures, "seoulwalk-route.png"));
  }

  if (wanted.length && !light) await blender(pictures, out, wanted);
  for (const slug of light ? [] : among(showcases)) {
    if (!resume) rmSync(join(reels, `${slug}-plates`), { recursive: true, force: true });
    await blender(pictures, reels, [slug]);
    if (draft) continue;
    copyFileSync(join(reels, `${slug}.mp4`), join(stages, `${slug}.mp4`));
    place(slug, reels, "yuv420p", 90);
  }

  if (!draft && !light) {
    for (const slug of wanted) place(slug, out, "yuva420p", 86);
  }
});
