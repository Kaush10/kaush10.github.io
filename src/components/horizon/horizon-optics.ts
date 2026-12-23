// The horizon's colours, measured from the reference frames
// (horizon-ref/optical-spec.json) and baked into a small lookup texture the
// shader samples. Nothing here is a guess at a gradient: each stop is a pixel
// sample, re-expressed against the plume's own coordinate.
//
// Outside the dark body, `t` runs from the rim (0) to where the plume has
// fully feathered into bone (1). Inside, `t` is depth below the rim as a
// fraction of INSIDE_DEPTH.

import type { HorizonPose } from "./horizon-pose";

type Hex = `#${string}`;
export type Stop = readonly [t: number, hex: Hex];

const BONE: Hex = "#eeeeea";
const MIDNIGHT: Hex = "#090810";

/** How far inside the rim (in screen heights) the body's ramp reaches midnight. */
export const INSIDE_DEPTH = 0.15;

// Act 1 (ref_01, top light): centre column, rim y=0.7612, bone at u=0.341H.
const DOME_PLUME: readonly Stop[] = [
  [0.0, "#fbf1e2"],
  [0.069, "#faedda"],
  [0.124, "#f9e4c5"],
  [0.179, "#f5d8a7"],
  [0.233, "#f6cb91"],
  [0.288, "#f5bc80"],
  [0.342, "#f6b06e"],
  [0.397, "#f5a265"],
  [0.452, "#eb935e"],
  [0.507, "#e78959"],
  [0.562, "#e07d5a"],
  [0.616, "#d8725c"],
  [0.671, "#d0746a"],
  [0.725, "#d28480"],
  [0.78, "#d39997"],
  [0.835, "#d8b3b8"],
  [0.89, "#e3cfd0"],
  [0.945, "#ece2e1"],
  [1.0, BONE],
];

// Act 3 (ref_05, bottom light): centre column, rim y=0.063, bone at u=0.343H.
// Hotter and more saturated than act 1: the sun is closer to the limb.
export const HANGING_PLUME: readonly Stop[] = [
  [0.0, "#fdf8ee"],
  [0.031, "#fbf4e4"],
  [0.085, "#fce8c7"],
  [0.139, "#fbdea9"],
  [0.193, "#fccf90"],
  [0.247, "#fdbc78"],
  [0.301, "#fcab5c"],
  [0.355, "#fb9a49"],
  [0.408, "#f48942"],
  [0.462, "#ee7b3c"],
  [0.516, "#e66c35"],
  [0.57, "#dd5a33"],
  [0.624, "#d05339"],
  [0.678, "#c95447"],
  [0.731, "#c46460"],
  [0.785, "#c67e7f"],
  [0.839, "#d09ba2"],
  [0.893, "#dabdc0"],
  [0.947, "#e3dbdb"],
  [1.0, BONE],
];

// Inside the body, by depth / INSIDE_DEPTH. The first stops are the
// cyan-steel Rayleigh band hugging the limb.
const DOME_BODY: readonly Stop[] = [
  [0.0, "#2b5f8c"],
  [0.04, "#1f476e"],
  [0.09, "#1a365e"],
  [0.213, "#0d1a37"],
  [0.34, "#041125"],
  [0.463, "#060c19"],
  [0.587, "#070a12"],
  [0.713, MIDNIGHT],
  [1.0, MIDNIGHT],
];

export const HANGING_BODY: readonly Stop[] = [
  [0.0, "#2f6a98"],
  [0.051, "#1f4f78"],
  [0.173, "#0d284a"],
  [0.297, "#001327"],
  [0.42, "#060c1d"],
  [0.667, "#080a14"],
  [1.0, MIDNIGHT],
];

/** LUT rows, in texture order. The shader indexes them by these positions. */
const ROWS = [DOME_PLUME, HANGING_PLUME, DOME_BODY, HANGING_BODY] as const;

export const LUT_WIDTH = 256;
export const LUT_ROWS = ROWS.length;

function parseHex(hex: Hex): [number, number, number] {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function sample(stops: readonly Stop[], t: number): [number, number, number] {
  const hi = stops.findIndex(([at]) => at >= t);
  if (hi <= 0) return parseHex(stops[hi === 0 ? 0 : stops.length - 1][1]);
  const [t0, h0] = stops[hi - 1];
  const [t1, h1] = stops[hi];
  const f = (t - t0) / (t1 - t0);
  const a = parseHex(h0);
  const b = parseHex(h1);
  return [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * f) as [number, number, number];
}

/** RGBA bytes, LUT_WIDTH × LUT_ROWS, row-major from row 0. */
export function bakeLut(): Uint8Array<ArrayBuffer> {
  const data = new Uint8Array(LUT_WIDTH * LUT_ROWS * 4);
  ROWS.forEach((stops, row) => {
    for (let i = 0; i < LUT_WIDTH; i++) {
      const rgb = sample(stops, i / (LUT_WIDTH - 1));
      const o = (row * LUT_WIDTH + i) * 4;
      data[o] = Math.round(rgb[0]);
      data[o + 1] = Math.round(rgb[1]);
      data[o + 2] = Math.round(rgb[2]);
      data[o + 3] = 255;
    }
  });
  return data;
}

/** The thin line of light sitting on the limb. */
export const GLINT: Hex = "#d9f9ff";

/**
 * The same light as a CSS gradient, without the bell or any motion. Given in
 * viewport units, so the server can render it into the first paint. `across`
 * is how wide one screen height of the scene is drawn.
 */
export function cssHorizon({ limb, rimY, curvature, plumeCenter, plumeEdge }: HorizonPose, across: string): string {
  const [plume, body] = limb === "below" ? [DOME_PLUME, DOME_BODY] : [HANGING_PLUME, HANGING_BODY];
  const radius = 1 / curvature;
  const centre = limb === "below" ? rimY + radius : rimY - radius;
  const depth = (plumeCenter + plumeEdge) / 2;
  const stop = (hex: Hex, outward: number) => `${hex} ${(100 * (1 + outward / radius)).toFixed(3)}%`;
  const stops = [
    ...body.map(([t, hex]) => stop(hex, -t * INSIDE_DEPTH)).reverse(),
    stop(GLINT, 0.001),
    ...plume.slice(1).map(([t, hex]) => stop(hex, t * depth)),
  ];
  const size = `calc(${across} * ${radius.toFixed(4)}) ${(100 * radius).toFixed(3)}lvh`;
  return `radial-gradient(${size} at 50% ${(100 * centre).toFixed(3)}lvh, ${stops.join(", ")})`;
}
