import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { block, mesh, metricUV, type Surfaces } from "../surfaces";
import { ease, type Artifact, type Kit } from "./kit";

/** Smooth a part by face area, so flats stay flat and only the eased edges catch the light. */
export function soften(source: THREE.BufferGeometry) {
  const part = new THREE.BufferGeometry();
  part.setAttribute("position", (source.index ? source.toNonIndexed() : source).getAttribute("position"));
  const welded = mergeVertices(part, 1e-5);
  welded.computeVertexNormals();
  part.computeVertexNormals();
  metricUV(part);
  const flat = part.getAttribute("normal");
  const smooth = welded.toNonIndexed().getAttribute("normal");
  for (let i = 0; i < flat.count; i++) {
    if (Math.abs(flat.getZ(i)) < 0.9999) flat.setXYZ(i, smooth.getX(i), smooth.getY(i), smooth.getZ(i));
  }
  return part;
}

/** Counter-clockwise outline, centred on the origin. The top corners can have their own radius. */
export function roundedRect(width: number, height: number, radius: number, top = radius, steps = 10) {
  const x = width / 2;
  const y = height / 2;
  const corners = [[x - radius, radius - y, radius], [x - top, y - top, top], [top - x, y - top, top], [radius - x, radius - y, radius]];
  return corners.flatMap(([cx, cy, r], corner) =>
    Array.from({ length: steps + 1 }, (_, i) => {
      const angle = (corner - 1 + i / steps) * (Math.PI / 2);
      return new THREE.Vector2(cx + r * Math.cos(angle), cy + r * Math.sin(angle));
    }),
  );
}

export const circle = (radius: number, x = 0, y = 0, steps = 96) =>
  Array.from({ length: steps }, (_, i) => {
    const angle = (i / steps) * Math.PI * 2;
    return new THREE.Vector2(x + radius * Math.cos(angle), y + radius * Math.sin(angle));
  });

/** A plate with eased edges, from z = 0 to z = depth. Holes ease outward. */
export function slab(outline: THREE.Vector2[], depth: number, edge: number, holes: THREE.Vector2[][] = []) {
  const shape = new THREE.Shape(outline);
  shape.holes = holes.map((hole) => new THREE.Path(hole));
  return soften(
    new THREE.ExtrudeGeometry(shape, {
      depth: depth - edge * 2,
      bevelThickness: edge,
      bevelSize: edge,
      bevelOffset: -edge,
      bevelSegments: 4,
    }).translate(0, 0, edge),
  );
}

/** Turn a [radius, z] profile round the z axis. List it from the outside in, so it faces +z. */
export function turned(profile: [radius: number, z: number][], segments = 96) {
  return soften(new THREE.LatheGeometry(profile.map(([r, z]) => new THREE.Vector2(r, z)), segments).rotateX(Math.PI / 2));
}

/** Front glass that adds its full reflection. Plain alpha blending would show a seventh of it. */
export function lens({ glass }: Surfaces) {
  const front = glass.clone();
  front.blending = THREE.CustomBlending;
  front.blendSrc = THREE.OneFactor;
  front.blendDst = THREE.OneMinusSrcAlphaFactor;
  front.opacity = 0.06;
  front.specularIntensity = 0.7;
  return front;
}

type Ring = { z: number; width: number; height: number; radius: number; y: number };

/** Skin a run of rounded outlines, front to back, and close the back. */
function loft(rings: Ring[]) {
  const outlines = rings.map(({ width, height, radius, y, z }) =>
    roundedRect(width, height, radius).map((point) => new THREE.Vector3(point.x, point.y + y, z)),
  );
  const count = outlines[0].length;
  const back = outlines[outlines.length - 1];
  const points: THREE.Vector3[] = [];
  for (let j = 0; j < count; j++) {
    const k = (j + 1) % count;
    for (let i = 0; i + 1 < outlines.length; i++) {
      const [a, b, c, d] = [outlines[i][j], outlines[i][k], outlines[i + 1][j], outlines[i + 1][k]];
      points.push(c, d, a, d, b, a);
    }
    if (j > 0 && j + 1 < count) points.push(back[0], back[j + 1], back[j]);
  }
  return soften(new THREE.BufferGeometry().setFromPoints(points));
}

const RIM = 0.1255;
const CENTRE = 0.181;

