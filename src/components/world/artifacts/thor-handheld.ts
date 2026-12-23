import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { block, drawn, mesh, metricUV } from "../surfaces";
import { ease, type Artifact, type Kit } from "./kit";
import { circle, lens, roundedRect, slab, turned } from "./ridu-monitor";

// Built in millimetres from three photographs of the device, then scaled. The lit lower panel gave them their scale.
// The deck is drawn flat round the centre of its screen: x right, y toward the hinge, face at z = 0.
// The lid is drawn the same way round the hinge axis. The device is 150 mm wide and stands here at 1.6 times that.
const SCALE = 0.0016;
const WIDTH = 150;
const FRONT = -45.5;
const AXIS = { y: 42.5, z: 1.5 };
const BARREL = 6.3;
const REACH = AXIS.y - FRONT;
const LID_FACE = 0.7;
const LID_MIDDLE = (BARREL + 0.3 + REACH) / 2;
const REST = THREE.MathUtils.degToRad(5);
const OPEN = THREE.MathUtils.degToRad(126);

const HINGE = new THREE.Vector3(0, REACH * Math.sin(REST) + 15 * Math.cos(REST), -40);
const pose = (tilt: number) => new THREE.Matrix4().makeRotationX(tilt).setPosition(HINGE).premultiply(new THREE.Matrix4().makeScale(SCALE, SCALE, SCALE));
const lidPose = pose(REST + Math.PI / 2 - OPEN);
const deckPose = pose(REST - Math.PI / 2).multiply(new THREE.Matrix4().makeTranslation(0, -AXIS.y, -AXIS.z));

type Point = readonly [x: number, y: number];
const STICKS: Point[] = [[-57, 14.2], [56.7, -14.3]];
const PAD: Point = [-56, -14.5];
const BUTTONS: Point = [58, 15.3];
const BUTTON_REACH = 8.75;
/** Two function keys under the hinge, then two menu keys above the front lip. */
const KEYS: Point[] = [[-46.5, 31.2], [46.5, 31.2], [-47, -35], [46.5, -35]];
const SPEAKERS: Point[] = [[-59.5, -35.3], [59.5, -35.3]];
const WELL = 12.35;
const FLOOR = -1.1;
const PIVOT = -4.8;

type Panel = { width: number; height: number; radius: number; y: number };
/** 6 inches at 16:9, and 3.92 inches at 1240 by 1080. */
const mainScreen: Panel = { width: 132.8, height: 74.7, radius: 2, y: LID_MIDDLE };
const lowerScreen: Panel = { width: 75.1, height: 65.4, radius: 1, y: 0 };

const at = (outline: THREE.Vector2[], x: number, y: number) => outline.map((point) => new THREE.Vector2(point.x + x, point.y + y));

/** An outline through corners that each have their own radius, counter-clockwise. */
const rounded = (corners: [x: number, y: number, radius: number][]) =>
  corners.flatMap(([x, y, radius], i) => {
    const corner = new THREE.Vector2(x, y);
    const [before, after] = [corners[(i || corners.length) - 1], corners[(i + 1) % corners.length]].map(([nx, ny]) =>
      new THREE.Vector2(nx, ny).sub(corner).normalize(),
    );
    const reach = radius / Math.tan(Math.acos(before.dot(after)) / 2);
    return new THREE.QuadraticBezierCurve(before.multiplyScalar(reach).add(corner), corner, after.multiplyScalar(reach).add(corner)).getPoints(8);
  });

/** The glass over the whole deck, cut back round the lip in the middle of the front edge. */
const deckGlass = (gap: number) => {
  const [side, front, back, lip, step] = [73.7 - gap, FRONT + 1.3 + gap, 35.6 - gap, 27 + gap, -37 + gap];
  return rounded([
    [-side, front, 7.7], [-lip, front, 0.8], [-lip, step, 1.2], [lip, step, 1.2], [lip, front, 0.8], [side, front, 7.7], [side, back, 1], [-side, back, 1],
  ]);
};
const lidGlass = (gap: number) => at(roundedRect(147.4 - gap * 2, 79 - gap * 2, 1, 7.8), 0, LID_MIDDLE);
const lidOutline = at(roundedRect(WIDTH, REACH - BARREL - 0.3, 1.4, 9), 0, LID_MIDDLE);

