import * as THREE from "three";
import type { Entry } from "../catalog";
import type { MusicTrack } from "../music";
import { STOPS, artifacts, stopLabel, type StopId } from "../plaques";
import type { Studio } from "../studio";
import type { Hit, Part } from "./part";
import { clip, cover, loadImage, sheet, wrap, type Pen, type Typefaces } from "./print";

const [WIDTH, HEIGHT] = [1920, 1080];
const [BAR_WIDTH, BAR_HEIGHT] = [1920, 720];
const SIDE = 520;
const ROW = 92;
const INK = "#f2eff7";
const SOFT = "#a7a1b8";
const FAINT = "#ffffff1c";
const ACCENT = "#ff5ac4";

type Area = { x: number; y: number; width: number; height: number; name: string };
const inside = (areas: Area[], x: number, y: number) =>
  areas.find((area) => x >= area.x && x < area.x + area.width && y >= area.y && y < area.y + area.height)?.name ?? null;

type Events = {
  project(index: number): void;
  visit(href: string): void;
  go(stop: StopId): void;
  refresh(): void;
};

/** The project browser on the main monitor, and the slim status display below it. */
export function projects({ face }: Studio, entries: Entry[], type: Typefaces, events: Events): Part & {
  show(index: number): void;
  playing(track: MusicTrack): void;
} {
  const main = sheet(WIDTH, HEIGHT);
  const bar = sheet(BAR_WIDTH, BAR_HEIGHT);
  const screens = [face("screen"), face("strip-screen")];
  const surfaces = [main, bar].map(({ texture }) => new THREE.MeshBasicMaterial({ map: texture }));
  screens.forEach((screen, i) => (screen.material = surfaces[i]));

  const heroes = new Map<string, HTMLImageElement | null>();
  let index = 0;
  let hovered: string | null = null;
  /** How far the picture has come in after a change, 0 to 1. */
  let arrival = 1;
  let areas: Area[] = [];
  let pills: Area[] = [];
  let pointed: string | null = null;
  let track: MusicTrack | null = null;
  let stop: StopId = "overview";
  let minute = -1;
  let [mainStale, barStale] = [true, true];

  /** Pictures load when their project is opened, so the first visit carries one. */
  function hero({ hero: url }: Entry) {
    if (!url) return null;
    const known = heroes.get(url);
    if (known !== undefined) return known;
    heroes.set(url, null);
    loadImage(url).then((image) => {
      heroes.set(url, image);
      arrival = 0;
      mainStale = true;
      events.refresh();
    }, () => {});
    return null;
  }

  function button(pen: Pen, x: number, y: number, words: string, name: string, solid: boolean) {
    pen.font = `500 27px ${type.sans}`;
    const width = pen.measureText(words).width + 56;
    const on = hovered === name;
    pen.fillStyle = solid ? (on ? "#ffffff" : INK) : on ? "#ffffff22" : "#ffffff10";
    pen.fillRect(x, y, width, 68);
    pen.fillStyle = solid ? "#0b0a12" : INK;
    pen.textBaseline = "middle";
    pen.fillText(words, x + 28, y + 35);
    pen.textBaseline = "alphabetic";
    areas.push({ x, y, width, height: 68, name });
    return x + width + 16;
  }

  function drawMain() {
    const { pen, texture } = main;
    const entry = entries[index];
    areas = [];
    pen.globalAlpha = 1;
    pen.fillStyle = "#0a0912";
    pen.fillRect(0, 0, WIDTH, HEIGHT);

    // The picture fills the right, and fades into the text below it.
    const [x, wide, tall] = [SIDE, WIDTH - SIDE, 772];
    const image = hero(entry);
    if (image) {
      pen.globalAlpha = arrival;
      cover(pen, image, x, 0, wide, tall, 0);
      pen.globalAlpha = 1;
    } else if (!entry.hero) {
      const wash = pen.createLinearGradient(x, 0, WIDTH, tall);
      wash.addColorStop(0, "#3a1244");
      wash.addColorStop(1, "#0e1c4a");
      pen.fillStyle = wash;
      pen.fillRect(x, 0, wide, tall);
      pen.fillStyle = "#ffffffe6";
      pen.font = `400 300px ${type.serif}`;
      pen.textAlign = "center";
      pen.fillText("KR", x + wide / 2, tall / 2 + 92);
      pen.textAlign = "left";
    }
    const fade = pen.createLinearGradient(0, tall - 150, 0, tall);
    fade.addColorStop(0, "#0a091200");
    fade.addColorStop(1, "#0a0912");
    pen.fillStyle = fade;
    pen.fillRect(x, tall - 150, wide, 151);

    // Tabs
    pen.fillStyle = "#110f1c";
    pen.fillRect(0, 0, SIDE, HEIGHT);
    pen.fillStyle = SOFT;
    pen.font = `400 24px ${type.mono}`;
    pen.fillText(artifacts.projects.screenTitle, 48, 84);
    pen.textAlign = "right";
    pen.fillText(String(entries.length).padStart(2, "0"), SIDE - 48, 84);
    pen.textAlign = "left";
    const first = 140;
    entries.forEach(({ title, kind }, i) => {
      const y = first + i * ROW;
      const name = `tab:${i}`;
      if (i === index) {
        pen.fillStyle = "#ffffff14";
        pen.fillRect(0, y, SIDE, ROW);
        pen.fillStyle = ACCENT;
        pen.fillRect(0, y, 6, ROW);
      } else if (hovered === name) {
        pen.fillStyle = "#ffffff0a";
        pen.fillRect(0, y, SIDE, ROW);
      }
      pen.fillStyle = i === index || hovered === name ? INK : "#cbc6d8";
      pen.font = `500 30px ${type.sans}`;
      pen.fillText(clip(pen, title, SIDE - 96), 48, y + 42);
      pen.fillStyle = SOFT;
      pen.font = `400 20px ${type.mono}`;
      pen.fillText(kind, 48, y + 71);
      areas.push({ x: 0, y, width: SIDE, height: ROW, name });
    });
    pen.fillStyle = SOFT;
    pen.font = `400 20px ${type.mono}`;
    pen.fillText(artifacts.projects.screenHint, 48, HEIGHT - 44);

    // Words
    const left = x + 64;
    pen.fillStyle = INK;
    pen.font = `400 92px ${type.serif}`;
    pen.fillText(clip(pen, entry.title, 800), left, 844);
    pen.fillStyle = "#d5d0e2";
    pen.font = `400 30px ${type.sans}`;
    wrap(pen, entry.summary, 1240, 2).forEach((line, i) => pen.fillText(line, left, 902 + i * 40));
    pen.fillStyle = SOFT;
    pen.font = `400 22px ${type.mono}`;
    pen.textAlign = "right";
    pen.fillText(entry.meta, WIDTH - 64, 836);
    pen.textAlign = "left";
    const next = button(pen, left, 972, `${entry.cta}  →`, `go:${entry.href}`, true);
    if (entry.link) button(pen, next, 972, `${entry.link.label}  ↗`, `go:${entry.link.href}`, false);
    texture.needsUpdate = true;
  }

  function drawBar() {
    const { pen, texture } = bar;
    const words = artifacts.projects.strip;
    pen.fillStyle = "#07060d";
    pen.fillRect(0, 0, BAR_WIDTH, BAR_HEIGHT);
    pen.fillStyle = SOFT;
    pen.font = `400 40px ${type.mono}`;
    const live = track?.state === "playing";
    pen.fillText(track ? artifacts.music.states[track.state] : "", 72, 108);
    const now = new Date();
    pen.fillStyle = INK;
    pen.font = `400 150px ${type.serif}`;
    pen.textAlign = "right";
    pen.fillText(now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }), BAR_WIDTH - 72, 190);
    pen.textAlign = "left";
    // A long title gets smaller before it gets cut.
    const title = track?.title ?? "";
    pen.font = `400 128px ${type.serif}`;
    pen.font = `400 ${Math.max(76, Math.min(128, (128 * 1100) / pen.measureText(title).width))}px ${type.serif}`;
    pen.fillText(clip(pen, title, 1100), 72, 236);
    pen.fillStyle = SOFT;
    pen.font = `400 50px ${type.sans}`;
    pen.fillText(clip(pen, track?.artist ?? "", 1180), 72, 320);
    if (live) {
      pen.fillStyle = ACCENT;
      pen.beginPath();
      pen.arc(48, 94, 12, 0, Math.PI * 2);
      pen.fill();
    }

    // One pill per station
    const gap = 20;
    const width = (BAR_WIDTH - 144 - gap * (STOPS.length - 1)) / STOPS.length;
    pills = STOPS.map((id, i) => ({ x: 72 + i * (width + gap), y: 404, width, height: 132, name: id }));
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    pen.font = `500 40px ${type.sans}`;
    for (const { x, y, width: wide, height, name } of pills) {
      const here = name === stop;
      pen.fillStyle = here ? INK : pointed === name ? "#ffffff2c" : "#ffffff12";
      pen.fillRect(x, y, wide, height);
      pen.fillStyle = here ? "#0b0a12" : INK;
      pen.fillText(clip(pen, stopLabel(name as StopId), wide - 24), x + wide / 2, y + height / 2 + 2);
    }
    pen.textAlign = "left";
    pen.textBaseline = "alphabetic";
    pen.fillStyle = FAINT;
    pen.fillRect(72, 590, BAR_WIDTH - 144, 2);
    pen.fillStyle = SOFT;
    pen.font = `400 40px ${type.mono}`;
    words.hardware.forEach((part, i) => {
      pen.textAlign = (["left", "center", "right"] as const)[i];
      pen.fillText(part, [72, BAR_WIDTH / 2, BAR_WIDTH - 72][i], 660);
    });
    pen.textAlign = "left";
    texture.needsUpdate = true;
  }

  function find({ item, uv }: Hit) {
    if (!uv) return null;
    if (item === "main") return inside(areas, uv.x * WIDTH, uv.y * HEIGHT);
    return item === "bar" ? inside(pills, uv.x * BAR_WIDTH, uv.y * BAR_HEIGHT) : null;
  }

  return {
    targets: [
      { object: screens[0], stop: "projects", item: "main" },
      { object: screens[1], stop: "projects", item: "bar" },
    ],
    tick({ dt, stop: at }) {
      if (at !== stop) [stop, barStale] = [at, true];
      const now = Math.floor(Date.now() / 60_000);
      if (now !== minute) [minute, barStale] = [now, true];
      if (arrival < 1) {
        arrival = Math.min(1, arrival + dt * 3.5);
        mainStale = true;
      }
      if (mainStale) drawMain();
      if (barStale) drawBar();
      mainStale = barStale = false;
    },
    hover(hit) {
      const found = hit && find(hit);
      const [onMain, onBar] = [hit?.item === "main" ? found : null, hit?.item === "bar" ? found : null];
      if (onMain !== hovered) [hovered, mainStale] = [onMain, true];
      if (onBar !== pointed) [pointed, barStale] = [onBar, true];
      return Boolean(found);
    },
    press(hit) {
      const found = find(hit);
      if (!found) return;
      if (hit.item === "bar") events.go(found as StopId);
      else if (found.startsWith("tab:")) events.project(Number(found.slice(4)));
      else events.visit(found.slice(3));
    },
    key(code, down) {
      const by = code === "ArrowDown" ? 1 : code === "ArrowUp" ? -1 : 0;
      if (by && down) events.project((index + by + entries.length) % entries.length);
      return by !== 0;
    },
    show(next) {
      if (next === index) return;
      index = next;
      arrival = 0;
      mainStale = true;
    },
    playing(next) {
      track = next;
      barStale = true;
    },
    dispose() {
      surfaces.forEach((surface) => surface.dispose());
      [main, bar].forEach(({ texture }) => texture.dispose());
    },
  };
}