/** A shallow dome whose edge is the lens rim, bulging toward +z. */
function dome(rise: number) {
  const radius = (RIM ** 2 + rise ** 2) / (2 * rise);
  return new THREE.SphereGeometry(radius, 72, 18, 0, Math.PI * 2, 0, Math.asin(RIM / radius))
    .rotateX(Math.PI / 2)
    .translate(0, 0, rise - radius);
}

function cabinet() {
  const front = slab(roundedRect(0.4, 0.336, 0.045), 0.035, 0.007, [circle(0.15, 0, 0, 128)]).translate(0, CENTRE, 0.09);
  const collar = { width: 0.392, height: 0.328, radius: 0.043, y: CENTRE };
  const middle = loft([
    { ...collar, z: 0.0872, width: 0.386, height: 0.322 },
    { ...collar, z: 0.0863, width: 0.39, height: 0.326 },
    { ...collar, z: 0.0842 },
    { ...collar, z: -0.032 },
    { ...collar, z: -0.0341, width: 0.39, height: 0.326 },
    { ...collar, z: -0.035, width: 0.386, height: 0.322 },
  ]);
  // The tube narrows behind the coil. The underside stays level, as it does on a set that has to stand.
  const taper = (t: number): Omit<Ring, "z"> => {
    const s = THREE.MathUtils.smoothstep(t, 0, 1);
    const height = 0.306 - 0.1 * s;
    return { width: 0.372 - 0.112 * s, height, radius: 0.045 + 0.008 * s, y: 0.027 + height / 2 };
  };
  const end = taper(1);
  const rear = loft([
    ...Array.from({ length: 11 }, (_, i) => ({ ...taper(i / 10), z: -0.03 - 0.0108 * i })),
    ...[1, 2, 3, 4].map((i) => {
      const angle = (i / 4) * (Math.PI / 2);
      const inset = 0.024 * (1 - Math.cos(angle));
      return { ...end, z: -0.138 - 0.012 * Math.sin(angle), width: end.width - inset, height: end.height - inset, radius: end.radius - inset / 2 };
    }),
  ]);
  const step = turned([[0.1496, 0.107], [0.1496, 0.1179], [0.149, 0.1187], [0.148, 0.119], [0.1415, 0.119], [0.1405, 0.1187], [0.14, 0.1179], [0.14, 0.107]], 128);
  return [front, middle, rear, step.translate(0, CENTRE, 0)];
}

/** Louvres on the crown and both cheeks: ribs over a dark bed. */
function vents() {
  const beds = [block(0.17, 0.004, 0.066, 0.0015).translate(0, CENTRE + 0.1626, 0.026)];
  const ribs = Array.from({ length: 28 }, (_, i) => block(0.0026, 0.005, 0.06, 0.0011, 1).translate((i - 13.5) * 0.006, CENTRE + 0.164, 0.026));
  for (const side of [-1, 1]) {
    beds.push(block(0.004, 0.08, 0.066, 0.0015).translate(side * 0.1946, CENTRE + 0.05, 0.026));
    for (let i = 0; i < 13; i++) {
      ribs.push(block(0.005, 0.0026, 0.06, 0.0011, 1).translate(side * 0.196, CENTRE + 0.05 + (i - 6) * 0.006, 0.026));
    }
  }
  return { beds, ribs };
}

/** The square ribbed key that sits across the rim in the app's drawing. */
function key() {
  const ribs = Array.from({ length: 7 }, (_, i) => block(0.0022, 0.031, 0.003, 0.001, 2).translate(-0.0055 + i * 0.0038, 0, 0.0238));
  return mergeGeometries([slab(roundedRect(0.047, 0.047, 0.0075), 0.024, 0.0036), ...ribs])
    .rotateZ(Math.PI / 4)
    .translate(0.144 * Math.SQRT1_2, CENTRE + 0.144 * Math.SQRT1_2, 0.1265);
}

function controls() {
  const dial = turned([[0.0116, 0], [0.0116, 0.0138], [0.0112, 0.0147], [0.0104, 0.015], [0.0088, 0.015], [0.008, 0.0146], [0.0076, 0.0138], [0, 0.0134]], 64);
  const button = turned([[0.0054, 0], [0.0054, 0.0038], [0.005, 0.0046], [0.0042, 0.005], [0, 0.0053]], 40);
  const hairline = new THREE.TorusGeometry(0.1402, 0.0006, 6, 128).toNonIndexed();
  return mergeGeometries([
    dial.translate(0.168, CENTRE - 0.118, 0.1246),
    button.translate(0.146, CENTRE - 0.144, 0.1246),
    metricUV(hairline.translate(0, CENTRE, 0.119)),
  ]);
}