/** A barrel along x. Its ends are eased by their own amount. */
function barrel(from: number, to: number, start: number, end: number) {
  const length = to - from;
  const ease = (radius: number, side: 0 | 1) =>
    Array.from({ length: 7 }, (_, i): [number, number] => {
      const angle = ((side ? 6 - i : i) / 6) * (Math.PI / 2);
      const along = radius * (1 - Math.sin(angle));
      return [BARREL - radius * (1 - Math.cos(Math.PI / 2 - angle)), side ? length - along : along];
    });
  return turned([[0, 0], ...ease(start, 0), ...ease(end, 1), [0, length]], 56).rotateY(Math.PI / 2).translate(from, 0, 0);
}

/** Stand a part that faces +z on the front edge. */
const onFront = (part: THREE.BufferGeometry, x: number) => part.rotateX(Math.PI / 2).translate(x, FRONT + 0.3, -6.6);

function lidShell() {
  return [
    slab(lidOutline, 4, 0.4, [lidGlass(0)]).translate(0, 0, LID_FACE - 4),
    slab(lidOutline, 6.3, 2.6).translate(0, 0, LID_FACE - 7.5),
    barrel(-53, 53, 0.4, 0.4),
    // The back of the lid runs down into the barrel.
    block(105.6, 10, 5, 0.6).translate(0, 4.6, -3.8),
  ];
}

function deckShell() {
  const outline = (inset: number, back: number, corner: number) =>
    at(roundedRect(WIDTH - inset * 2, back - FRONT - inset, 9 - inset, corner), 0, (back + FRONT + inset) / 2);
  const wells = STICKS.map(([x, y]) => circle(WELL, x, y, 64));
  const parts = [
    slab(outline(0, 37, 2), 7, 0.4, [deckGlass(0)]).translate(0, 0, -7),
    slab(outline(0.6, 36.6, 2), 6, 0.1, wells).translate(0, 0, FLOOR - 6),
    slab(outline(0, AXIS.y + BARREL, 5), 8.3, 1.6).translate(0, 0, -13.5),
    // Volume, power, the collar of the port, and the card slot
    onFront(slab(roundedRect(20, 3.4, 1.6), 0.9, 0.3), -41),
    onFront(slab(roundedRect(9.5, 3.4, 1.6), 0.9, 0.3), -20),
    onFront(slab(roundedRect(11.4, 4.8, 2.3), 0.6, 0.2), 0),
    onFront(turned([[2.9, 0], [2.9, 0.4], [2.5, 0.6], [2, 0.4], [1.8, 0], [1.8, -1.4], [0, -1.4]], 40), 17),
    onFront(slab(roundedRect(18, 4.4, 2.1), 0.6, 0.2), 34),
    slab(roundedRect(11, 4.4, 0.9), 0.6, 0.15).translate(0, -41.2, -0.3),
  ];
  for (const side of [-1, 1]) {
    parts.push(
      (side < 0 ? barrel(-74.6, -53.4, 2.8, 0.4) : barrel(53.4, 74.6, 0.4, 2.8)).translate(0, AXIS.y, AXIS.z),
      block(21.2, 12.4, 10, 2.4).translate(side * 64, AXIS.y, -3.1),
      // A shoulder button wraps the corner. The trigger hangs below it and lifts the back of the deck.
      block(24.5, 12, 4.4, 1.7).translate(side * 64, 47, -9),
      slab(roundedRect(21, 11, 1.2, 9), 10, 1.6).rotateX(-Math.PI / 2).translate(side * 63.8, 41, -16),
    );
  }
  return parts;
}

