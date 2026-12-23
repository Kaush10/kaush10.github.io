import { INSIDE_DEPTH, LUT_ROWS, LUT_WIDTH } from "./horizon-optics";
import { BELL } from "./horizon-pose";

export const VERTEX_SHADER = /* glsl */ `
attribute vec2 position;
void main() {
  gl_Position = vec4(position, 0.0, 1.0);
}
`;

export const FRAGMENT_SHADER = /* glsl */ `
precision highp float;

uniform vec2 uResolution;   // device px
uniform float uTime;        // seconds the light has been moving
uniform float uAlive;       // 1, or 0 to hold the light still
uniform vec2 uPointer;      // -1..1, eased

uniform float uLimb;        // +1: body below its rim. -1: body above it.
uniform float uRimY;        // rim height at centre (H, down from top)
uniform float uCurvature;   // 1 / radius (1/H)
uniform float uPlumeCenter; // H
uniform float uPlumeEdge;   // H
uniform float uCoreLoss;
uniform float uPalette;
uniform float uFrameWidth;  // scene width in H

uniform sampler2D uLut;

const float LUT_W = ${LUT_WIDTH.toFixed(1)};
const float LUT_ROWS = ${LUT_ROWS.toFixed(1)};
const float INSIDE_DEPTH = ${INSIDE_DEPTH.toFixed(3)};
const float BELL_SCALE = ${BELL.scale.toFixed(6)};
const float BELL_CROWN = ${BELL.crown.toFixed(3)};

// The living light: how fast it moves, how far its outline swells, how far
// heat displaces its colours, and how much its brightness breathes.
const float PACE = 1.35;
const float SWELL = 0.12;
const float HEAT = 0.11;
const float GLOW = 0.05;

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

  // The bell wanders along the limb, and the limb itself lifts a hair.
  float t = uTime * PACE;
  float drift = uAlive * (0.05 * sin(t * 0.27) + 0.025 * sin(t * 0.43 + 1.3)) + uPointer.x * 0.02;
  float lift = uAlive * 0.004 * sin(t * 0.19 + 2.1) + uPointer.y * 0.005;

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
  // the edges its hottest core is missing. Two swells cross along its outline.
  float bx = x - drift;
  float bell = exp(-pow(abs(bx) / BELL_SCALE, BELL_CROWN));
  float bend = 0.6 * sin(x * 1.7 - t * 0.33);
  float swell = 0.6 * sin(x * 3.1 + bend - t * 0.83) + 0.4 * sin(x * 5.3 - bend * 1.6 + t * 0.61 + 1.9);
  float depth = mix(uPlumeEdge, uPlumeCenter, bell) * (1.0 + uAlive * (0.03 * sin(t * 0.52) + SWELL * swell));
  float core = uCoreLoss * (1.0 - bell);
  float tp = core + (1.0 - core) * max(u, 0.0) / depth;

  // Heat rises from the limb through the plume and folds its colours. It
  // fades out at the limb and at the bone, so neither edge ever shimmers.
  float fold = sin(x * 4.3 + 1.3 * sin(u * 5.0 - t * 0.71) + t * 0.29)
             * sin(u * 8.0 - t * 1.05 + 1.5 * sin(x * 2.3 - t * 0.37));
  float inPlume = smoothstep(0.03, 0.3, tp) * (1.0 - smoothstep(0.78, 1.0, tp));
  tp += uAlive * HEAT * fold * inPlume;

  vec3 lit = mix(ramp(0.0, tp), ramp(1.0, tp), uPalette);
  lit += (1.0 - smoothstep(0.0, 0.1, tp)) * bell * 0.015;

  lit *= 1.0 + uAlive * GLOW * inPlume * (0.6 * sin(x * 2.6 - t * 0.67 + u * 3.0) + 0.4 * sin(t * 0.9 + x * 1.1));

  vec3 body = mix(ramp(2.0, -un / INSIDE_DEPTH), ramp(3.0, -un / INSIDE_DEPTH), uPalette);
  // Steel band just inside the limb, widening where the limb is steep.
  float steel = exp(-pow(max(-un, 0.0) / (0.006 + 2.0 * px), 1.5));
  body = mix(body, RIM_STEEL, steel * 0.28);

  vec3 col = mix(body, lit, smoothstep(-0.75 * px, 0.75 * px, un));

  // Razor glint sitting on the limb.
  float w = max(0.0018, 1.4 * px);
  float glint = exp(-pow((un - 0.6 * w) / w, 2.0));
  col = mix(col, RIM_GLINT, glint * 0.75);

  // Dither (triangular, about one 8-bit step) plus a little moving grain.
  float n0 = ign(frag);
  float n1 = ign(frag + vec2(17.0, 59.0) + mod(floor(t * 24.0), 64.0) * 7.0);
  col += (n0 + n1 - 1.0) * (1.5 / 255.0);
  col += (n1 - 0.5) * 0.006;

  gl_FragColor = vec4(col, 1.0);
}
`;
