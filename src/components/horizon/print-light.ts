import { HANGING_PLUME, type Stop } from "./horizon-optics";

/** The covers on the horizon's dark side, each with its stretch of `HANGING_BODY`. Their light is part of the print. Every other cover takes its light from where it stands in the row. */
export const NIGHT_PRINTS: Record<string, readonly [from: number, to: number]> = {
  cyberworlds: [0.62, 0.02],
  "nightline-90": [0.26, 0.02],
  "wirt-dash": [0.02, 0.62],
  kslop: [0.62, 0.26],
  fuhdev: [0.26, 0.02],
};

/** Every third stop: the finer ones show as faint bands at this size. */
const RAMP = HANGING_PLUME.filter((_, i) => i % 3 === 2);
/** The part of it the row covers. Past this it fades to the page's own bone. */
const PLUME = [0.075, 0.77];

/** The stretch of a ramp from one point to another, left to right across the cover. */
export function across(ramp: readonly Stop[], from: number, to: number) {
  const stops = ramp.map(([t, hex]) => [(100 * (t - from)) / (to - from), hex] as const).sort(([a], [b]) => a - b);
  return `linear-gradient(97deg, ${stops.map(([at, hex]) => `${hex} ${at.toFixed(1)}%`).join(",")})`;
}

/** The light on one of `count` daylight covers. Each picks up where the one before left off, from the white heat at the limb out to rose. */
export function daylightGradient(index: number, count: number) {
  const step = (PLUME[1] - PLUME[0]) / Math.max(count, 1);
  return across(RAMP, PLUME[0] + index * step, PLUME[0] + (index + 1) * step);
}