/** Everything a finger touches, the wells, and the bumpers. */
function controls() {
  const cap = (radius: number, height: number) =>
    turned([[radius, FLOOR], [radius, height - 0.6], [radius - 0.3, height - 0.2], [radius - 0.9, height], [0, height]], 40);
  const petal = slab(rounded([[0, 0.45, 0.2], [4.1, 4.55, 0.4], [4.1, 10.2, 1], [-4.1, 10.2, 1], [-4.1, 4.55, 0.4]]), 3.1, 0.5);
  return [
    ...STICKS.map(([x, y]) => turned([[WELL - 0.05, FLOOR], [11.7, -1.5], [10.1, -4.5], [9.8, PIVOT], [0, PIVOT]], 64).translate(x, y, 0)),
    ...[0, 1, 2, 3].flatMap((turn) => [
      petal.clone().rotateZ((turn * Math.PI) / 2).translate(...PAD, FLOOR),
      cap(4.2, 1.8).translate(...around(turn), 0),
    ]),
    ...KEYS.map(([x, y]) => cap(2.4, 0.8).translate(x, y, 0)),
    ...[-20, 20].map((x) => turned([[2.1, -0.2], [2.1, 0.4], [1.7, 0.7], [0, 0.8]], 32).translate(x, -41.2, 0)),
  ];
}

/** The four buttons, from the right and counter-clockwise: A, X, Y, B. */
const around = (turn: number): [number, number] => [
  BUTTONS[0] + BUTTON_REACH * Math.round(Math.cos((turn * Math.PI) / 2)),
  BUTTONS[1] + BUTTON_REACH * Math.round(Math.sin((turn * Math.PI) / 2)),
];

function stick() {
  const grip = new THREE.Shape(circle(1, 0, 0, 80).map((point, i) => point.multiplyScalar(i % 2 ? 6.7 : 7.05)));
  return finished([
    turned([[3, 0], [3, 3.6], [6.1, 4.2], [6.7, 4.8], [6.7, 7.2], [6.2, 8], [5.5, 8.2], [4.9, 7.9], [2.8, 7.5], [0, 7.4]], 56),
    new THREE.ExtrudeGeometry(grip, { depth: 2.2, bevelEnabled: false }).translate(0, 0, 4.9),
  ]);
}

/** One USB cable, from the middle of the front edge, round the right side and over the back of the desk. */
function cable() {
  const boot = [
    block(10.6, 21, 6.4, 2.4).translate(0, FRONT - 12.4, -6.6),
    block(6.4, 7, 4.8, 1.8).translate(0, FRONT - 25, -6.6),
  ];
  const leave = [-26, -34].map((y) => new THREE.Vector3(0, FRONT + y, -6.6).applyMatrix4(deckPose).divideScalar(SCALE));
  const desk = [[4, 1.9, 90], [22, 1.9, 99], [50, 1.9, 96], [74, 1.9, 77], [84, 1.9, 40], [84, 1.9, -20], [92, 1.9, -90], [110, 1.9, -180], [118, 1.9, -270], [119, 1.9, -340], [119, -3, -354], [119, -60, -357]];
  const route = new THREE.CatmullRomCurve3([...leave, ...desk.map(([x, y, z]) => new THREE.Vector3(x, y, z))], false, "centripetal");
  return [
    finished(boot).applyMatrix4(deckPose),
    finished([new THREE.TubeGeometry(route, 200, 1.9, 10).toNonIndexed()], 1).scale(SCALE, SCALE, SCALE),
  ];
}

/** Merge parts and lay their material out in metres, whatever unit they were built in. */
function finished(parts: THREE.BufferGeometry[], unit = SCALE) {
  const whole = metricUV(mergeGeometries(parts));
  const uv = whole.getAttribute("uv");
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * unit, uv.getY(i) * unit);
  return whole;
}

