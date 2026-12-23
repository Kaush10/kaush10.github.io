import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { block, mesh, metricUV } from "../surfaces";
import { ease, type Artifact, type Kit } from "./kit";
import { circle, lens, roundedRect, slab, turned } from "./ridu-monitor";

// Each half is built flat, as it is drawn: x right, y up, face at z = 0, hinge axis along x through the origin.
// UNIT is one pixel of that drawing.
const WIDTH = 0.26;
const UNIT = WIDTH / 596;
const LID = 355 * UNIT;
const BODY = 239 * UNIT;
const GAP = 0.0044;
const HINGE = new THREE.Vector3(0, 0.0313, -0.019);
const REST = THREE.MathUtils.degToRad(6);
const OPEN = THREE.MathUtils.degToRad(118);
const bodyPose = new THREE.Matrix4().makeRotationX(REST - Math.PI / 2).setPosition(HINGE);
const lidPose = new THREE.Matrix4().makeRotationX(REST + Math.PI / 2 - OPEN).setPosition(HINGE);

const STICKS = [
  [-233 * UNIT, 49.5 * UNIT],
  [232 * UNIT, -44.5 * UNIT],
] as const;
const PIVOT = -0.005;

type Panel = { width: number; height: number; radius: number; y: number };
const mainScreen: Panel = { width: 548 * UNIT, height: 308 * UNIT, radius: 14 * UNIT, y: 0 };
const lowerScreen: Panel = { width: 334 * UNIT, height: 187 * UNIT, radius: 12 * UNIT, y: 3 * UNIT };

/** The bezel is an even border round the picture. `grow` is negative to sit inside its cut-out. */
const border = ({ width, height, radius, y }: Panel, grow = 0) => {
  const margin = 7 * UNIT + grow;
  return roundedRect(width + margin * 2, height + margin * 2, radius + margin).map((point) => point.setY(point.y + y));
};

function halves() {
  const lid = [
    slab(roundedRect(WIDTH, LID, 38 * UNIT), 0.0042, 0.0014, [border(mainScreen)]).translate(0, 0, -0.0046),
    slab(roundedRect(WIDTH, LID, 38 * UNIT), 0.0069, 0.0025).translate(0, 0, -0.0115),
  ];
  const wells = STICKS.map(([x, y]) => circle(0.0166, x, y, 64));
  const body = [
    slab(roundedRect(WIDTH, BODY, 58 * UNIT, 32 * UNIT), 0.0058, 0.0016, [border(lowerScreen), ...wells]).translate(0, 0, -0.0062),
    slab(roundedRect(WIDTH, BODY, 58 * UNIT, 32 * UNIT), 0.0118, 0.004).translate(0, 0, -0.018),
  ];
  return [
    ...lid.map((part) => part.translate(0, GAP + LID / 2, 0).applyMatrix4(lidPose)),
    ...body.map((part) => part.translate(0, -GAP - BODY / 2, 0).applyMatrix4(bodyPose)),
  ];
}

function hinge() {
  const barrel = (from: number, to: number) => {
    const length = to - from;
    return turned([[0, 0], [0.0039, 0], [0.0045, 0.0006], [0.0045, length - 0.0006], [0.0039, length], [0, length]], 40)
      .rotateY(Math.PI / 2)
      .translate(from, 0, 0);
  };
  const lid = [barrel(-0.0785, 0.0785), block(0.15, 0.009, 0.0075, 0.0015).translate(0, 0.0045, -0.0054)];
  const body = [barrel(-0.1012, -0.0791), barrel(0.0791, 0.1012)];
  for (const side of [-1, 1]) {
    body.push(
      block(0.018, 0.009, 0.009, 0.0015).translate(side * 0.0902, -0.0045, -0.0062),
      block(0.019, 0.011, 0.0054, 0.002).translate(side * 0.1125, -GAP - 0.0008, -0.0068),
      block(0.019, 0.015, 0.0062, 0.0026).translate(side * 0.1125, -GAP + 0.0004, -0.0132),
    );
  }
  return [...lid.map((part) => part.applyMatrix4(lidPose)), ...body.map((part) => part.applyMatrix4(bodyPose))];
}

