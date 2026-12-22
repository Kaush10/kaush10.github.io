import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { block, drawn, mesh, type Surfaces } from "../surfaces";
import { indicators, keys, openings, outline, PITCH, ribs, type Corner, type Glyph, type Key } from "./keyboard-layout";
import { createKeySound, thock } from "./key-sound";
import type { Artifact, Kit } from "./kit";

const { cos, sin, tan, abs, sign, hypot, PI } = Math;

// The deck is a tilted plane: 18 mm high at the front edge, 32 mm at the back.
const TILT = Math.asin(0.014 / 0.127);
const DECK = 0.025;
const PLATE = -0.0055;
const TRAVEL = 0.0034;
/** The board keeps these for navigation. A click still taps them. */
const reserved = new Set(["Escape", "Tab", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"]);

// --- Case -----------------------------------------------------------------------------------------

/** A point on an outline with its true outward normal, so rounded corners shade smoothly. */
type Rim = { x: number; z: number; nx: number; nz: number; along: number };

function rounded(corners: Corner[]): Rim[] {
  const rim: Rim[] = [];
  corners.forEach((at, i) => {
    const before = corners.at(i - 1)!;
    const after = corners[(i + 1) % corners.length];
    const into = Math.atan2(at.z - before.z, at.x - before.x);
    const out = Math.atan2(after.z - at.z, after.x - at.x);
    const bend = THREE.MathUtils.euclideanModulo(out - into + PI, 2 * PI) - PI;
    const room = 0.48 * Math.min(hypot(at.x - before.x, at.z - before.z), hypot(after.x - at.x, after.z - at.z));
    const radius = Math.min(at.radius, room / tan(abs(bend) / 2)) * sign(bend);
    const reach = radius * tan(bend / 2);
    const centre = {
      x: at.x - cos(into) * reach - sin(into) * radius,
      z: at.z - sin(into) * reach + cos(into) * radius,
    };
    const steps = Math.ceil(abs(bend) / 0.22) + 1;
    for (let step = 0; step <= steps; step++) {
      const heading = into + (bend * step) / steps;
      const [nx, nz] = [sin(heading), -cos(heading)];
      rim.push({ x: centre.x + nx * radius, z: centre.z + nz * radius, nx, nz, along: 0 });
    }
  });
  for (let i = 1; i < rim.length; i++) {
    rim[i].along = rim[i - 1].along + hypot(rim[i].x - rim[i - 1].x, rim[i].z - rim[i - 1].z);
  }
  return rim;
}

/** One edge loop of a wall: how far inside the outline, how high, and how far its normal leans up. */
type Loop = { inset: number; y: number | ((z: number) => number); lean: number };

function geometryOf(position: number[], normal: number[], uv: number[]) {
  return new THREE.BufferGeometry()
    .setAttribute("position", new THREE.Float32BufferAttribute(position, 3))
    .setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3))
    .setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
}

/** A strip between two loops. `side` is 1 for the outside of a solid and -1 for the wall of an opening. */
function wall(rim: Rim[], side: 1 | -1, upper: Loop, lower: Loop) {
  const position: number[] = [];
  const normal: number[] = [];
  const uv: number[] = [];
  const length = rim[rim.length - 1].along;
  const put = (i: number, { inset, y, lean }: Loop) => {
    const { x, z, nx, nz, along } = rim[i % rim.length];
    const at = z - side * nz * inset;
    const height = typeof y === "number" ? y : y(at);
    position.push(x - side * nx * inset, height, at);
    normal.push(side * nx * cos(lean), sin(lean), side * nz * cos(lean));
    uv.push(i === rim.length ? length : along, height - inset);
  };
  for (let i = 0; i < rim.length; i++) {
    const corners: [number, Loop][] = [[i, upper], [i + 1, upper], [i, lower], [i + 1, upper], [i + 1, lower], [i, lower]];
    if (side < 0) corners.reverse();
    corners.forEach(([index, loop]) => put(index, loop));
  }
  return geometryOf(position, normal, uv);
}