const LEGENDS = { width: 512, height: 224 };
type Cell = [x: number, y: number, width: number, height: number];
/** White print for the buttons and dark marks for the shell, one sheet for the whole device. */
const legends = () =>
  drawn(LEGENDS.width, LEGENDS.height, (ctx) => {
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#eceef0";
    ctx.font = "600 104px Arial, sans-serif";
    [..."AXYB"].forEach((letter, i) => ctx.fillText(letter, 64 + i * 128, 70));
    ctx.fillStyle = "#3f4247";
    ctx.font = "600 60px Arial, sans-serif";
    ctx.fillText("AYN", 96, 178);
    ctx.fillText("TF CARD", 352, 178);
  });

function label([x, y, width, height]: Cell, size: number) {
  const plane = new THREE.PlaneGeometry(size, (size * height) / width).toNonIndexed();
  const uv = plane.getAttribute("uv");
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, (x + uv.getX(i) * width) / LEGENDS.width, 1 - (y + (1 - uv.getY(i)) * height) / LEGENDS.height);
  }
  return plane;
}

const print = () => [
  ...[0, 1, 2, 3].map((turn) => label([turn * 128, 0, 128, 128], 6.2).translate(...around(turn), 1.95)),
  label([0, 132, 192, 92], 8.6).translate(0, -41.2, 0.45),
  onFront(label([200, 132, 304, 92], 13).translate(0, 0, 0.75), 34),
];

/** A rounded pane with UVs from 0 to 1. */
function pane(outline: THREE.Vector2[]) {
  const geometry = new THREE.ShapeGeometry(new THREE.Shape(outline)).toNonIndexed();
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox!;
  const position = geometry.getAttribute("position");
  const uv = geometry.getAttribute("uv");
  for (let i = 0; i < position.count; i++) {
    uv.setXY(i, (position.getX(i) - min.x) / (max.x - min.x), (position.getY(i) - min.y) / (max.y - min.y));
  }
  return geometry;
}

/** GLSL for a line through points, in order of the first coordinate. It stays level past both ends. */
function path(name: string, points: [at: number, value: number][], bend = "clamp((t - A) / B, 0., 1.)") {
  const steps = points.slice(1).map(([at, value], i) => {
    const [start, before] = points[i];
    const progress = bend.replace("A", start.toFixed(4)).replace("B", (at - start).toFixed(4));
    return `(${(value - before).toFixed(4)}) * ${progress}`;
  });
  return `float ${name}(float t) { return ${points[0][1].toFixed(4)} + ${steps.join(" + ")}; }\n`;
}
const curve = "smoothstep(0., 1., (t - A) / B)";

// The two landscapes from the app's own drawing, in display values and left out of tone mapping.
const landscapes = [
  path("peakFar", [[0, 0.548], [0.07, 0.5], [0.2, 0.46], [0.3, 0.53], [0.36, 0.5], [0.545, 0.315], [0.6, 0.34], [0.72, 0.45], [0.876, 0.597], [0.953, 0.5], [1, 0.55]]),
  path("peakMain", [[0, 0.467], [0.19, 0.646], [0.3, 0.495], [0.336, 0.52], [0.5, 0.33], [0.624, 0.269], [0.75, 0.36], [0.883, 0.47], [1, 0.542]]),
  path("peakShade", [[0.257, 0.42], [0.386, 0.35], [0.445, 0.254], [0.646, 0.19]]),
  path("peakNear", [[0, 0.37], [0.095, 0.45], [0.327, 0.25], [0.564, 0.143], [0.737, 0.273], [0.883, 0.435], [1, 0.46]]),
  path("peakFront", [[0, 0.3], [0.266, 0.136], [0.61, 0.062], [1, 0.354]]),
  path("valleyFar", [[0, 0.81], [0.11, 0.733], [0.254, 0.786], [0.53, 0.583], [0.77, 0.786], [0.835, 0.733], [1, 0.81]]),
  path("valleyMain", [[0, 0.78], [0.17, 0.615], [0.245, 0.64], [0.485, 0.487], [0.77, 0.626], [1, 0.797]]),
  path("valleyMid", [[0, 0.65], [0.29, 0.465], [0.56, 0.45], [1, 0.69]]),
  path("valleyNear", [[0, 0.56], [0.275, 0.396], [0.5, 0.36], [0.7, 0.42], [1, 0.57]]),
  path("valleyFront", [[0, 0.32], [0.2, 0.27], [0.36, 0.3], [0.6, 0.36], [0.72, 0.4], [1, 0.47]]),
  // Smooth steps are level at each end, so the banks only name their turning points.
  path("bankLeft", [[-0.1, 0.33], [0.15, 0.135], [0.358, 0.53], [0.41, 0.425], [0.47, 0.54]], curve),
  path("bankRight", [[-0.12, 0.9], [0.215, 0.476], [0.358, 0.625], [0.41, 0.47], [0.47, 0.56]], curve),
].join("");

