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
export type Limb = "below" | "above";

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

type Keyframe = HorizonPose & { p: number };

// Measured: ref_01 at p=0, ref_02 near 0.28, ref_04 near 0.72, ref_05 at 1.
// Between the last "below" and first "above" frame the screen is all body.
const KEYFRAMES: readonly Keyframe[] = [
  { p: 0.0, limb: "below", rimY: 0.761, curvature: 0.678, plumeCenter: 0.338, plumeEdge: 0.19, coreLoss: 0.21, palette: 0 },
  { p: 0.04, limb: "below", rimY: 0.761, curvature: 0.678, plumeCenter: 0.338, plumeEdge: 0.19, coreLoss: 0.21, palette: 0 },
  { p: 0.28, limb: "below", rimY: 0.373, curvature: 0.498, plumeCenter: 0.43, plumeEdge: 0.25, coreLoss: 0.2, palette: 0.5 },
  { p: 0.44, limb: "below", rimY: -0.55, curvature: 0.4, plumeCenter: 0.45, plumeEdge: 0.26, coreLoss: 0.2, palette: 0.6 },
  { p: 0.56, limb: "above", rimY: 1.62, curvature: 0.42, plumeCenter: 0.26, plumeEdge: 0.15, coreLoss: 0.1, palette: 0.7 },
  { p: 0.72, limb: "above", rimY: 0.6, curvature: 0.394, plumeCenter: 0.26, plumeEdge: 0.15, coreLoss: 0.12, palette: 0.8 },
  { p: 0.95, limb: "above", rimY: 0.063, curvature: 0.04, plumeCenter: 0.343, plumeEdge: 0.194, coreLoss: 0.16, palette: 1 },
  { p: 1.0, limb: "above", rimY: 0.063, curvature: 0.04, plumeCenter: 0.343, plumeEdge: 0.194, coreLoss: 0.16, palette: 1 },
];

const smooth = (f: number) => f * f * (3 - 2 * f);
const mix = (a: number, b: number, f: number) => a + (b - a) * f;

export function poseAt(p: number): HorizonPose {
  const clamped = Math.min(1, Math.max(0, p));
  const hi = KEYFRAMES.findIndex((k) => k.p >= clamped);
  if (hi <= 0) return KEYFRAMES[0];
  const a = KEYFRAMES[hi - 1];
  const b = KEYFRAMES[hi];
  const f = (clamped - a.p) / (b.p - a.p);
  // Across the flip the screen is all body: hold whichever pose is nearer.
  if (a.limb !== b.limb) return f < 0.5 ? a : b;
  const e = smooth(f);
  return {
    limb: a.limb,
    rimY: mix(a.rimY, b.rimY, e),
    curvature: mix(a.curvature, b.curvature, e),
    plumeCenter: mix(a.plumeCenter, b.plumeCenter, e),
    plumeEdge: mix(a.plumeEdge, b.plumeEdge, e),
    coreLoss: mix(a.coreLoss, b.coreLoss, e),
    palette: mix(a.palette, b.palette, e),
  };
}

/**
 * How wide the scene is, in screen heights. Landscape screens see the whole
 * measured 16:10 composition at true scale; narrow screens see it squeezed
 * horizontally rather than cropped to a nearly flat sliver of rim.
 */
export function frameWidth(aspect: number): number {
  return Math.max(aspect, 0.95);
}

/** The plume's bell (Gaussian across x), fitted to both measured frames. */
export const BELL_SIGMA = 0.353;

export const limbSign = (limb: Limb) => (limb === "below" ? 1 : -1);

/** Signed distance from the rim at (x, y): positive on the lit side, negative inside the body. */
export function litDistance(pose: HorizonPose, x: number, y: number): number {
  const kx = pose.curvature * x;
  const sag = (pose.curvature * x * x) / (1 + Math.sqrt(Math.max(0, 1 - kx * kx)));
  const sign = limbSign(pose.limb);
  return sign * (pose.rimY + sign * sag - y);
}
