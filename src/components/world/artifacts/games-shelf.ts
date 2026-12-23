import * as THREE from "three";
import { mergeGeometries, toCreasedNormals } from "three/addons/utils/BufferGeometryUtils.js";
import games from "@/content/games.json";
import { block, drawn, mesh, metricUV, type Surfaces } from "../surfaces";
import type { Artifact, Kit } from "./kit";

type Game = (typeof games)[number];

const BOARD = { width: 0.66, height: 0.022, depth: 0.16 };
const TOP = BOARD.height / 2;
const CASE = { width: 0.135, height: 0.19, depth: 0.014 };
/** The printed sheet: the front, then the spine beside it, in millimetres. */
const PRINT = { front: 129, spine: 10, height: 184 };
const DOTS_PER_MM = 8;
const GROUND = "#191614";
/** Cases lean back until the top edge meets the wall. */
const LEAN = 0.17;
const SPOTS = [
  { x: -0.238, turn: -0.12 },
  { x: -0.088, turn: 0.05 },
  { x: 0.058, turn: -0.03 },
];

const smooth = (t: number) => t * t * (3 - 2 * t);
const solid = (geometry: THREE.BufferGeometry) => metricUV(geometry.toNonIndexed());
const rod = (radius: number, length: number, segments = 28) =>
  solid(new THREE.CylinderGeometry(radius, radius, length, segments));

/** One letter in one ink, its tone built by cutting a screen out of it. */
function letter(glyph: string, ink: string, height: number, screen?: (ctx: CanvasRenderingContext2D, size: number) => void) {
  const canvas = document.createElement("canvas");
  const size = (canvas.width = canvas.height = Math.ceil(height * 1.3));
  const ctx = canvas.getContext("2d")!;
  ctx.font = `900 ${height * 1.39}px "Arial Black", "Helvetica Neue", Arial, sans-serif`;
  ctx.textAlign = "center";
  ctx.lineJoin = "miter";
  // A border of bare ground separates this letter from the one behind it.
  ctx.strokeStyle = GROUND;
  ctx.lineWidth = height * 0.075;
  const baseline = size / 2 + height / 2;
  ctx.strokeText(glyph, size / 2, baseline);
  ctx.fillStyle = ink;
  ctx.fillText(glyph, size / 2, baseline);
  // Only paint where the letter already is, so the cuts never spill on the letter behind.
  ctx.globalCompositeOperation = "source-atop";
  ctx.fillStyle = GROUND;
  screen?.(ctx, size);
  return canvas;
}