/** An eased top edge, from the deck down to the full outline. */
function easedEdge(rim: Rim[], side: 1 | -1, radius: number) {
  const loop = (step: number): Loop => {
    const lean = (PI / 2) * (1 - step / 4);
    return { inset: radius * (1 - cos(lean)), y: -radius * (1 - sin(lean)), lean };
  };
  return [0, 1, 2, 3].map((step) => wall(rim, side, loop(step), loop(step + 1)));
}

/** A flat face at height `y`, grown or shrunk from its outline, with openings. */
function face(rim: Rim[], inset: number, y: number, holes: Rim[][] = [], holeInset = 0) {
  const flat = [
    rim.map((p) => new THREE.Vector2(p.x - p.nx * inset, p.z - p.nz * inset)),
    ...holes.map((hole) => hole.map((p) => new THREE.Vector2(p.x + p.nx * holeInset, p.z + p.nz * holeInset))),
  ];
  const [outside, ...inside] = flat;
  const points = flat.flat();
  const position: number[] = [];
  const normal: number[] = [];
  const uv: number[] = [];
  for (const triangle of THREE.ShapeUtils.triangulateShape(outside, inside)) {
    const [a, b, c] = triangle.map((index) => points[index]);
    const up = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x) < 0;
    for (const p of up ? [a, b, c] : [a, c, b]) {
      position.push(p.x, y, p.y);
      normal.push(0, 1, 0);
      uv.push(p.x, p.y);
    }
  }
  return geometryOf(position, normal, uv);
}

function shell() {
  const rim = rounded(outline);
  const holes = openings.map(rounded);
  const lamps = indicators.map(({ x, z }) =>
    rounded([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => ({ x: x + i * 0.0009, z: z + j * 0.0009, radius: 0.0009 }))),
  );
  const [edge, lip] = [0.0009, 0.0004];
  /** The underside follows the desk, 2 mm above it. */
  const desk = (above: number) => (z: number) => (z * sin(TILT) - DECK + 0.002 + above) / cos(TILT);
  const side = (y: Loop["y"], inset = 0, lean = 0): Loop => ({ y, inset, lean });
  const metal = [
    face(rim, edge, 0, [...holes, ...lamps], lip),
    ...easedEdge(rim, 1, edge),
    wall(rim, 1, side(-edge), side(-0.0084)),
    // The seam where the top frame meets the tray.
    wall(rim, 1, side(-0.0084, 0, -0.8), side(-0.0088, 0.0005, -0.8)),
    wall(rim, 1, side(-0.0088, 0.0005, 0.8), side(-0.0092, 0, 0.8)),
    wall(rim, 1, side(-0.0092), side(desk(0.001))),
    wall(rim, 1, side(desk(0.001), 0, -0.8), side(desk(0), 0.001, -0.8)),
    ...[...holes, ...lamps].flatMap((hole) => [
      ...easedEdge(hole, -1, lip),
      wall(hole, -1, side(-lip), side(PLATE - 0.0005)),
    ]),
    ...ribs.map(({ x, z, turn }) => block(0.0014, 0.0085, 0.0135, 0.0007, 2).rotateY(turn).translate(x, -0.00175, z)),
  ];
  return {
    metal: mergeGeometries(metal),
    plate: mergeGeometries([
      ...holes.map((hole) => face(hole, -0.0003, PLATE)),
      ...lamps.map((hole) => face(hole, -0.0003, -0.0016)),
    ]),
  };
}

// --- Keycaps --------------------------------------------------------------------------------------

/** Cherry profile by row: height of the dish centre, and how far the top leans towards the typist. */
const profile = [
  { height: 0.0102, lean: 0.12 },
  { height: 0.0086, lean: 0.07 },
  { height: 0.0076, lean: 0.01 },
  { height: 0.0076, lean: -0.09 },
  { height: 0.0074, lean: -0.08 },
];
const GAP = 0.0009;
const TAPER = 0.0064;
const FACE = { depth: 0.0136, z: -0.00125 };
const faceWidth = (key: Key) => key.width * PITCH - GAP - TAPER;

