import { Color, Matrix3 } from "three";
import { MOODS, type Mood } from "./mood";

/** The six baked sources, in the order the files store them: two sets of three channels. */
export const SOURCES = ["underglow", "lamp", "games", "magenta", "cyan", "sky"] as const;
/** What the window looks out on. */
const VIEW = ["skyTop", "skyLow", "far", "near", "windows"] as const;
/** Things that are seen to shine: the strip under the desk, the lamps and the light in the games wall. */
const SEEN = ["tape", "bulb", "lightbox", "keyglow"] as const;
const NAMES = [...SOURCES, ...VIEW, ...SEEN] as const;

export type Light = Record<(typeof NAMES)[number], Color>;

const mix = (color: string, power: number) => new Color(color).multiplyScalar(power);

export const lights: Record<Mood, Light> = {
  // The desk's own colours do the work. Magenta behind it, cyan from the case.
  afterHours: {
    underglow: mix("#e8249f", 4.6),
    lamp: mix("#ffa566", 3.4),
    games: mix("#c9b6ff", 3.0),
    magenta: mix("#ff3fb8", 3.2),
    cyan: mix("#5cb0ff", 3.0),
    sky: mix("#7f88d8", 5.4),
    skyTop: mix("#0a0c26", 1),
    skyLow: mix("#34205c", 1),
    far: mix("#141533", 1),
    near: mix("#07070f", 1),
    windows: mix("#ffb066", 1.6),
    tape: mix("#ff35b8", 5),
    bulb: mix("#ffb066", 2.6),
    lightbox: mix("#d3c6ff", 3),
    keyglow: mix("#4a5cff", 2.2),
  },
  // The last light over the city. The room is cooler and flatter, and the neon steps back.
  twilight: {
    underglow: mix("#8a4cff", 1.8),
    lamp: mix("#ffab6b", 2.4),
    games: mix("#b4c8ff", 2.6),
    magenta: mix("#ff66c4", 2.4),
    cyan: mix("#74c0ff", 2.4),
    sky: mix("#8f9ce8", 15),
    skyTop: mix("#1c2766", 0.9),
    skyLow: mix("#f07f66", 0.8),
    far: mix("#4a3b72", 1),
    near: mix("#15132a", 1),
    windows: mix("#ffc27a", 1.2),
    tape: mix("#9a62ff", 4),
    bulb: mix("#ffb878", 2.8),
    lightbox: mix("#bccfff", 2.6),
    keyglow: mix("#6d7cff", 1.8),
  },
  // Warm lamps for a long evening, with the neon at a low burn.
  studioLamp: {
    underglow: mix("#e0622c", 1.0),
    lamp: mix("#ffa863", 6.0),
    games: mix("#ffd0a0", 3.0),
    magenta: mix("#ff6a98", 2.0),
    cyan: mix("#8cc4ff", 2.0),
    sky: mix("#6f7cc0", 5),
    skyTop: mix("#090c1e", 1),
    skyLow: mix("#1f2342", 1),
    far: mix("#12142a", 1),
    near: mix("#06070d", 1),
    windows: mix("#ffae62", 1.5),
    tape: mix("#ff7a3a", 3),
    bulb: mix("#ffc084", 5),
    lightbox: mix("#ffd9ae", 3),
    keyglow: mix("#7a86ff", 1.4),
  },
};

/** How much of each mood is in the room. The shares add up to one. */
export type Shares = Record<Mood, number>;

/** The light at one moment, written into `out`. */
export function blend(shares: Shares, out: Light) {
  for (const name of NAMES) {
    out[name].setRGB(0, 0, 0);
    for (const mood of MOODS) {
      const { r, g, b } = lights[mood][name];
      out[name].r += r * shares[mood];
      out[name].g += g * shares[mood];
      out[name].b += b * shares[mood];
    }
  }
  return out;
}

export const darkness = () => Object.fromEntries(NAMES.map((name) => [name, new Color(0, 0, 0)])) as Light;

/** Three source colours as the columns of a matrix, so that `matrix * baked` is the light. */
export function columns(matrix: Matrix3, a: Color, b: Color, c: Color) {
  return matrix.set(a.r, b.r, c.r, a.g, b.g, c.g, a.b, b.b, c.b);
}

/**
 * Critically damped, so a goal picked mid-move bends the path instead of restarting it.
 * At dt = Infinity it lands on the goal.
 */
export function glide(at: number, speed: number, goal: number, rate: number, dt: number): [at: number, speed: number] {
  if (dt === Infinity) return [goal, 0];
  const decay = Math.exp(-rate * dt);
  const gap = at - goal;
  const lean = speed + rate * gap;
  return [goal + (gap + lean * dt) * decay, (speed - rate * lean * dt) * decay];
}

/** Frame-rate independent approach. At dt = Infinity it lands on the target. */
export const ease = (from: number, to: number, rate: number, dt: number) =>
  from + (to - from) * (1 - Math.exp(-rate * dt));