/** A 45 degree dot screen that opens up towards the top. */
function halftone(ctx: CanvasRenderingContext2D, size: number) {
  const pitch = size / 46;
  for (let row = 0; row * pitch < size; row++) {
    for (let x = row % 2 ? pitch : 0; x < size; x += pitch * 2) {
      ctx.beginPath();
      ctx.arc(x, row * pitch, pitch * (0.9 - (0.75 * row * pitch) / size), 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/** Horizontal bars that thin out towards the bottom. */
function lines(ctx: CanvasRenderingContext2D, size: number) {
  const pitch = size / 26;
  for (let y = 0; y < size; y += pitch) ctx.fillRect(0, y, size, pitch * (0.78 - (0.72 * y) / size));
}

/** One ink on warm black: the mark steps across the front in three tones and runs off the sheet. */
function sheet(game: Game) {
  const front = PRINT.front * DOTS_PER_MM;
  const spine = PRINT.spine * DOTS_PER_MM;
  const height = PRINT.height * DOTS_PER_MM;
  return drawn(front + spine, height, (ctx) => {
    ctx.fillStyle = GROUND;
    ctx.fillRect(0, 0, front + spine, height);

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, front, height);
    ctx.clip();
    const glyphs = [...game.mark];
    const tones = [halftone, lines, undefined];
    glyphs.forEach((glyph, i) => {
      const art = letter(glyph, game.ink, height * 0.5, tones[i + tones.length - glyphs.length]);
      const step = i / Math.max(1, glyphs.length - 1);
      ctx.drawImage(art, front * (0.13 + step * 0.76) - art.width / 2, height * (0.49 + step * 0.36) - art.height / 2);
    });
    ctx.fillStyle = game.ink;
    const margin = 56;
    ctx.fillRect(margin, height * 0.215, front - margin * 2, 5);
    const words = game.title.split(" ");
    const size = Math.min(84, 250 / words.length);
    ctx.font = `700 ${size}px "Helvetica Neue", Helvetica, Arial, sans-serif`;
    words.forEach((word, i) => ctx.fillText(word, margin - 4, margin + size * (0.76 + i * 0.98), front * 0.62));
    ctx.textAlign = "right";
    ctx.font = `700 40px "Helvetica Neue", Helvetica, Arial, sans-serif`;
    ctx.fillText(game.platform, front - margin, margin + 30);
    ctx.restore();

    ctx.save();
    ctx.translate(front + spine / 2, 56);
    ctx.rotate(Math.PI / 2);
    ctx.fillStyle = game.ink;
    ctx.textBaseline = "middle";
    ctx.font = `700 42px "Helvetica Neue", Helvetica, Arial, sans-serif`;
    ctx.fillText(game.title, 0, 2, height * 0.7);
    ctx.textAlign = "right";
    ctx.fillText(game.mark, height - 112, 2);
    ctx.restore();
  });
}

/** A plane showing part of a sheet, `from` to `to` across its width. */
function panel(width: number, height: number, from: number, to: number) {
  const plane = new THREE.PlaneGeometry(width, height);
  const uv = plane.getAttribute("uv");
  for (let i = 0; i < uv.count; i++) uv.setX(i, from + (to - from) * uv.getX(i));
  return plane;
}

/** A tinted keep case: coloured shell, printed sheet, clear sleeve over it. */
function keepCase(game: Game, s: Surfaces) {
  const ink = new THREE.Color(game.ink);
  const shell = new THREE.MeshPhysicalMaterial({
    color: ink,
    // Light that has travelled through the plastic comes out of its edges.
    emissive: ink,
    emissiveIntensity: 0.07,
    roughness: 0.3,
    transparent: true,
    opacity: 0.86,
    clearcoat: 0.5,
    clearcoatRoughness: 0.2,
  });
  const split = PRINT.front / (PRINT.front + PRINT.spine);
  const front = panel(PRINT.front / 1000, PRINT.height / 1000, 0, split).translate(0, 0, CASE.depth / 2 + 0.0004);
  const spine = panel(PRINT.spine / 1000, PRINT.height / 1000, split, 1)
    .rotateY(-Math.PI / 2)
    .translate(-CASE.width / 2 - 0.0004, 0, 0);
  const print = new THREE.Mesh(
    mergeGeometries([front, spine]),
    new THREE.MeshStandardMaterial({ map: sheet(game), roughness: 0.66 }),
  );
  print.receiveShadow = true;
  const sleeve = new THREE.Mesh(
    mergeGeometries([
      new THREE.PlaneGeometry(0.1325, 0.1875).translate(0, 0, CASE.depth / 2 + 0.0009),
      new THREE.PlaneGeometry(0.0115, 0.1875).rotateY(-Math.PI / 2).translate(-CASE.width / 2 - 0.0009, 0, 0),
    ]),
    s.glass,
  );
  sleeve.renderOrder = 1;
  return [mesh(block(CASE.width, CASE.height, CASE.depth, 0.0022), shell), print, sleeve];
}

/** A reserved place: a cloth-bound case with a paper plate tipped on, carrying only the mark. */
function clothCase(game: Game, s: Surfaces) {
  const cloth = s.finish(s.sheets.linen, 0.6, {
    color: new THREE.Color(game.ink).lerp(new THREE.Color("#8b7c68"), 0.42),
    roughness: 1,
  });
  const { width, height, depth } = CASE;
  const board = 0.0026;
  const cover = mergeGeometries([
    block(width, height, board, 0.0011, 2).translate(0, 0, depth / 2 - board / 2),
    block(width, height, board, 0.0011, 2).translate(0, 0, board / 2 - depth / 2),
    block(0.003, height - 0.001, depth - 0.001, 0.0011, 2).translate(0.0011 - width / 2, 0, 0),
    block(width - 0.004, height - 0.005, depth - board * 2 + 0.0006, 0.0004, 1),
  ]);
  const plate = new THREE.Mesh(
    new THREE.PlaneGeometry(0.056, 0.074),
    new THREE.MeshStandardMaterial({
      map: drawn(448, 592, (ctx) => {
        ctx.fillStyle = "#ece2cc";
        ctx.fillRect(0, 0, 448, 592);
        ctx.fillStyle = ctx.strokeStyle = "#2a2521";
        ctx.lineWidth = 3;
        ctx.strokeRect(22, 22, 404, 548);
        ctx.textAlign = "center";
        ctx.font = `700 250px "Helvetica Neue", Helvetica, Arial, sans-serif`;
        ctx.fillText(game.mark, 224, 385, 340);
      }),
      roughness: 0.95,
    }),
  );
  plate.position.set(0, 0.028, depth / 2 + 0.0004);
  plate.receiveShadow = true;
  return [mesh(cover, cloth), plate];
}

/** A two-stick pad: two round grips joined by a bar, lying on its back, outline centred on x and y. */
function gamepad() {
  const grip = { x: 0.042, radius: 0.03 };
  const waist = Math.asin(0.7);
  const outline = new THREE.Shape();
  outline.absarc(grip.x, 0, grip.radius, waist - Math.PI, Math.PI - waist);
  outline.absarc(-grip.x, 0, grip.radius, waist, Math.PI * 2 - waist);
  outline.closePath();
  const bevel = { bevelThickness: 0.0075, bevelSize: 0.006, bevelSegments: 5 };
  const slab = new THREE.ExtrudeGeometry(outline, { depth: 0.011, curveSegments: 40, ...bevel });
  const facing = slab.getAttribute("normal").clone();
  // Smoothing welds points closer than a hundredth of a unit, so it has to run in millimetres.
  const rounded = toCreasedNormals(slab.scale(1000, 1000, 1000), 0.6).scale(0.001, 0.001, 0.001);
  // Keep the two large faces flat, or the rounding smears across their long triangles.
  const normal = rounded.getAttribute("normal");
  for (let i = 0; i < facing.count; i++) {
    if (Math.abs(facing.getZ(i)) > 0.999) normal.setXYZ(i, 0, 0, facing.getZ(i));
  }
  const body = metricUV(rounded).translate(0, 0, 0.0075);

  const face = 0.026;
  const standing = (geometry: THREE.BufferGeometry, x: number, y: number, z: number) =>
    geometry.rotateX(Math.PI / 2).translate(x, y, face + z);
  const parts = [
    // Shoulder buttons, half sunk behind the grips
    block(0.036, 0.013, 0.0115, 0.004).translate(-0.04, 0.0332, 0.0125),
    block(0.036, 0.013, 0.0115, 0.004).translate(0.04, 0.0332, 0.0125),
    // Direction pad on its dish
    standing(rod(0.0172, 0.0016, 48), -0.044, 0.004, 0),
    block(0.0258, 0.0082, 0.0056, 0.0011, 2).translate(-0.044, 0.004, face + 0.0018),
    block(0.0082, 0.0258, 0.0056, 0.0011, 2).translate(-0.044, 0.004, face + 0.0016),
    // Menu pills
    block(0.0075, 0.0028, 0.0024, 0.0012, 2).translate(-0.0085, 0.0125, face + 0.0002),
    block(0.0075, 0.0028, 0.0024, 0.0012, 2).translate(0.0085, 0.0125, face + 0.0002),
  ];
  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2;
    const button = new THREE.LatheGeometry(
      [[0, -0.001], [0.0049, -0.001], [0.0049, 0.0026], [0.0043, 0.0034], [0, 0.0037]].map(([x, y]) => new THREE.Vector2(x, y)),
      28,
    );
    parts.push(standing(solid(button), 0.044 + Math.cos(angle) * 0.0112, 0.004 + Math.sin(angle) * 0.0112, 0));
  }
  for (const x of [-0.0145, 0.0145]) {
    // Dished cap on a stem, in a low collar
    const cap = new THREE.LatheGeometry(
      [[0.0036, 0], [0.0036, 0.0062], [0.0078, 0.0074], [0.0086, 0.0086], [0.0084, 0.0102], [0.0074, 0.0106], [0.0056, 0.0098], [0, 0.0092]]
        .map(([r, y]) => new THREE.Vector2(r, y)),
      36,
    );
    parts.push(
      standing(solid(cap), x, -0.0125, 0),
      solid(new THREE.TorusGeometry(0.0094, 0.0013, 10, 40)).translate(x, -0.0125, face),
    );
  }
  return { body, parts: mergeGeometries(parts) };
}

export function gamesShelf({ surfaces: s }: Kit): Artifact {
  const object = new THREE.Group();
  const { width, height, depth } = BOARD;
  object.add(
    mesh(
      mergeGeometries([
        block(width, height, depth).translate(0, 0, depth / 2 + 0.0005),
        block(width - 0.001, 0.012, 0.007, 0.002).translate(0, TOP + 0.005, depth - 0.0035),
      ]),
      s.walnut,
    ),
  );

  const rest = new THREE.Matrix4()
    .makeTranslation(0.228, 0.0215, 0.07)
    .multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-0.32, -0.16, 0, "YXZ")));
  const brass: THREE.BufferGeometry[] = [];
  for (const x of [-0.21, 0.21]) {
    const under = -height / 2;
    const curve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(x, under - 0.062, 0.0035),
      new THREE.Vector3(x, under - 0.02, 0.02),
      new THREE.Vector3(x, under - 0.0028, 0.118),
    );
    brass.push(
      block(0.012, 0.07, 0.003, 0.0008, 2).translate(x, under - 0.035, 0.002),
      block(0.012, 0.003, 0.127, 0.0008, 2).translate(x, under - 0.0015, 0.067),
      solid(new THREE.TubeGeometry(curve, 28, 0.0022, 12)),
    );
  }
  // Stand: a foot on the shelf, and two hooks that hold the pad by its grips
  brass.push(block(0.1, 0.003, 0.05, 0.001, 2).rotateY(-0.16).translate(0.228, TOP + 0.0014, 0.075));
  for (const x of [-0.042, 0.042]) {
    brass.push(
      block(0.006, 0.054, 0.0024, 0.0008, 2).translate(x, 0.0185, -0.0014).applyMatrix4(rest),
      block(0.006, 0.0024, 0.0322, 0.0008, 2).translate(x, -0.0014, 0.0135).applyMatrix4(rest),
      block(0.006, 0.009, 0.0024, 0.0008, 2).translate(x, 0.0019, 0.0284).applyMatrix4(rest),
    );
  }
  object.add(mesh(mergeGeometries(brass), s.brass));

  const pad = new THREE.Group();
  pad.applyMatrix4(rest);
  const { body, parts } = gamepad();
  pad.add(mesh(body, s.ivory, 0, 0.0362, 0), mesh(parts, s.charcoal, 0, 0.0362, 0));
  object.add(pad);

  const cases = games.slice(0, SPOTS.length).map((game, i) => {
    const { x, turn } = SPOTS[i];
    const group = new THREE.Group();
    group.rotation.order = "YXZ";
    group.userData.moves = true;
    // Turn and lean about the bottom back edge, where the case stands.
    for (const part of game.title ? keepCase(game, s) : clothCase(game, s)) {
      part.position.y += CASE.height / 2;
      part.position.z += CASE.depth / 2;
      group.add(part);
    }
    object.add(group);
    const back = Math.sin(LEAN) * CASE.height + Math.sin(Math.abs(turn)) * (CASE.width / 2) + 0.0015;
    return { group, x, turn, back, out: 0 };
  });
  const place = ({ group, x, turn, back, out }: (typeof cases)[number]) => {
    const t = smooth(out);
    group.position.set(x, TOP + 0.0003 + 0.008 * t, back + (0.092 - back) * t);
    group.rotation.set(-LEAN + (LEAN - 0.05) * t, turn + (-0.26 - turn) * t, 0);
  };
  cases.forEach(place);

  let picked: THREE.Group | null = null;
  return {
    object,
    press(hit) {
      const found = cases.find(({ group }) => group === hit.object.parent);
      picked = found && found.group !== picked ? found.group : null;
    },
    tick({ dt, focused }) {
      if (!focused) picked = null;
      let moving = false;
      for (const item of cases) {
        const step = dt / 0.6;
        const next = item.group === picked ? Math.min(1, item.out + step) : Math.max(0, item.out - step);
        if (next === item.out) continue;
        item.out = next;
        place(item);
        moving = true;
      }
      return moving;
    },
  };
}
