// Where the horizon sits at each point of the scroll, and the one piece of
// geometry the page needs outside the shader (is a given point inside the dark
// body?). Lengths are in screen heights (H), y measured down from the top,
// x measured from the screen's centre.
//
// The body is a huge dark disc. In act 1 it sits below its rim (a dome rising
// into view); it climbs until it fills the screen; in act 3 we are under it
// and its rim hangs from the top edge. Its curvature and plume were measured
// from the reference frames (horizon-ref/optical-spec.json).

/** Which side of its rim the dark body is on. */
type Limb = "below" | "above";

export interface HorizonPose {
  limb: Limb;
  /** Rim height at the screen's centre. */
  rimY: number;
  /** 1 / radius of the rim's circle. */
  curvature: number;
  /** Plume depth (rim to bone, measured vertically) at the bell's centre. */
  plumeCenter: number;
  /** Plume depth at the screen's edges, where the bell pinches. */
  plumeEdge: number;
  /** How much of the hot core is missing toward the edges (0..1 of the ramp). */
  coreLoss: number;
  /** 0 = act 1's softer palette, 1 = act 3's saturated one. */
  palette: number;
}

type Shape = Omit<HorizonPose, "limb">;
type Anchor = Shape & { p: number };
const FIELDS = ["rimY", "curvature", "plumeCenter", "plumeEdge", "coreLoss", "palette"] as const;

// Two continuous sweeps, each one spline through measured anchors: ref_01 at
// p=0, ref_02 at 0.28, ref_04 at 0.72, ref_05 at 1. Neither end holds, so the
// light answers the first and last pixel of scroll. Between the sweeps the
// screen is all body.
const SWEEPS: readonly { limb: Limb; anchors: readonly Anchor[] }[] = [
  {
    limb: "below",
    anchors: [
      { p: 0.0, rimY: 0.761, curvature: 0.678, plumeCenter: 0.338, plumeEdge: 0.19, coreLoss: 0.21, palette: 0 },
      { p: 0.28, rimY: 0.373, curvature: 0.498, plumeCenter: 0.43, plumeEdge: 0.25, coreLoss: 0.2, palette: 0.5 },
      { p: 0.45, rimY: -0.55, curvature: 0.4, plumeCenter: 0.45, plumeEdge: 0.26, coreLoss: 0.19, palette: 0.6 },
    ],
  },
  {
    limb: "above",
    anchors: [
      { p: 0.55, rimY: 1.62, curvature: 0.42, plumeCenter: 0.24, plumeEdge: 0.14, coreLoss: 0.1, palette: 0.7 },
      { p: 0.72, rimY: 0.6, curvature: 0.394, plumeCenter: 0.26, plumeEdge: 0.15, coreLoss: 0.12, palette: 0.8 },
      { p: 1.0, rimY: 0.063, curvature: 0.04, plumeCenter: 0.343, plumeEdge: 0.194, coreLoss: 0.16, palette: 1 },
    ],
  },
];

/**
 * Monotone cubic Hermite interpolation (Fritsch–Carlson, with Fritsch–Butland
 * harmonic-mean tangents). Velocity is continuous through every anchor, never
 * overshoots between two, and is zero only where the data itself turns or holds.
 */
function monotoneCubic(xs: readonly number[], ys: readonly number[]): (x: number) => number {
  const n = xs.length;
  const h = xs.slice(1).map((x, k) => x - xs[k]);
  const d = h.map((hk, k) => (ys[k + 1] - ys[k]) / hk);
  const m = xs.map((_, k) => {
    if (k === 0) return d[0];
    if (k === n - 1) return d[n - 2];
    const [a, b] = [d[k - 1], d[k]];
    if (a * b <= 0) return 0;
    const [ha, hb] = [h[k - 1], h[k]];
    return (3 * (ha + hb)) / ((2 * hb + ha) / a + (hb + 2 * ha) / b);
  });
  return (x) => {
    const next = xs.findIndex((xk) => xk > x);
    const k = next === -1 ? n - 2 : Math.max(0, next - 1);
    const t = (x - xs[k]) / h[k];
    const t2 = t * t;
    const t3 = t2 * t;
    return (
      (2 * t3 - 3 * t2 + 1) * ys[k] +
      (t3 - 2 * t2 + t) * h[k] * m[k] +
      (-2 * t3 + 3 * t2) * ys[k + 1] +
      (t3 - t2) * h[k] * m[k + 1]
    );
  };
}