/** Everything moulded in black: bezels, wells, buttons, feet and the cable. */
function trim() {
  const lid = slab(border(mainScreen, -0.0002), 0.003, 0.0003).translate(0, GAP + LID / 2, -0.0044);
  const face = [slab(border(lowerScreen, -0.0002), 0.0046, 0.0003).translate(0, 0, -0.006)];
  for (const [x, y] of STICKS) {
    face.push(turned([[0.0164, -0.006], [0.0164, -0.0014], [0.016, -0.001], [0.0155, -0.0012], [0.0102, PIVOT], [0, PIVOT]], 64).translate(x, y, 0));
  }
  const [arm, half] = [32.5 * UNIT, 11.5 * UNIT];
  const cross = [[half, -arm], [half, -half], [arm, -half], [arm, half], [half, half], [half, arm], [-half, arm], [-half, half], [-arm, half], [-arm, -half], [-half, -half], [-half, -arm]];
  face.push(slab(cross.map(([x, y]) => new THREE.Vector2(x, y)), 0.0036, 0.0008).translate(STICKS[0][0], STICKS[1][1], -0.0014));
  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2;
    face.push(
      turned([[0.0051, -0.001], [0.0051, 0.0008], [0.0048, 0.0013], [0.0041, 0.0016], [0, 0.0018]], 40).translate(
        STICKS[1][0] + 21 * UNIT * Math.cos(angle),
        STICKS[0][1] + 21 * UNIT * Math.sin(angle),
        0,
      ),
    );
  }
  const boot = block(0.0115, 0.017, 0.0064, 0.0024).translate(0.045, 0.0115, -0.0112);

  const route = [
    [0.045, 0.0221, -0.036], [0.045, 0.0226, -0.042], [0.0465, 0.0185, -0.052], [0.053, 0.0075, -0.065], [0.066, 0.0027, -0.074],
    [0.09, 0.0023, -0.077], [0.118, 0.0022, -0.07], [0.142, 0.0022, -0.066], [0.156, 0.0022, -0.076], [0.153, 0.0022, -0.094],
    [0.132, 0.0022, -0.106], [0.09, 0.0022, -0.11], [0.03, 0.0022, -0.109], [-0.012, 0.0026, -0.107],
  ].map(([x, y, z]) => new THREE.Vector3(x, y, z));
  const cable = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(route, false, "centripetal"), 140, 0.0021, 10).toNonIndexed();
  const feet = [-1, 1].flatMap((side) => [
    metricUV(new THREE.CylinderGeometry(0.006, 0.0055, 0.004, 28).toNonIndexed().translate(side * 0.095, 0.002, 0.07)),
    block(0.03, 0.0135, 0.007, 0.002).translate(side * 0.082, 0.00675, 0.002),
  ]);
  return [
    lid.applyMatrix4(lidPose),
    ...face.map((part) => part.translate(0, -GAP - BODY / 2, 0).applyMatrix4(bodyPose)),
    boot.applyMatrix4(bodyPose),
    metricUV(cable),
    block(0.018, 0.0064, 0.0115, 0.0024).translate(-0.02, 0.0032, -0.1068),
    ...feet,
  ];
}

const plugs = () => [
  block(0.0084, 0.009, 0.0028, 0.0013).translate(0.045, 0.0005, -0.0112).applyMatrix4(bodyPose),
  block(0.009, 0.0028, 0.0084, 0.0013).translate(-0.032, 0.0032, -0.1068),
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

const onLid = (geometry: THREE.BufferGeometry, z: number) => geometry.translate(0, GAP + LID / 2, z).applyMatrix4(lidPose);
const onBody = (geometry: THREE.BufferGeometry, z: number) => geometry.translate(0, -GAP - BODY / 2, z).applyMatrix4(bodyPose);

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

const picture = /* glsl */ `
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
    vec2 px = fwidth(vUv);
    float w = .6 * px.y + .8 * px.x;
    float dusk = .5 - .5 * cos(time * .14);
    vec3 cream = mix(vec3(1., .955, .86), vec3(1., .87, .67), dusk);
    // The incoming picture wipes down from the top edge, and both slide a little with it.
    float seam = 1. - swap;
    float fresh = step(seam, vUv.y) * step(.0001, swap);
    vec2 p = vec2(vUv.x, vUv.y + .25 * (swap - fresh));
    vec3 c = abs(panel - fresh) < .5 ? peaks(p, w, dusk, cream) : valley(p, w, dusk, cream);
    c += vec3(.5, .7, .9) * exp(-abs(vUv.y - seam) * 70.) * 3. * swap * (1. - swap);
    gl_FragColor = vec4(c * .94, 1.);
  }
`;

const SWAP_SECONDS = 0.45;

export function thorHandheld({ surfaces: s }: Kit): Artifact {
  const object = new THREE.Group();
  object.add(
    mesh(mergeGeometries(halves()), s.charcoal),
    mesh(mergeGeometries(hinge()), s.graphite),
    mesh(mergeGeometries(trim()), s.rubber),
    mesh(mergeGeometries(plugs()), s.steel),
  );

  const uniforms = { time: { value: 0 }, swap: { value: 0 }, look: { value: new THREE.Vector2() } };
  const screen = (geometry: THREE.BufferGeometry, panel: number) =>
    new THREE.Mesh(
      geometry,
      new THREE.ShaderMaterial({
        uniforms: { ...uniforms, panel: { value: panel } },
        vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
        fragmentShader: picture,
        toneMapped: false,
      }),
    );
  const outline = ({ width, height, radius, y }: Panel) => roundedRect(width, height, radius).map((point) => point.setY(point.y + y));
  const covers = mergeGeometries([onLid(pane(border(mainScreen, -0.0003)), -0.0006), onBody(pane(border(lowerScreen, -0.0003)), -0.0006)]);
  const halos = mergeGeometries(
    STICKS.map(([x, y]) => onBody(new THREE.TorusGeometry(0.015, 0.0007, 8, 72).translate(x, y, 0), -0.0012)),
  );
  // Flat glass turns the whole window toward the camera at once, where the visor's dome only catches a corner.
  const glass = lens(s);
  glass.specularIntensity = 0.12;
  object.add(
    screen(onLid(pane(outline(mainScreen)), -0.001), 0),
    screen(onBody(pane(outline(lowerScreen)), -0.001), 1),
    new THREE.Mesh(covers, glass),
    new THREE.Mesh(halos, new THREE.MeshBasicMaterial({ color: "#62d9ae", toneMapped: false })),
  );

  const deck = new THREE.Group();
  deck.applyMatrix4(bodyPose);
  const stick = turned(
    [[0.0036, 0], [0.0036, 0.0055], [0.0092, 0.0062], [0.0101, 0.0069], [0.0104, 0.008], [0.0102, 0.0094], [0.0095, 0.0102], [0.0084, 0.0104], [0.0074, 0.0099], [0.0045, 0.0091], [0, 0.0088]],
    56,
  );
  const sticks = STICKS.map(([x, y]) => mesh(stick, s.rubber, x, y - GAP - BODY / 2, PIVOT));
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
