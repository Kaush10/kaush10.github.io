import * as THREE from "three";
import { ARROW } from "@/components/Arrow";
import type { Entry } from "../catalog";
import type { MusicTrack } from "../music";
import { STOPS, artifacts, stopLabel, type StopId } from "../plaques";
import type { Studio } from "../studio";
import type { Hit, Part } from "./part";
import { clip, cover, loadImage, sheet, wrap, type Pen, type Typefaces } from "./print";

const [WIDTH, HEIGHT] = [1920, 1080];
const [BAR_WIDTH, BAR_HEIGHT] = [1920, 720];
const SIDE = 520;
const FIRST = 140;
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
  const pictures = new AbortController();
  let failed: string | undefined;
  /** Every project fits above the hint, however many there are. */
  const row = Math.min(92, (HEIGHT - 84 - FIRST) / entries.length);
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
    if (!url || url === failed) return null;
    const known = heroes.get(url);
    if (known !== undefined) return known;
    heroes.set(url, null);
    loadImage(url, pictures.signal).then((image) => {
      if (pictures.signal.aborted) return;
      heroes.set(url, image);
      if (entries[index].hero !== url) return;
      arrival = 0;
      mainStale = true;
      events.refresh();
    }, () => {
      heroes.delete(url);
      if (entries[index].hero === url) failed = url;
    });
    return null;
  }

  function button(pen: Pen, x: number, y: number, words: string, arrow: "right" | "out", name: string, solid: boolean) {
    pen.font = `500 27px ${type.sans}`;
    const end = x + 28 + pen.measureText(words).width;
    const width = end - x + 70;
    const on = hovered === name;
    pen.fillStyle = solid ? (on ? "#ffffff" : INK) : on ? "#ffffff22" : "#ffffff10";
    pen.fillRect(x, y, width, 68);
    pen.fillStyle = solid ? "#0b0a12" : INK;
    pen.textBaseline = "middle";
    pen.fillText(words, x + 28, y + 35);
    pen.textBaseline = "alphabetic";
    pen.save();
    pen.translate(end + 14, y + 20);
    pen.scale(28 / ARROW.size, 28 / ARROW.size);
    pen.strokeStyle = pen.fillStyle;
    pen.lineWidth = ARROW.stroke;
    pen.stroke(new Path2D(ARROW[arrow]));
    pen.restore();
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
    entries.forEach(({ title, kind }, i) => {
      const y = FIRST + i * row;
      const name = `tab:${i}`;
      if (i === index) {
        pen.fillStyle = "#ffffff14";
        pen.fillRect(0, y, SIDE, row);
        pen.fillStyle = ACCENT;
        pen.fillRect(0, y, 6, row);
      } else if (hovered === name) {
        pen.fillStyle = "#ffffff0a";
        pen.fillRect(0, y, SIDE, row);
      }
      pen.fillStyle = i === index || hovered === name ? INK : "#cbc6d8";
      pen.font = `500 30px ${type.sans}`;
      pen.fillText(clip(pen, title, SIDE - 96), 48, y + row / 2 - 4);
      pen.fillStyle = SOFT;
      pen.font = `400 20px ${type.mono}`;
      pen.fillText(kind, 48, y + row / 2 + 25);
      areas.push({ x: 0, y, width: SIDE, height: row, name });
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
    const next = button(pen, left, 972, entry.cta, "right", `go:${entry.href}`, true);
    if (entry.link) button(pen, next, 972, entry.link.label, entry.link.href.startsWith("/") ? "right" : "out", `go:${entry.link.href}`, false);
    texture.needsUpdate = true;
  }

  /** One wide line of status over one row of stations, large enough to read from the chair. */
  function drawBar() {
    const { pen, texture } = bar;
    const [left, right, line] = [64, BAR_WIDTH - 64, 452];
    pen.fillStyle = "#06060a";
    pen.fillRect(0, 0, BAR_WIDTH, BAR_HEIGHT);

    // The time, as large as the panel allows
    const now = new Date();
    pen.fillStyle = INK;
    pen.font = `400 248px ${type.serif}`;
    const clock = now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }).replace(/\s?[AP]M$/i, "");
    pen.fillText(clock, left - 8, 288);
    const hours = pen.measureText(clock).width;
    pen.fillStyle = SOFT;
    pen.font = `400 46px ${type.sans}`;
    const date = now.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" });
    pen.fillText(date, left, 384);
    const wide = Math.max(430, hours, pen.measureText(date).width);

    // What is playing
    const x = left + wide + 96;
    pen.fillStyle = FAINT;
    pen.fillRect(x - 52, 96, 3, 288);
    if (track) {
      const live = track.state === "playing";
      pen.fillStyle = live ? ACCENT : SOFT;
      pen.font = `500 46px ${type.sans}`;
      pen.fillText(artifacts.music.states[track.state], x, 130);
      // A long title gets smaller before it gets cut.
      pen.fillStyle = INK;
      pen.font = `400 148px ${type.serif}`;
      pen.font = `400 ${Math.max(84, Math.min(148, (148 * (right - x)) / pen.measureText(track.title).width))}px ${type.serif}`;
      pen.fillText(clip(pen, track.title, right - x), x - 4, 280);
      pen.fillStyle = SOFT;
      pen.font = `400 56px ${type.sans}`;
      pen.fillText(clip(pen, track.artist, right - x), x, 380);
    }

    // The stations
    const width = BAR_WIDTH / STOPS.length;
    pills = STOPS.map((id, i) => ({ x: i * width, y: line, width, height: BAR_HEIGHT - line, name: id }));
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    pen.font = `500 50px ${type.sans}`;
    for (const { x: from, y, height, name } of pills) {
      const here = name === stop;
      pen.fillStyle = here ? INK : pointed === name ? "#ffffff30" : "#ffffff12";
      pen.fillRect(from + (from ? 3 : 0), y, width - 3, height);
      pen.fillStyle = here ? "#0b0a12" : INK;
      pen.fillText(clip(pen, stopLabel(name as StopId), width - 28), from + width / 2, y + height / 2);
    }
    pen.textAlign = "left";
    pen.textBaseline = "alphabetic";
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
      failed = undefined;
      arrival = 0;
      mainStale = true;
    },
    playing(next) {
      track = next;
      barStale = true;
    },
    dispose() {
      pictures.abort();
      heroes.clear();
      surfaces.forEach((surface) => surface.dispose());
      [main, bar].forEach(({ texture }) => texture.dispose());
    },
  };
}