const pictures = /* glsl */ `
  varying vec2 vUv;
  uniform float time, swap, panel;
  uniform vec2 look;
  ${landscapes}

  float below(float ridge, float y, float w) { return smoothstep(-w, w, ridge - y); }
  float within(float size, float d, float w) { return 1. - smoothstep(size - w, size + w, d); }

  vec3 peaks(vec2 p, float w, float dusk, vec3 cream) {
    vec3 c = mix(vec3(.33, .68, 1.), vec3(.03, .35, .86), smoothstep(.5, 1., p.y));
    c = mix(vec3(1., .86, .74), c, smoothstep(.28, .56 + .14 * dusk, p.y));
    float sun = length((p - vec2(.653, .477 - .13 * dusk) + look * .002) * vec2(1.7778, 1.));
    c = mix(c, cream, .3 * within(.19, sun, w));
    c = mix(c, cream, within(.136, sun, w));

    vec3 land = vec3(.46, .56, .91);
    vec2 q = p + look * vec2(.004, .002);
    c = mix(c, land, below(peakFar(q.x), q.y, w));
    q = p + look * vec2(.009, .004);
    land = mix(vec3(.04, .28, .74), vec3(.27, .53, .98), smoothstep(.2, .62, q.y));
    float shade = smoothstep(-w, w, q.x - peakShade(q.y)) * smoothstep(.24, .27, q.y) * (1. - smoothstep(.45, .6, q.x));
    land = mix(land, vec3(.07, .33, .81), shade);
    c = mix(c, land, below(peakMain(q.x), q.y, w));
    q = p + look * vec2(.016, .007);
    c = mix(c, vec3(.04, .22, .57), below(peakNear(q.x), q.y, w));
    q = p + look * vec2(.026, .011);
    return mix(c, vec3(.02, .135, .37), below(peakFront(q.x), q.y, w));
  }

  vec3 valley(vec2 p, float w, float dusk, vec3 cream) {
    vec3 c = mix(vec3(.36, .71, 1.), vec3(.10, .42, .90), smoothstep(.6, 1., p.y));
    c = mix(c, cream, .3 * dusk * (1. - smoothstep(.55, .85, p.y)));
    vec2 q = p + look * vec2(.004, .002);
    c = mix(c, vec3(.46, .56, .91), below(valleyFar(q.x), q.y, w));
    q = p + look * vec2(.008, .003);
    c = mix(c, mix(vec3(.10, .36, .86), vec3(.24, .50, .96), smoothstep(.45, .75, q.y)), below(valleyMain(q.x), q.y, w));
    q = p + look * vec2(.012, .005);
    c = mix(c, vec3(.07, .31, .78), below(valleyMid(q.x), q.y, w));
    q = p + look * vec2(.017, .007);
    c = mix(c, vec3(.04, .22, .57), below(valleyNear(q.x), q.y, w));
    q = p + look * vec2(.022, .009);
    c = mix(c, vec3(.02, .135, .37), below(valleyFront(q.x), q.y, w));

    // The banks run almost level in the bends, so their edge widens with the slope.
    float left = bankLeft(q.y), right = bankRight(q.y);
    float softLeft = w + .5 * abs(bankLeft(q.y + w) - bankLeft(q.y - w));
    float softRight = w + .5 * abs(bankRight(q.y + w) - bankRight(q.y - w));
    float water = smoothstep(-softLeft, softLeft, q.x - left) * smoothstep(-softRight, softRight, right - q.x) * within(.449, q.y, w);
    vec3 river = mix(vec3(.03, .49, 1.), vec3(.36, .74, 1.), smoothstep(.05, .42, q.y));

    // Sunlight on the water. Ripples widen toward the viewer and drift the same way.
    float reach = max(.52 - q.y, .05);
    float across = (q.x - left) / max(right - left, .02) - .5;
    float ripple = .5 + .5 * sin(26. * log(reach) - time * 1.3 + 2.4 * sin(across * 5.));
    ripple = mix(smoothstep(.3, .95, ripple), .4, smoothstep(.6, 1.8, 26. * w / reach));
    float front = mix(.2, .62, dusk);
    float light = exp(-14. * across * across) * (1. - smoothstep(front - .16, front + .06, reach));
    river = mix(river, cream, light * (.2 + .65 * ripple));
    return mix(c, river, water);
  }

  void main() {
    // The lower panel is nearly square, so it shows the middle of a picture instead of squeezing it.
    vec2 uv = vec2(mix(vUv.x, .42 + (vUv.x - .5) * .646, panel), vUv.y);
    vec2 px = fwidth(uv);
    float w = .6 * px.y + .8 * px.x;
    float dusk = .5 - .5 * cos(time * .14);
    vec3 cream = mix(vec3(1., .955, .86), vec3(1., .87, .67), dusk);
    // The incoming picture wipes down from the top edge, and both slide a little with it.
    float seam = 1. - swap;
    float fresh = step(seam, vUv.y) * step(.0001, swap);
    vec2 p = uv + vec2(0., .25 * (swap - fresh));
    vec3 c = abs(panel - fresh) < .5 ? peaks(p, w, dusk, cream) : valley(p, w, dusk, cream);
    c += vec3(.5, .7, .9) * exp(-abs(vUv.y - seam) * 70.) * 3. * swap * (1. - swap);
    gl_FragColor = vec4(c * .94, 1.);
  }
`;