/** Sculpted cap standing on y = 0. `uv` unfolds it in metres, `uv1` finds its place on the legend sheet. */
function keycap(key: Key, cell: { x: number; y: number }) {
  const { height, lean } = profile[key.row];
  const base = { x: (key.width * PITCH - GAP) / 2, z: (PITCH - GAP) / 2 };
  const top = { x: faceWidth(key) / 2, z: FACE.depth / 2 };
  const crown = (x: number, z: number) => {
    const across = Math.min(1, abs(x) / top.x);
    const deep = (z - FACE.z) / top.z;
    const dish = key.legend.kind === "blank" ? -0.0012 * deep * deep : 0.0009 * across * across;
    return height - (z - FACE.z) * lean + dish;
  };

  // Directions round the cap: five per corner, plus points along the edges for the dish to bend.
  const round: { cx: number; cz: number; nx: number; nz: number }[] = [];
  const signs = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
  signs.forEach(([sx, sz], q) => {
    for (let i = 0; i <= 4; i++) {
      const angle = ((q + i / 4) * PI) / 2;
      round.push({ cx: sx, cz: sz, nx: cos(angle), nz: sin(angle) });
    }
    const [tx, tz] = signs[(q + 1) % 4];
    const cuts = q % 2 ? 2 : 6;
    for (let i = 1; i < cuts; i++) {
      const t = i / cuts;
      round.push({ cx: sx + (tx - sx) * t, cz: sz + (tz - sz) * t, nx: cos(((q + 1) * PI) / 2), nz: sin(((q + 1) * PI) / 2) });
    }
  });

  const position: number[] = [];
  const uv: number[] = [];
  const uv1: number[] = [];
  const put = (x: number, y: number, z: number, u: number, v: number) => {
    position.push(x, y, z);
    uv.push(u + key.x, v + key.z);
    const inside = (value: number, half: number) => THREE.MathUtils.clamp(value, 0.0007 - half, half - 0.0007) + half;
    uv1.push((cell.x + inside(x, top.x) * INK) / SHEET, 1 - (cell.y + inside(z - FACE.z, top.z) * INK) / SHEET);
  };
  /** `grow` widens the top face, `drop` is the distance below the crown, `scale` shrinks it to the middle. */
  const loop = (grow: number, drop: number, scale = 1) => {
    const radius = 0.0022 + grow;
    for (const { cx, cz, nx, nz } of round) {
      const x = (cx * (top.x + grow - radius) + nx * radius) * scale;
      const z = (cz * (top.z + grow - radius) + nz * radius) * scale + FACE.z;
      put(x, crown(x, z) - drop, z, x + nx * drop, z + nz * drop);
    }
  };
  for (const { cx, cz, nx, nz } of round) {
    const x = cx * (base.x - 0.0009) + nx * 0.0009;
    const z = cz * (base.z - 0.0009) + nz * 0.0009;
    put(x, 0, z, x + nx * height, z + nz * height);
  }
  loop(0.00016, 0.0005);
  loop(0.00005, 0.00021);
  loop(-0.00014, 0.00005);
  loop(-0.00042, 0);
  loop(-0.00042, 0, 0.72);
  loop(-0.00042, 0, 0.36);
  put(0, crown(0, FACE.z), FACE.z, 0, FACE.z);

  const index: number[] = [];
  const count = round.length;
  const last = position.length / 3 - 1;
  for (let ring = 0; ring < 7; ring++) {
    for (let i = 0; i < count; i++) {
      const [a, b] = [ring * count + i, ring * count + ((i + 1) % count)];
      if (ring === 6) index.push(a, last, b);
      else index.push(a, a + count, b, b, a + count, b + count);
    }
  }
  const geometry = new THREE.BufferGeometry()
    .setAttribute("position", new THREE.Float32BufferAttribute(position, 3))
    .setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2))
    .setAttribute("uv1", new THREE.Float32BufferAttribute(uv1, 2))
    .setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

// --- Legends --------------------------------------------------------------------------------------

const SHEET = 2048;
/** Sheet pixels per metre of keycap. */
const INK = 15000;

/** Lay every cap face out on one square sheet, light caps first. */
function pack() {
  const cells = new Map<Key, { x: number; y: number }>();
  const shelf = Math.ceil(FACE.depth * INK);
  let [x, y] = [0, 0];
  let darkFrom = 0;
  for (const dark of [false, true]) {
    if (dark) [x, y, darkFrom] = [0, y + shelf, y + shelf];
    for (const key of keys.filter((each) => each.dark === dark)) {
      const width = Math.ceil(faceWidth(key) * INK);
      if (x + width > SHEET) [x, y] = [0, y + shelf];
      cells.set(key, { x, y });
      x += width;
    }
  }
  return { cells, darkFrom };
}

