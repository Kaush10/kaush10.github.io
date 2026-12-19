import { INSIDE_DEPTH, LUT_ROWS, LUT_WIDTH } from "./horizon-optics";
import { DEFAULT_CROWN } from "./horizon-pose";

/** Live adjustments on top of the measured optics. 1 (or 0 for offsets) is the reference. */
export interface ShaderTuning {
  /** Scales the plume's depth. */
  plume: number;
  /** Scales how much the plume pinches from centre to edge. */
  pinch: number;
  /** Bell exponent: 2 is a Gaussian (pointed crown), higher is a fuller, flatter dome. */
  crown: number;
  /** Strength of the cyan rim glint and steel band. */
  rim: number;
  /** Shifts the palette toward act 3's saturated ramp (+) or act 1's (−). */
  warmth: number;
  /** Strength of the dusty-rose outer haze. */
  rose: number;
  /** Amplitude of the slow atmospheric breathing. */
  breath: number;
  /** Film grain amount, on top of the always-on dither. */
  grain: number;
}

export const DEFAULT_TUNING: ShaderTuning = {
  plume: 1,
  pinch: 1,
  crown: DEFAULT_CROWN,
  rim: 1,
  warmth: 0,
  rose: 1,
  breath: 1,
  grain: 0.2,
};

export const VERTEX_SHADER = /* glsl */ `
attribute vec2 position;
void main() {
  gl_Position = vec4(position, 0.0, 1.0);
}
`;

export const FRAGMENT_SHADER = /* glsl */ `
precision highp float;

uniform vec2 uResolution;   // device px
uniform float uTime;        // seconds
uniform vec2 uPointer;      // -1..1, eased

uniform float uLimb;        // +1: body below its rim. -1: body above it.
uniform float uRimY;        // rim height at centre (H, down from top)
uniform float uCurvature;   // 1 / radius (1/H)
uniform float uPlumeCenter; // H
uniform float uPlumeEdge;   // H
uniform float uCoreLoss;
uniform float uPalette;
uniform float uFrameWidth;  // scene width in H
uniform float uBellScale;   // bell width in H
uniform float uCrown;       // bell exponent

uniform float uPlume;
uniform float uPinch;
uniform float uRim;
uniform float uWarmth;
uniform float uRose;
uniform float uBreath;
uniform float uGrain;

uniform sampler2D uLut;

const float LUT_W = ${LUT_WIDTH.toFixed(1)};
const float LUT_ROWS = ${LUT_ROWS.toFixed(1)};
const float INSIDE_DEPTH = ${INSIDE_DEPTH.toFixed(3)};

const vec3 BONE = vec3(0.9333, 0.9333, 0.9176);       // #eeeeea
const vec3 ROSE = vec3(0.8235, 0.5176, 0.5020);       // #d28480
const vec3 RIM_GLINT = vec3(0.8510, 0.9765, 1.0);     // #d9f9ff
const vec3 RIM_STEEL = vec3(0.3686, 0.6431, 0.8314);  // #5ea4d4

vec3 ramp(float row, float t) {
  float u = (clamp(t, 0.0, 1.0) * (LUT_W - 1.0) + 0.5) / LUT_W;
  return texture2D(uLut, vec2(u, (row + 0.5) / LUT_ROWS)).rgb;
}

// Interleaved gradient noise: cheap, evenly spread, reads as blue noise.
float ign(vec2 p) {
  return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
}

void main() {
  float H = uResolution.y;
  vec2 frag = gl_FragCoord.xy;
  float y = 1.0 - frag.y / H;
  float x = (frag.x / uResolution.x - 0.5) * uFrameWidth;
  float px = 1.0 / H;

  // Slow breathing: the plume swells and its bell wanders a little.
  float t = uTime;
  float drift = uBreath * (0.018 * sin(t * 0.17) + 0.008 * sin(t * 0.41 + 1.3)) + uPointer.x * 0.02;
  float swell = 1.0 + uBreath * (0.035 * sin(t * 0.23 + 0.7) + 0.015 * sin(t * 0.53));
  float lift = uBreath * 0.004 * sin(t * 0.19 + 2.1) + uPointer.y * 0.005;

  // The rim: a circle of radius 1/k, written so k -> 0 stays exact.
  float k = uCurvature;
  float kx = k * x;
  float root = sqrt(max(1.0 - kx * kx, 1e-4));
  float sag = k * x * x / (1.0 + root);
  float rimY = uRimY + lift + uLimb * sag;
  float u = uLimb * (rimY - y);              // vertical, + on the lit side
  float slope = kx / root;
  float un = u / sqrt(1.0 + slope * slope);  // along the normal

  // The plume: thick under the bell's centre, pinched at the edges, and at
  // the edges its hottest core is missing.
  float bx = x - drift;
  float bell = exp(-pow(abs(bx) / uBellScale, uCrown));
  float edge = uPlumeCenter - (uPlumeCenter - uPlumeEdge) * uPinch;
  float depth = mix(edge, uPlumeCenter, bell) * swell * uPlume;
  float core = uCoreLoss * (1.0 - bell);
  float tp = core + (1.0 - core) * max(u, 0.0) / depth;

  float palette = clamp(uPalette + uWarmth, 0.0, 1.0);
  vec3 lit = mix(ramp(0.0, tp), ramp(1.0, tp), palette);
  float haze = smoothstep(0.55, 0.78, tp) * (1.0 - smoothstep(0.88, 1.0, tp));
  lit = uRose >= 1.0
    ? mix(lit, ROSE, (uRose - 1.0) * haze * 0.6)
    : mix(lit, BONE, (1.0 - uRose) * haze);
  lit += (1.0 - smoothstep(0.0, 0.1, tp)) * bell * 0.015;

  // Living light: a slow, broad ~1.5% swell of brightness drifting through
  // the plume body (never the bone or the limb), like air moving in it.
  float shimmer = 0.6 * sin(x * 3.1 + t * 0.13 + sin(y * 2.3 - t * 0.07))
                + 0.4 * sin(x * 1.7 - t * 0.09 + y * 4.0 + 1.7);
  float inPlume = smoothstep(0.04, 0.2, tp) * (1.0 - smoothstep(0.8, 1.0, tp));
  lit *= 1.0 + 0.015 * min(uBreath, 1.5) * shimmer * inPlume;

  vec3 body = mix(ramp(2.0, -un / INSIDE_DEPTH), ramp(3.0, -un / INSIDE_DEPTH), palette);
  // Steel band just inside the limb, widening where the limb is steep.
  float steel = exp(-pow(max(-un, 0.0) / (0.006 + 2.0 * px), 1.5));
  body = mix(body, RIM_STEEL, steel * 0.28 * uRim);

  vec3 col = mix(body, lit, smoothstep(-0.75 * px, 0.75 * px, un));

  // Razor glint sitting on the limb.
  float w = max(0.0018, 1.4 * px);
  float glint = exp(-pow((un - 0.6 * w) / w, 2.0));
  col = mix(col, RIM_GLINT, glint * 0.75 * uRim);

  // Dither (triangular, about one 8-bit step) plus optional moving grain.
  float n0 = ign(frag);
  float n1 = ign(frag + vec2(17.0, 59.0) + floor(t * 24.0) * 7.0);
  col += (n0 + n1 - 1.0) * (1.5 / 255.0);
  col += (n1 - 0.5) * uGrain * 0.03;

  gl_FragColor = vec4(col, 1.0);
}
`;