const SWAP_SECONDS = 0.45;

export function thorHandheld({ surfaces: s }: Kit): Artifact {
  const object = new THREE.Group();
  // The room is warm and black shows nothing but what it reflects, so a cooler reflection keeps it black.
  const black = { specularColor: new THREE.Color("#a3bfff"), specularIntensity: 0.9 };
  const shell = s.finish(s.sheets.blast, 0.14, { color: "#17191c", roughness: 0.5, ...black });
  const grips = s.finish(s.sheets.blast, 0.2, { color: "#131416", roughness: 0.62, ...black });
  const face = new THREE.MeshPhysicalMaterial({ color: "#040506", roughness: 0.2, ...black });
  // Flat glass turns the whole window toward the camera at once, so the lid keeps only a trace of it.
  const lidFace = face.clone();
  lidFace.specularIntensity = 0.05;
  const holes = [
    ...STICKS.map(([x, y]) => circle(WELL, x, y, 64)),
    circle(11.5, ...PAD),
    circle(13.2, ...BUTTONS),
    ...KEYS.map(([x, y]) => circle(2.8, x, y, 32)),
    ...SPEAKERS.map(([x, y]) => at(roundedRect(11.5, 1.5, 0.74), x, y)),
    circle(0.5, -47, 1, 16),
  ];
  const [boot, wire] = cable();
  object.add(
    mesh(finished(lidShell()).applyMatrix4(lidPose), shell),
    mesh(finished(deckShell()).applyMatrix4(deckPose), shell),
    mesh(finished([slab(lidGlass(0.12), 1.1, 0.2).translate(0, 0, LID_FACE - 1.12)]).applyMatrix4(lidPose), lidFace),
    mesh(finished([slab(deckGlass(0.12), 1.1, 0.2, holes).translate(0, 0, -1.12)]).applyMatrix4(deckPose), face),
    mesh(finished(controls()).applyMatrix4(deckPose), grips),
    mesh(boot, grips),
    mesh(wire, s.rubber),
    mesh(finished([block(8.4, 4, 2.6, 1.2).translate(0, FRONT - 1, -6.6)]).applyMatrix4(deckPose), s.steel),
  );
  const ink = new THREE.MeshStandardMaterial({ map: legends(), transparent: true, depthWrite: false, roughness: 0.6 });
  object.add(new THREE.Mesh(mergeGeometries(print()).applyMatrix4(deckPose), ink));

  const uniforms = { time: { value: 0 }, swap: { value: 0 }, look: { value: new THREE.Vector2() } };
  const screen = (geometry: THREE.BufferGeometry, panel: number) =>
    new THREE.Mesh(
      geometry,
      new THREE.ShaderMaterial({
        uniforms: { ...uniforms, panel: { value: panel } },
        vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
        fragmentShader: pictures,
        toneMapped: false,
      }),
    );
  const picture = ({ width, height, radius, y }: Panel, z: number) => pane(at(roundedRect(width, height, radius), 0, y)).translate(0, 0, z);
  const covers = mergeGeometries([
    picture(mainScreen, LID_FACE + 0.4).applyMatrix4(lidPose),
    picture(lowerScreen, 0.4).applyMatrix4(deckPose),
  ]);
  const halos = mergeGeometries(STICKS.map(([x, y]) => new THREE.RingGeometry(5.6, 9.8, 64).translate(x, y, PIVOT + 0.3)));
  const glass = lens(s);
  glass.specularIntensity = 0.04;
  object.add(
    screen(picture(mainScreen, LID_FACE + 0.2).applyMatrix4(lidPose), 0),
    screen(picture(lowerScreen, 0.2).applyMatrix4(deckPose), 1),
    new THREE.Mesh(covers, glass),
    new THREE.Mesh(
      halos.applyMatrix4(deckPose),
      // Brightest at the foot of the stick, and gone where the wall of the well begins.
      new THREE.ShaderMaterial({
        vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
        fragmentShader: `varying vec2 vUv; void main() {
          float r = length(vUv - .5) * 2.;
          gl_FragColor = vec4(mix(vec3(.66, .97, 1.), vec3(.02, .16, .19), smoothstep(.74, 1., r)), 1.);
        }`,
        toneMapped: false,
      }),
    ),
  );

  const deck = new THREE.Group();
  deck.applyMatrix4(deckPose);
  const thumb = stick();
  const sticks = STICKS.map(([x, y]) => mesh(thumb, grips, x, y, PIVOT));
  deck.add(...sticks);
  object.add(deck);

  const lean = new THREE.Vector2();
  let swapped = false;
  let progress = 0;
  return {
    object,
    tick({ time, dt, focused, pointer }) {
      uniforms.time.value = time;
      progress = THREE.MathUtils.clamp(progress + ((swapped ? 1 : -1) * dt) / SWAP_SECONDS, 0, 1);
      uniforms.swap.value = THREE.MathUtils.smoothstep(progress, 0, 1);
      const look = uniforms.look.value;
      look.set(ease(look.x, pointer.x, 5, dt), ease(look.y, pointer.y, 5, dt));

      const x = ease(lean.x, focused ? pointer.x * 0.13 : 0, 9, dt);
      const y = ease(lean.y, focused ? pointer.y * 0.13 : 0, 9, dt);
      const moved = Math.abs(x - lean.x) + Math.abs(y - lean.y) > 1e-4;
      lean.set(x, y);
      for (const part of sticks) part.rotation.set(-y, x, 0);
      return moved;
    },
    press() {
      swapped = !swapped;
    },
  };
}