// Written in display values and left out of tone mapping, so the phosphor keeps its colour.
const picture = /* glsl */ `
  varying vec2 vP;
  uniform float time, open, focus, charge, happy;
  uniform vec2 gaze;

  float ellipse(vec2 p, vec2 r) {
    float l = max(length(p / r), .001);
    return (l - 1.) * l / max(length(p / (r * r)), .004);
  }
  float eye(vec2 p) {
    // The ellipse distance fails when it is nearly flat, so a shut eye is a plain stroke.
    float ring = abs(ellipse(p, vec2(.222, mix(.27, .17, focus) * mix(.4, 1., open)))) - .052;
    float shut = length(vec2(max(abs(p.x) - .2, 0.), p.y)) - .034;
    ring = mix(shut, ring, smoothstep(0., .5, open));
    vec2 q = vec2(abs(p.x), p.y + .1);
    float smile = (q.y > q.x * .5 ? abs(length(q) - .2) : length(q - vec2(.1789, .0894))) - .046;
    return mix(ring, smile, happy);
  }
  float grain(vec2 p) {
    return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
  }

  void main() {
    vec2 p = vP;
    float r = length(p);
    vec3 glass = mix(vec3(.018, .046, .044), vec3(.008, .014, .019), smoothstep(0., 1., r));

    vec2 e = p - gaze * vec2(.09, .06) - vec2(0., mix(.043, .3, focus));
    e.x = abs(e.x) - mix(.453, .4, focus);
    float d = eye(e);
    float soft = fwidth(d) + .007;
    float lit = 1. - smoothstep(-soft, soft, d);
    float spill = max(d, 0.);
    vec3 phosphor = vec3(.87, .95, .59) * lit;
    phosphor += vec3(.26, .80, .14) * (.7 * exp(-spill * 32.) * (1. - lit) + .15 * exp(-spill * 7.));

    // Four cells of sixty.
    vec2 b = p - vec2(-.56, -.34);
    float cell = clamp(floor((b.x + .02) / .29), 0., 3.);
    float full = charge * 1.6667;
    float reached = floor(full) * .29 + fract(full) * .25;
    float around = length(max(abs(b - vec2(reached * .5, 0.)) - vec2(reached * .5, .045), 0.));
    b.x -= cell * .29;
    float box = length(max(abs(b - vec2(.125, 0.)) - vec2(.111, .031), 0.)) - .014;
    float edge = fwidth(p.x) + .003;
    float inside = 1. - smoothstep(-edge, edge, box);
    float level = .25 * clamp(full - cell, 0., 1.);
    float filled = step(.001, level) * (1. - smoothstep(-edge, edge, b.x - level));
    float front = step(.001, level) * step(level, .249) * exp(-abs(b.x - level) * 110.);
    vec3 meter = inside * mix(vec3(.035, .10, .055), vec3(.56, .92, .56), filled);
    meter += vec3(.45, .55, .45) * front * inside;
    meter += vec3(.09, .32, .11) * (1. - inside) * exp(-around * 24.) * smoothstep(0., .3, charge);
    float mark = floor(b.x / .0625 + .5);
    float drop = mix(.02, .046, step(3.5, mark));
    float tick = 1. - smoothstep(.002, .002 + edge, abs(b.x - mark * .0625));
    tick *= step(0., mark) * step(mark, 4.) * step(-.07 - drop, b.y) * step(b.y, -.07);
    meter += vec3(.20, .42, .22) * tick;
    phosphor += meter * focus;

    // Each pattern fades to its own average before its lines get thinner than two pixels.
    float line = p.y * 52.;
    phosphor *= .9 - .1 * cos(6.2832 * line) * (1. - smoothstep(.2, .5, fwidth(line)));
    float slot = p.x * 66.;
    phosphor *= 1. + .1 * cos(6.2832 * (slot + vec3(0., .333, .667))) * (1. - smoothstep(.2, .45, fwidth(slot)));
    float roll = (fract(p.y * .5 + time * .07) - .5) * 7.;
    float band = exp(-roll * roll);
    vec3 c = glass + phosphor * (1. + .09 * band) + vec3(.003, .012, .009) * band;
    c *= 1. - .5 * smoothstep(.6, 1., r);

    float cool = smoothstep(.95, 1.25, length(p - vec2(.3, -.3))) * (1. - smoothstep(.88, .94, r));
    float warm = smoothstep(1., 1.4, length(p - vec2(-.3, .42)));
    float rim = (r - .955) / .012;
    c += vec3(.060, .070, .080) * cool + vec3(.13, .055, .02) * warm + vec3(.09, .10, .11) * exp(-rim * rim);
    gl_FragColor = vec4(c + (grain(gl_FragCoord.xy) - .5) / 200., 1.);
  }
`;