/** Millimetres from the top left of the cap face. */
const glyphs: Record<Glyph, (ctx: CanvasRenderingContext2D) => void> = {
  back: (ctx) => arrow(ctx, 8.2, 5.4, 2.4, 5.4),
  left: (ctx) => arrow(ctx, 7.8, 5.6, 2.2, 5.6),
  right: (ctx) => arrow(ctx, 3, 5.6, 8.6, 5.6),
  up: (ctx) => arrow(ctx, 4, 7.4, 4, 2.2),
  down: (ctx) => arrow(ctx, 4, 2.2, 4, 7.4),
  enter: (ctx) => {
    ctx.beginPath();
    ctx.moveTo(15.6, 4.2);
    ctx.lineTo(15.6, 6.6);
    ctx.stroke();
    arrow(ctx, 15.6, 6.6, 2.6, 6.6);
  },
  tab: (ctx) => {
    arrow(ctx, 8.4, 4.2, 2.6, 4.2);
    arrow(ctx, 2.2, 8.9, 8, 8.9);
    ctx.beginPath();
    ctx.moveTo(2.2, 3);
    ctx.lineTo(2.2, 5.4);
    ctx.moveTo(8.4, 7.7);
    ctx.lineTo(8.4, 10.1);
    ctx.stroke();
  },
  shift: (ctx) => hollowArrow(ctx, 3.2, 1),
  caps: (ctx) => hollowArrow(ctx, 8.2, -1),
};

function arrow(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number) {
  const back = Math.atan2(y0 - y1, x0 - x1);
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.moveTo(x1 + 1.7 * cos(back - 0.6), y1 + 1.7 * sin(back - 0.6));
  ctx.lineTo(x1, y1);
  ctx.lineTo(x1 + 1.7 * cos(back + 0.6), y1 + 1.7 * sin(back + 0.6));
  ctx.stroke();
}

function hollowArrow(ctx: CanvasRenderingContext2D, tip: number, way: 1 | -1) {
  ctx.beginPath();
  for (const [x, y] of [[4.8, 0], [7.3, 2.5], [6, 2.5], [6, 5], [3.6, 5], [3.6, 2.5], [2.3, 2.5]]) ctx.lineTo(x, tip + way * y);
  ctx.closePath();
  ctx.stroke();
}

function text(ctx: CanvasRenderingContext2D, value: string, size: number, x: number, baseline: number, mirrored: boolean) {
  ctx.save();
  ctx.font = `600 ${size}px "Helvetica Neue", Helvetica, Arial, sans-serif`;
  ctx.translate(x, baseline);
  if (mirrored) {
    ctx.translate(ctx.measureText(value).width, 0);
    ctx.scale(-1, 1);
  }
  ctx.fillText(value, 0, 0);
  // A hairline with round joins softens the corners, the way moulded legends do.
  ctx.lineWidth = size * 0.04;
  ctx.strokeText(value, 0, 0);
  ctx.restore();
}

/** Caps and legends share one sheet, so the legends are part of the plastic and move with it. */
function legendSheet({ ivory, charcoal }: Surfaces, { cells, darkFrom }: ReturnType<typeof pack>) {
  const light = `#${ivory.color.getHexString()}`;
  const dark = `#${charcoal.color.getHexString()}`;
  return drawn(SHEET, SHEET, (ctx) => {
    ctx.fillStyle = light;
    ctx.fillRect(0, 0, SHEET, darkFrom);
    ctx.fillStyle = dark;
    ctx.fillRect(0, darkFrom, SHEET, SHEET - darkFrom);
    ctx.lineCap = ctx.lineJoin = "round";
    for (const [key, cell] of cells) {
      ctx.save();
      ctx.translate(cell.x, cell.y);
      ctx.scale(INK / 1000, INK / 1000);
      ctx.fillStyle = ctx.strokeStyle = key.dark ? light : dark;
      ctx.lineWidth = 0.46;
      const { legend } = key;
      // The light caps of this set carry mirror-image legends. The dark ones read normally.
      if (legend.kind === "letter") text(ctx, legend.text, 5.2, 1.9, 5.5, true);
      if (legend.kind === "pair") {
        text(ctx, legend.upper, 3.9, 2.1, 5.1, true);
        text(ctx, legend.lower, 3.9, 2.1, 10.6, true);
      }
      if (legend.kind === "word") text(ctx, legend.text, 3, 1.7, 7.2, false);
      if (legend.kind === "glyph") glyphs[legend.glyph](ctx);
      ctx.restore();
    }
  });
}

