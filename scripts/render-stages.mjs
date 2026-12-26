// Render the devices on the /work/ stages, and the pictures that fill the others:
//
//   node scripts/render-stages.mjs [slug ...] [--draft]
//
// A game fills its stage with the first frame of its film, or with a still, and every stage carries its wordmark.
// A device shows the first frame of its film (scripts/shoot-stages.mjs), so the film starts where the picture
// stops. assets/blender/stages.py models and lights it on the processor, on four threads at low priority.
// `--light` draws the backdrops and stops there.
// Writes public/stages/ and src/components/paper/stages.json. Needs ffmpeg, Chrome or CHROME_PATH, and
// Blender 5.3 or BLENDER_PATH. `--draft` renders small and rough into .verify-shots/ and writes neither.
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { constants, setPriority, tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { launchChrome } from "./launch-chrome.mjs";

const root = resolve(import.meta.dirname, "..");
const stages = join(root, "public/stages");
const places = join(root, "src/components/paper/stages.json");
const devices = ["vinskal", "corp", "ridu-station", "thorddd", "rr-custom-homes", "thock-co", "kslop"];
/** Fuh You Dev! keeps its crew, and leaves out the menu to their left. */
const scenes = {
  cyberworlds: ["public/previews/cyberworlds.mp4"],
  "nightline-90": ["public/previews/nightline-90.mp4"],
  "wirt-dash": ["public/stages/wirt-dash.mp4"],
  fuhdev: ["src/content/projects/fuhdev/title.webp", "crop=1500:1690:1370:0"],
};
/** The light behind each device is the horizon's, from its white heat out to rose, and its night. Vinskal stands over the limb itself. */
const above = (outward) => `calc(220vmax ${outward < 0 ? "-" : "+"} ${Math.abs(outward)}vh)`;
const lights = {
  vinskal: `radial-gradient(circle at 50% calc(74vh + 220vmax), ${[["#05070d", -40], ["#081222", -13], ["#143354", -3], ["#2f6a98", -0.5], ["#d9f9ff", 0], ["#fce8c7", 0.5],
    ["#fdbc78", 2.5], ["#ee7b3c", 8], ["#a8443a", 17], ["#54273a", 28], ["#1f1729", 42], ["#0a0d18", 60]].map(([hex, outward]) => `${hex} ${above(outward)}`)})`,
  corp: "radial-gradient(120% 90% at 42% 34%, #fffdf8, #f8f1e4 46%, #e6dac6)",
  "ridu-station": "radial-gradient(130% 100% at 24% 12%, #fdf3df, #fce0b2 34%, #fbbd7c 66%, #f0955a)",
  thorddd: "radial-gradient(90% 64% at 52% 44%, #2f6a98, #1a4a72 44%, #0d284a 78%, #071a33)",
  "rr-custom-homes": "linear-gradient(168deg, #f7f0e3, #ecdcc0 58%, #d3b78c)",
  "thock-co": "radial-gradient(90% 66% at 46% 40%, #6d2a62, #3a1640 46%, #180b20 88%)",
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

const args = process.argv.slice(2);
const draft = args.includes("--draft");
const light = args.includes("--light");
const picked = args.filter((arg) => !arg.startsWith("--"));
const unknown = picked.find((slug) => !devices.includes(slug) && !scenes[slug]);
if (unknown) throw new Error(`Unknown stage: ${unknown}`);
const all = [...devices, ...Object.keys(scenes)];
const wanted = devices.filter((slug) => !picked.length || picked.includes(slug));

const ffmpeg = (...options) => execFileSync("ffmpeg", ["-v", "error", "-y", ...options], { windowsHide: true, stdio: "inherit" });
const data = (path, type) => `data:image/${type};base64,${readFileSync(join(root, path)).toString("base64")}`;

const pictures = mkdtempSync(join(tmpdir(), "screens-"));
const out = draft ? join(root, ".verify-shots/stages") : mkdtempSync(join(tmpdir(), "stages-"));
mkdirSync(out, { recursive: true });
for (const folder of ["marks", "light"]) mkdirSync(join(stages, folder), { recursive: true });

const webp = (from, filter, to, quality) => ffmpeg("-i", from, "-frames:v", "1", "-vf", filter,
  "-c:v", "libwebp", "-quality", String(quality), "-compression_level", "6", "-preset", "picture", join(stages, to));
if (!draft) {
  for (const slug of all.filter((slug) => !picked.length || picked.includes(slug))) {
    if (scenes[slug]) webp(join(root, scenes[slug][0]), scenes[slug][1] ?? "null", `${slug}.webp`, 88);
    const mark = join(root, "scripts/prints", `${slug}.png`);
    if (existsSync(mark)) webp(mark, `format=rgba,${WHITE.includes(slug) ? "lutrgb=r=244:g=243:b=239," : ""}scale='min(iw,560)':-1:flags=lanczos`, `marks/${slug}.webp`, 92);
  }
}

/** Draws the light in the browser, and keeps every step of it: a compressed gradient shows its bands. */
async function shine() {
  const browser = await launchChrome(["--disable-gpu"]);
  const draw = async (name, image, width, height) => {
    const page = await browser.newPage({ viewport: { width, height } });
    await page.setContent(`<body style="margin:0; height:100vh; background:${image}">`);
    const file = join(pictures, `light-${name}.png`);
    await page.screenshot({ path: file, omitBackground: true });
    await page.close();
    ffmpeg("-i", file, "-c:v", "libwebp", "-lossless", "1", "-compression_level", "6", join(stages, "light", `${name}.webp`));
  };
  for (const slug of wanted) await draw(slug, lights[slug], ...(slug === "vinskal" ? [640, 640] : [480, 480]));
  for (const [name, image] of Object.entries(shades)) await draw(name, image, 4, 220);
  await browser.close();
}

/** ThorDDD has no film. Its window sits on the desk it streams, and the handheld shows both halves of that. */
async function thor() {
  const [peaks, valley] = ["peaks", "valley"].map((name) => data(`assets/blender/screens/${name}.svg`, "svg+xml"));
  const browser = await launchChrome(["--disable-gpu"]);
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
  await browser.close();
}

try {
  if (!draft) await shine();
  for (const slug of light ? [] : wanted) {
    if (slug === "thorddd") await thor();
    // The page laps the film over the edge of the screen, so the picture is cropped by the same amount. Without this the first frame jumps.
    else ffmpeg("-i", join(root, "assets/blender/screens", `${slug}.webp`), "-vf", "format=rgb24,crop=iw/1.006:ih/1.006", join(pictures, `${slug}.png`));
    if (slug === "ridu-station") ffmpeg("-ss", String(REMIELLE), "-i", WALKTHROUGH, "-frames:v", "1", join(pictures, "ridu-remielle.png"));
  }

  if (wanted.length && !light) await new Promise((done, fail) => {
    const blender = spawn(process.env.BLENDER_PATH ?? "blender", [
      "--background", "--factory-startup", "-noaudio", "-t", "4", "--python-exit-code", "1",
      "--python", join(root, "assets/blender/stages.py"), "--", pictures, out, draft ? "0.4" : "1", ...wanted,
    ], { stdio: ["ignore", "pipe", "inherit"], windowsHide: true });
    setPriority(blender.pid, constants.priority.PRIORITY_BELOW_NORMAL);
    blender.stdout.on("data", (text) => { for (const line of String(text).split("\n")) if (/rendered|Error|File /.test(line)) console.log(line.trim()); });
    blender.on("error", fail).on("close", (code) => (code ? fail(new Error(`Blender ${code}`)) : done()));
  });

  if (!draft && !light) {
    const placed = existsSync(places) ? JSON.parse(readFileSync(places, "utf8")) : {};
    for (const slug of wanted) {
      placed[slug] = JSON.parse(readFileSync(join(out, `${slug}.json`), "utf8"));
      for (const [width, tag] of [[2000, ""], [1000, "-1000"]]) {
        webp(join(out, `${slug}.png`), `scale='min(iw,${width})':-2:flags=lanczos,format=yuva420p`, `${slug}${tag}.webp`, 86);
      }
    }
    writeFileSync(places, JSON.stringify(placed, null, 2) + "\n");
  }
} finally {
  rmSync(pictures, { recursive: true, force: true });
  if (!draft) rmSync(out, { recursive: true, force: true });
}