const BLINK = 0.24;

export function riduMonitor({ surfaces: s }: Kit): Artifact {
  const object = new THREE.Group();
  const { beds, ribs } = vents();
  const bezel = turned([[0.1398, 0.106], [0.1398, 0.1138], [0.139, 0.1145], [0.138, 0.1148], [0.1345, 0.1148], [0.1335, 0.1145], [0.1262, 0.1119], [0.1252, 0.1113], [0.1246, 0.1104], [0.1246, 0.1082]], 128);
  const post = new THREE.CylinderGeometry(0.01, 0.01, 0.016, 32).toNonIndexed().rotateX(Math.PI / 2);
  const feet = [[0.145, 0.066, 0.02], [0.095, -0.108, 0.031]].flatMap(([x, z, height]) =>
    [-1, 1].map((side) => metricUV(new THREE.CylinderGeometry(0.0145, 0.013, height, 32).toNonIndexed().translate(side * x, height / 2, z))),
  );
  const dark = [
    ...beds,
    ...feet,
    bezel.translate(0, CENTRE, 0),
    slab(roundedRect(0.384, 0.32, 0.04), 0.03, 0.002).translate(0, CENTRE, 0.0605),
    metricUV(post.translate(0.144 * Math.SQRT1_2, CENTRE + 0.144 * Math.SQRT1_2, 0.12)),
  ];

  const uniforms = {
    time: { value: 0 },
    open: { value: 1 },
    focus: { value: 0 },
    charge: { value: 0 },
    happy: { value: 0 },
    gaze: { value: new THREE.Vector2() },
  };
  const tube = new THREE.Mesh(
    dome(0.03),
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader: `varying vec2 vP;
        void main() {
          vP = position.xy / ${RIM};
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        }`,
      fragmentShader: picture,
      toneMapped: false,
    }),
  );
  tube.position.set(0, CENTRE, 0.1075);
  const glass = new THREE.Mesh(dome(0.034), lens(s));
  glass.position.set(0, CENTRE, 0.109);
  // Behind the glass: it lights the bezel steps and the desk, and leaves no glint of itself on the lens.
  const glow = new THREE.PointLight("#8dff5a", 0.03, 0.42);
  glow.position.set(0, CENTRE, 0.112);

  object.add(
    mesh(mergeGeometries([...cabinet(), ...ribs]), s.graphite),
    mesh(mergeGeometries(dark), s.rubber),
    mesh(key(), s.orange),
    mesh(controls(), s.steel),
    tube,
    glass,
    glow,
  );

  let blinkAt = -1;
  let nextBlink = 2.4;
  let blinks = 0;
  let pressed = false;
  let happyUntil = 0;
  return {
    object,
    tick({ time, dt, dark, focused, pointer }) {
      const still = dt === Infinity;
      if (time > nextBlink) {
        blinkAt = time;
        const chance = Math.abs(Math.sin(++blinks * 78.233) * 43758.5453) % 1;
        nextBlink = time + (chance < 0.2 ? 0.34 : 1.6 + chance * 4.6);
      }
      if (pressed) happyUntil = time + 1.1;
      pressed = false;
      const blink = still ? 1 : THREE.MathUtils.clamp((time - blinkAt) / BLINK, 0, 1);
      uniforms.time.value = time;
      // Lids fall in a third of the blink and rise in the rest.
      uniforms.open.value = blink < 0.33 ? 1 - THREE.MathUtils.smoothstep(blink, 0, 0.33) : THREE.MathUtils.smoothstep(blink, 0.4, 1);
      uniforms.focus.value = ease(uniforms.focus.value, focused ? 1 : 0, 4.5, dt);
      uniforms.charge.value = ease(uniforms.charge.value, focused ? 1 : 0, 1.8, dt);
      uniforms.happy.value = ease(uniforms.happy.value, !still && time < happyUntil ? 1 : 0, 16, dt);
      const gaze = uniforms.gaze.value;
      gaze.set(ease(gaze.x, pointer.x, 5, dt), ease(gaze.y, pointer.y, 5, dt));
      glow.intensity = (0.03 + 0.05 * dark) * (0.5 + 0.5 * uniforms.open.value);
      return false;
    },
    press() {
      pressed = true;
    },
  };
}