const SPLINES = SWEEPS.map(({ limb, anchors }) => {
  const ps = anchors.map((a) => a.p);
  const curves = FIELDS.map((f) => [f, monotoneCubic(ps, anchors.map((a) => a[f]))] as const);
  return { limb, from: ps[0], to: ps[ps.length - 1], curves };
});

export function poseAt(p: number): HorizonPose {
  const clamped = Math.min(1, Math.max(0, p));
  const [first, second] = SPLINES;
  // Across the flip the screen is all body: hold the nearer sweep's end.
  const sweep = clamped <= (first.to + second.from) / 2 ? first : second;
  const at = Math.min(sweep.to, Math.max(sweep.from, clamped));
  const pose = { limb: sweep.limb } as HorizonPose;
  for (const [field, curve] of sweep.curves) pose[field] = curve(at);
  return pose;
}

/** The narrowest scene, in screen heights. */
export const NARROWEST = 0.95;

/**
 * How wide the scene is, in screen heights. Landscape screens see the whole
 * measured 16:10 composition at true scale; narrow screens see it squeezed
 * horizontally rather than cropped to a nearly flat sliver of rim.
 */
export function frameWidth(aspect: number): number {
  return Math.max(aspect, NARROWEST);
}

/**
 * The plume's bell across x: exp(-(|x| / scale)^crown). A crown of 2 is a
 * Gaussian; higher flattens the top into a fuller dome. The scale puts the
 * measured shoulder (bell = 0.397) at x = 0.48H, a fifth of the way in on 16:10.
 */
const CROWN = 2.7;
export const BELL = { crown: CROWN, scale: 0.48 / Math.pow(-Math.log(0.397), 1 / CROWN) };

export const limbSign = (limb: Limb) => (limb === "below" ? 1 : -1);

/** Signed distance from the rim at (x, y): positive on the lit side, negative inside the body. */
export function litDistance(pose: HorizonPose, x: number, y: number): number {
  const kx = pose.curvature * x;
  const sag = (pose.curvature * x * x) / (1 + Math.sqrt(Math.max(0, 1 - kx * kx)));
  const sign = limbSign(pose.limb);
  return sign * (pose.rimY + sign * sag - y);
}

export const INK = "#141413";
export const PAPER_INK = "#f0efe9";

/**
 * How dark the screen is under some points, 0..1. Each point is [x, y] as
 * fractions of the viewport (x from the centre, -0.5..0.5; y from the top).
 */
export function darknessAt(p: number, points: readonly (readonly [number, number])[]): number {
  if (typeof window === "undefined") return 0;
  const pose = poseAt(p);
  const width = frameWidth(window.innerWidth / window.innerHeight);
  const inside = points.map(([x, y]) => Math.min(1, Math.max(0, (0.012 - litDistance(pose, x * width, y)) / 0.024)));
  return inside.reduce((a, b) => a + b, 0) / inside.length;
}

/**
 * The stretch of scroll where the body covers the whole screen, on any screen
 * up to 21:9, with enough margin that not even the steel band at its limb
 * shows. Act 2 lives inside it, so its text never meets the light.
 */
export const ECLIPSE = (() => {
  const halfWidth = frameWidth(21 / 9) / 2;
  const xs = Array.from({ length: 41 }, (_, i) => -halfWidth + (2 * halfWidth * i) / 40);
  const covered = (p: number) => {
    const pose = poseAt(p);
    return xs.every((x) => litDistance(pose, x, 0) < -0.03 && litDistance(pose, x, 1) < -0.03);
  };
  const ps = Array.from({ length: 401 }, (_, i) => 0.3 + i * 0.001);
  const dark = ps.filter(covered);
  return { start: dark[0], end: dark[dark.length - 1] };
})();
