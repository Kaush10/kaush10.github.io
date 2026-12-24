import { Color, Matrix3 } from "three";
import { MOODS, type Mood } from "./mood";

/** The six baked sources, in the order the files store them: two sets of three channels. */
export const SOURCES = ["underglow", "lamp", "games", "magenta", "cyan", "sky"] as const;
/** What the window looks out on. */
const VIEW = ["skyTop", "skyLow", "far", "near", "windows"] as const;
/** Things that are seen to shine: the strip under the desk, the lamps and the light over the games. */
const SEEN = ["tape", "bulb", "lightbox", "keyglow"] as const;
const NAMES = [...SOURCES, ...VIEW, ...SEEN] as const;

export type Light = Record<(typeof NAMES)[number], Color>;

const mix = (color: string, power: number) => new Color(color).multiplyScalar(power);

export const lights: Record<Mood, Light> = {
  // Warm lamps on the walls, a cool city behind the glass and a violet line under the desk.
  afterHours: {
    underglow: mix("#a02cff", 5),
    lamp: mix("#ffa45c", 2.6),
    games: mix("#ffbf80", 2.6),
    magenta: mix("#ff4fbe", 1.0),
    cyan: mix("#5cb0ff", 1.1),
    sky: mix("#7c92e0", 1.0),
    skyTop: mix("#080b1e", 1),
    skyLow: mix("#3d2c58", 1),
    far: mix("#1b1d40", 1),
    near: mix("#0e1024", 1),
    windows: mix("#ffb066", 1.5),
    tape: mix("#b04cff", 4),
    bulb: mix("#ffb066", 2.4),
    lightbox: mix("#ffd2a0", 2.4),
    keyglow: mix("#5a50ff", 2.0),
  },
  // The last light over the city. The room is cooler, the lamps have just come on, and the neon steps back.
  twilight: {
    underglow: mix("#7a4cff", 2.2),
    lamp: mix("#ffab6b", 1.7),
    games: mix("#ffca98", 2.0),
    magenta: mix("#ff66c4", 0.8),
    cyan: mix("#74c0ff", 0.9),
    sky: mix("#93a0ea", 2.6),
    skyTop: mix("#1c2766", 0.9),
    skyLow: mix("#f07f66", 0.8),
    far: mix("#4a3b72", 1),
    near: mix("#15132a", 1),
    windows: mix("#ffc27a", 1.2),
    tape: mix("#8a62ff", 3),
    bulb: mix("#ffb878", 2.2),
    lightbox: mix("#ffdcb4", 2.2),
    keyglow: mix("#6d7cff", 1.8),
  },
  // Every lamp up for a long evening, with the neon at a low burn.
  studioLamp: {
    underglow: mix("#d0602c", 1.2),
    lamp: mix("#ffb274", 7.0),
    games: mix("#ffd0a0", 4.2),
    magenta: mix("#ff6a98", 0.6),
    cyan: mix("#8cc4ff", 0.7),
    sky: mix("#7a86c8", 1.1),
    skyTop: mix("#090c1e", 1),
    skyLow: mix("#1f2342", 1),
    far: mix("#12142a", 1),
    near: mix("#0c0e1e", 1),
    windows: mix("#ffae62", 1.5),
    tape: mix("#ff7a3a", 2.4),
    bulb: mix("#ffc084", 3.8),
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
