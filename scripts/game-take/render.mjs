import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdirSync, readFileSync, renameSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { launchChrome } from "../launch-chrome.mjs";
import { buildOf, gamesFolder, hasGame, serveTakes } from "./serve.mjs";
import { GAMES, lengthOf, parseTake } from "./tape.mjs";

const FPS = 60;
const SHOTS = {
  stage: { width: 1920, height: 1792, clean: true, view: { "wirt-dash": [1920, 1080, 2], "nightline-90": [1920, 1792, 1] } },
  wide: { width: 2560, height: 1440, clean: false, view: { "wirt-dash": [1280, 720, 2], "nightline-90": [2560, 1440, 1] } },
};
const GPU = ["--enable-gpu", "--ignore-gpu-blocklist", ...(process.platform === "win32" ? ["--use-angle=d3d11"] : [])];

function prepare({ replay, clean, save }) {
  let now = 1e6, queue = [];
  performance.now = () => now;
  window.requestAnimationFrame = callback => queue.push(callback);
  window.AudioContext = window.webkitAudioContext = undefined;
  window.take = {
    replay, clean,
    pump() {
      now += 1000 / 60;
      const due = queue;
      queue = [];
      for (const callback of due) callback(now);
      return due.length;
    },
  };
  for (const [name, value] of Object.entries(save)) localStorage.setItem(name, value);
}

export const framesOf = take => Math.ceil(lengthOf(take.rows) * FPS / GAMES[take.game].rate);

export async function replay(browser, folder, take, { view: [width, height, deviceScaleFactor], clean = true, onFrame, ...shot }) {
  const { address, film, key } = GAMES[take.game];
  if (!hasGame(folder, take.game)) throw new Error(`There is no build of ${take.game} in ${folder}`);
  const build = buildOf(folder, take.game);
  if (take.build !== build) throw new Error(`This take was played on build ${take.build}. ${folder} holds ${build}`);
  const save = { ...take.save, [key]: JSON.stringify({ ...JSON.parse(take.save[key]), ...film }) };
  const { server, origin } = await serveTakes({ folder, onFrame });
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor });
  try {
    const page = await context.newPage();
    const failed = new Promise((_, fail) => page.once("pageerror", fail));
    await page.addInitScript(prepare, { replay: take, clean, save });
    await page.goto(origin + address);
    await Promise.race([failed, page.waitForFunction(() => window.take.run, null, { polling: 50, timeout: 90_000 })]);
    return await Promise.race([failed, page.evaluate(shot => window.take.run(shot), { to: framesOf(take), ...shot })]);
  } finally {
    await context.close();
    server.closeAllConnections();
    server.close();
  }
}

export function follow(path, from, to, [across, down], { width, height }) {
  const reach = 45, spread = 18, weights = Array.from({ length: 2 * reach + 1 }, (_, i) => Math.exp(-(((i - reach) / spread) ** 2) / 2));
  const total = weights.reduce((sum, weight) => sum + weight);
  const eased = (frame, axis) => weights.reduce((sum, weight, i) => sum + weight * path[Math.min(path.length - 1, Math.max(0, frame + i - reach))][axis], 0) / total;
  const place = (at, size, length) => Math.round(Math.min(size - length, Math.max(0, at * size - length / 2)));
  return Array.from({ length: to - from }, (_, i) => [place(eased(from + i, 0), across, width), place(eased(from + i, 1), down, height), width, height]);
}

export async function render(browser, folder, take, { shot, from = 0, seconds, onFrame }) {
  const { path, worst, checked } = await replay(browser, folder, take, { view: [640, 360, 1] });
  if (checked !== take.marks.length) throw new Error(`The take drifted. The run ended after ${checked} of ${take.marks.length} checkpoints`);
  const first = Math.round(from * FPS), to = Math.min(path.length, seconds ? first + Math.round(seconds * FPS) : Infinity);
  if (!(first >= 0 && first < to)) throw new Error(`This take is ${(path.length / FPS).toFixed(1)} s long`);
  if (!shot) return { frames: path.length, worst };
  const { clean, view, width, height } = SHOTS[shot], [w, h, scale] = view[take.game], size = [w * scale, h * scale];
  const film = await replay(browser, folder, take, { view: view[take.game], clean, onFrame, from: first, to, crops: follow(path, first, to, size, { width, height }) });
  if (film.size.join() !== size.join()) throw new Error(`The game drew ${film.size.join(" by ")}, not ${size.join(" by ")}`);
  return { frames: to - first, worst };
}

function master(file, game, { width, height }) {
  const ffmpeg = spawn("ffmpeg", ["-hide_banner", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgba", "-s", `${width}x${height}`, "-r", `${FPS}`, "-i", "pipe:0",
    ...(game === "nightline-90" ? ["-vf", "vflip"] : []), "-an", "-c:v", "libx264rgb", "-qp", "0", "-preset", "ultrafast", "-g", "30", file], { windowsHide: true, stdio: ["pipe", "inherit", "inherit"] });
  const ended = once(ffmpeg, "exit").then(([code]) => {
    if (code) throw new Error(`FFmpeg stopped with ${code}`);
  });
  ended.catch(() => {});
  return {
    async onFrame(parts) {
      for (const part of parts) if (!ffmpeg.stdin.write(part)) await Promise.race([once(ffmpeg.stdin, "drain"), ended]);
    },
    finish() {
      ffmpeg.stdin.end();
      return ended;
    },
  };
}

if (process.argv[1] === import.meta.filename) {
  const { values, positionals: [file] } = parseArgs({ allowPositionals: true, options: {
    check: { type: "boolean" }, shot: { type: "string", default: "stage" }, from: { type: "string", default: "0" }, seconds: { type: "string" }, out: { type: "string", default: "." }, games: { type: "string" },
  } });
  if (!file || !Object.hasOwn(SHOTS, values.shot)) throw new Error("Usage: node render.mjs <file.take.json> [--check] [--shot stage|wide] [--from 3] [--seconds 8] [--out folder] [--games folder]");
  const take = parseTake(readFileSync(file, "utf8"));
  const folder = gamesFolder(values.games), browser = await launchChrome(GPU);
  try {
    if (values.check) {
      const { frames, worst } = await render(browser, folder, take, {});
      console.log(`The take replays exactly. ${(frames / FPS).toFixed(1)} s, ${take.marks.length} checkpoints, largest difference ${worst}`);
    } else {
      const name = `${basename(file).replace(/\.take\.json$|\.json$/, "")}-${values.shot}.mkv`, out = resolve(values.out), partial = join(out, `partial-${name}`);
      mkdirSync(out, { recursive: true });
      const film = master(partial, take.game, SHOTS[values.shot]);
      const { frames } = await render(browser, folder, take, { shot: values.shot, from: Number(values.from), seconds: Number(values.seconds ?? 0), onFrame: film.onFrame });
      await film.finish();
      renameSync(partial, join(out, name));
      console.log(`${frames} frames in ${join(out, name)}`);
    }
  } finally {
    await browser.close();
  }
}