function capMesh(s: Surfaces) {
  const sheet = pack();
  const material = s.ivory.clone();
  material.color.setScalar(0.96);
  material.map = legendSheet(s, sheet);
  material.map.channel = 1;
  const shapes = keys.map((key) => keycap(key, sheet.cells.get(key)!));
  const total = (count: (shape: THREE.BufferGeometry) => number) => shapes.reduce((sum, shape) => sum + count(shape), 0);
  const caps = new THREE.BatchedMesh(
    keys.length,
    total((shape) => shape.getAttribute("position").count),
    total((shape) => shape.getIndex()!.count),
    material,
  );
  // The board is always seen whole, so per-key culling and sorting would only cost time.
  caps.perObjectFrustumCulled = caps.sortObjects = false;
  caps.castShadow = caps.receiveShadow = true;
  shapes.forEach((shape) => {
    caps.addInstance(caps.addGeometry(shape));
    shape.dispose();
  });
  return caps;
}

// --- Desk-level parts -----------------------------------------------------------------------------

/** Feet, the cable and its plug. The cable leaves the back edge and rests on the desk to the left. */
function loose() {
  const port = new THREE.Vector3(-0.112, 0.0155, -0.0605);
  const R = 0.0018;
  const rest = R + 0.0003;
  const path = new THREE.CatmullRomCurve3(
    [
      [port.x, port.y, port.z - 0.016],
      [port.x - 0.0005, 0.0125, port.z - 0.028],
      [port.x - 0.006, 0.0045, port.z - 0.046],
      [port.x - 0.022, rest, port.z - 0.066],
      [port.x - 0.055, rest, port.z - 0.081],
      [port.x - 0.1, rest, port.z - 0.08],
      [port.x - 0.148, rest, port.z - 0.064],
      [port.x - 0.192, 0.0027, port.z - 0.044],
      [port.x - 0.214, 0.0034, port.z - 0.036],
    ].map(([x, y, z]) => new THREE.Vector3(x, y, z)),
    false,
    "centripetal",
  );
  const cable = new THREE.TubeGeometry(path, 90, R, 10).toNonIndexed();
  const uv = cable.getAttribute("uv");
  const length = path.getLength();
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * length, uv.getY(i) * 2 * PI * R);
  const end = path.getPoint(1);
  const heading = path.getTangent(1);
  const turn = Math.atan2(-heading.z, heading.x);
  const plug = (part: THREE.BufferGeometry, along: number) =>
    part.rotateY(turn).translate(end.x + heading.x * along, 0.0034, end.z + heading.z * along);
  return {
    rubber: mergeGeometries([
      cable,
      block(0.0108, 0.0062, 0.019, 0.0028).translate(port.x, port.y, port.z - 0.0075),
      plug(block(0.02, 0.0062, 0.0108, 0.0028), 0.009),
      ...[[-0.165, 0.05], [0.158, 0.05], [-0.165, -0.048], [0.158, -0.048]].map(([x, z]) =>
        block(0.022, 0.004, 0.009, 0.0015, 2).translate(x, 0.002, z),
      ),
    ]),
    steel: plug(block(0.0068, 0.0025, 0.0083, 0.0012), 0.0218),
  };
}

// --- Artifact -------------------------------------------------------------------------------------

type Motion = { held: boolean; /** Seconds a tap still keeps the key down. */ hold: number; down: boolean; depth: number; speed: number };

export function keyboard({ surfaces: s }: Kit): Artifact {
  const object = new THREE.Group();
  const deck = new THREE.Group();
  deck.position.y = DECK;
  deck.rotation.x = TILT;
  const { metal, plate } = shell();
  const caps = capMesh(s);
  deck.add(mesh(metal, s.aluminium), mesh(plate, s.graphite), caps);
  const { rubber, steel } = loose();
  object.add(deck, mesh(rubber, s.rubber), mesh(steel, s.steel));

  const sound = createKeySound();
  const state: Motion[] = keys.map(() => ({ held: false, hold: 0, down: false, depth: 0, speed: 0 }));
  const matrix = new THREE.Matrix4();
  const point = new THREE.Vector3();

  function pose(index: number) {
    const { x, z, turn } = keys[index];
    matrix.makeRotationY(turn).setPosition(x, -0.0004 - state[index].depth * TRAVEL, z);
    caps.setMatrixAt(index, matrix);
  }
  keys.forEach((_, index) => pose(index));

  function voice(index: number, down: boolean) {
    const { width, x } = keys[index];
    sound.strike(thock(width, x / 0.19, down, Math.random));
  }

  function release() {
    for (const key of state) key.held = false;
  }

  /** Move one key by a frame. Returns true while it has somewhere to go. */
  function advance(key: Motion, dt: number) {
    if (!key.down && key.depth === 0 && key.speed === 0) return false;
    const goal = key.down ? 1 : 0;
    if (dt === Infinity) {
      const moved = key.depth !== goal;
      key.depth = goal;
      key.speed = 0;
      return moved;
    }
    if (key.down) {
      if (key.depth === 1) return false;
      key.depth = 1 - (1 - key.depth) * Math.exp(-150 * dt);
      if (key.depth > 0.995) key.depth = 1;
      key.speed = 0;
      return true;
    }
    // The return is an underdamped spring, solved exactly so that a slow frame cannot blow it up.
    const [damping, rate] = [52, 78];
    const kick = (key.speed + damping * key.depth) / rate;
    const fade = Math.exp(-damping * dt);
    const [c, k] = [cos(rate * dt), sin(rate * dt)];
    const from = key.depth;
    key.depth = fade * (from * c + kick * k);
    key.speed = fade * rate * (kick * c - from * k) - damping * key.depth;
    if (abs(key.depth) < 0.004 && abs(key.speed) < 0.4) key.depth = key.speed = 0;
    return true;
  }

  return {
    object,
    tick({ dt, focused }) {
      // A key released in another window never reports it.
      if (!focused || !document.hasFocus()) release();
      let moving = false;
      let lifted = "";
      for (let i = 0; i < state.length; i++) {
        const key = state[i];
        if (key.down) {
          // A tap has no length under reduced motion, so it keeps only its first sound.
          const instant = dt === Infinity && key.hold > 0;
          key.hold -= dt;
          if (!key.held && key.hold <= 0) {
            key.down = false;
            if (!instant && keys[i].code !== lifted) voice(i, false);
            lifted = keys[i].code;
          }
        }
        if (!advance(key, dt)) continue;
        pose(i);
        moving = true;
      }
      return moving;
    },
    key(code, down) {
      if (reserved.has(code)) return false;
      // macOS drops the key-up of anything held together with Command.
      if (!down && code.startsWith("Meta")) release();
      let first = true;
      keys.forEach((each, index) => {
        if (each.code !== code) return;
        const key = state[index];
        if (down && !key.held) {
          if (first) voice(index, true);
          Object.assign(key, { down: true, hold: 0.045 });
        }
        key.held = down;
        first = false;
      });
      return !first;
    },
    press(hit) {
      let index = hit.object === caps ? hit.batchId : undefined;
      if (index === undefined) {
        deck.worldToLocal(point.copy(hit.point));
        const reach = ({ x, z, width }: Key) => hypot(Math.max(0, abs(point.x - x) - ((width - 1) * PITCH) / 2), point.z - z);
        index = keys.reduce((best, key, i) => (reach(key) < reach(keys[best]) ? i : best), 0);
      }
      Object.assign(state[index], { down: true, hold: 0.07 });
      voice(index, true);
    },
    dispose() {
      sound.dispose();
      caps.dispose();
    },
  };
}
