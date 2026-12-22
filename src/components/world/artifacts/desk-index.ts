import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { artifacts } from "../plaques";
import { block, drawn, mesh, metricUV, type Surfaces } from "../surfaces";
import type { Artifact, Kit } from "./kit";

type Link = (typeof artifacts.deskIndex.links)[number];

const { links, title } = artifacts.deskIndex;

const TRAY = { x: -0.022, width: 0.316, depth: 0.2, height: 0.075, front: 0.05, wall: 0.009 };
const FLOOR = 0.008;
const CARD = { width: 0.284, body: 0.135, tab: 0.014, stock: 0.0009 };
const HEIGHT = CARD.body + CARD.tab;
const TAB = CARD.width / links.length;
const PX = 6000;
const PAPER = "#f4ecda";
const INK = "#2b2622";
/** Cards stand 11 mm apart, the first link in front. */
const FRONT = 0.06;
const GAP = 0.011;
const LEAN = 0.38;

const ramp = (from: number, to: number, x: number) => THREE.MathUtils.smoothstep(x, from, to);
const solid = (geometry: THREE.BufferGeometry) => metricUV(geometry.toNonIndexed());

function family(variable: string, fallback: string) {
  return getComputedStyle(document.documentElement).getPropertyValue(variable).trim() || fallback;
}

/** The largest size up to `size` at which the text fits. */
function fitted(ctx: CanvasRenderingContext2D, text: string, face: string, size: number, width: number) {
  ctx.font = `${size}px ${face}`;
  const used = Math.min(size, (size * width) / ctx.measureText(text).width);
  ctx.font = `${used}px ${face}`;
}

function rules(ctx: CanvasRenderingContext2D, width: number, height: number, head: number) {
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = "#c3cbc8";
  for (let y = head + 42; y < height - 30; y += 42) ctx.fillRect(0, y, width, 2);
  ctx.fillStyle = "#bf6a55";
  ctx.fillRect(0, head, width, 3);
}

function drawCard(ctx: CanvasRenderingContext2D, link: Link, index: number, serif: string, mono: string) {
  const { width, height } = ctx.canvas;
  const tab = CARD.tab * PX;
  const head = tab + 300;
  const margin = 78;
  rules(ctx, width, height, head);
  ctx.fillStyle = INK;
  ctx.textAlign = "center";
  fitted(ctx, link.title, mono, 32, TAB * PX - 40);
  ctx.fillText(link.title, (index + 0.5) * TAB * PX, tab * 0.72);

  ctx.textAlign = "left";
  fitted(ctx, link.title, serif, 184, width - margin * 2);
  ctx.fillText(link.title, margin - 6, head - 72);
  ctx.font = `33px ${mono}`;
  let line = "";
  let y = head + 84;
  for (const word of link.caption.split(" ")) {
    const longer = line ? `${line} ${word}` : word;
    if (ctx.measureText(longer).width > width - margin * 2) {
      ctx.fillText(line, margin, y);
      y += 42;
      line = word;
    } else {
      line = longer;
    }
  }
  ctx.fillText(line, margin, y);
}

/** Heavy card stock cut to an outline. UVs are metres on the printed face, and a blank spot everywhere else. */
function stock(outline: THREE.Shape) {
  const geometry = new THREE.ExtrudeGeometry(outline, { depth: CARD.stock, bevelEnabled: false, curveSegments: 4 });
  const normal = geometry.getAttribute("normal");
  const uv = geometry.getAttribute("uv");
  for (let i = 0; i < uv.count; i++) if (normal.getZ(i) < 0.5) uv.setXY(i, 0, 0.002);
  return geometry;
}

/** A card with its tab in the given slot. Origin at the middle of the bottom edge. */
function tabbed(index: number) {
  const { width, body } = CARD;
  const left = -width / 2;
  const [from, to] = [left + index * TAB + 0.0012, left + (index + 1) * TAB - 0.0012];
  const r = 0.0025;
  const shape = new THREE.Shape();
  shape.moveTo(left, 0);
  shape.lineTo(-left, 0);
  shape.lineTo(-left, body - r);
  shape.quadraticCurveTo(-left, body, -left - r, body);
  // The end tabs run flush with the card, less their rounded corner.
  shape.lineTo(Math.min(to, -left - r), body);
  shape.lineTo(Math.min(to, -left - r) - 0.0014, HEIGHT - r);
  shape.quadraticCurveTo(to - 0.0026, HEIGHT, to - 0.0026 - r, HEIGHT);
  shape.lineTo(from + 0.0026 + r, HEIGHT);
  shape.quadraticCurveTo(from + 0.0026, HEIGHT, Math.max(from, left + r) + 0.0014, HEIGHT - r);
  shape.lineTo(Math.max(from, left + r), body);
  shape.lineTo(left + r, body);
  shape.quadraticCurveTo(left, body, left, body - r);
  return stock(shape);
}

/** A box with finger-jointed corners. Each finger starts on fresh grain, so the joint shows. */
function tray() {
  const { x, width, depth, height, front, wall } = TRAY;
  const [w, d] = [width / 2 - wall / 2, depth / 2 - wall / 2];
  const parts = [
    block(width - wall * 2, front, wall, 0.0012, 2).translate(0, front / 2, d),
    block(width - wall * 2, height, wall, 0.0012, 2).translate(0, height / 2, -d),
    block(wall, height, depth - wall * 2, 0.0012, 2).translate(w, height / 2, 0),
    block(wall, height, depth - wall * 2, 0.0012, 2).translate(-w, height / 2, 0),
    block(width - wall * 2 + 0.002, 0.006, depth - wall * 2 + 0.002, 0.0005, 1).translate(0, FLOOR - 0.003, 0),
    // The follower that holds the cards up
    block(width - wall * 2 - 0.004, 0.074, 0.006, 0.0015, 2).translate(0, 0.037, -0.003).rotateX(-0.52).translate(0, FLOOR + 0.0002, -0.0385),
  ];
  const finger = height / 6;
  for (let i = 0; i < 6; i++) {
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        // Alternate fingers belong to the front or back board and show their end grain at the side.
        const across = i % 2 === 0 && !(sz > 0 && i >= 4);
        const piece = across ? block(wall + 0.0006, finger - 0.0003, wall, 0.0004, 1) : block(wall, finger - 0.0003, wall + 0.0006, 0.0004, 1);
        const uv = piece.getAttribute("uv");
        if (across) for (let v = 0; v < uv.count; v++) uv.setXY(v, uv.getY(v), uv.getX(v));
        parts.push(piece.translate(sx * w, finger * (i + 0.5), sz * d));
      }
    }
  }
  return mergeGeometries(parts).translate(x, 0, 0);
}

/** Label frame with a finger pull below it, on the front board. */
function pull() {
  const z = TRAY.depth / 2;
  return mergeGeometries([
    block(0.074, 0.0035, 0.0022, 0.0008, 2).translate(0, 0.0423, z + 0.001),
    block(0.074, 0.0035, 0.0022, 0.0008, 2).translate(0, 0.0197, z + 0.001),
    block(0.0035, 0.0191, 0.0022, 0.0008, 2).translate(-0.03525, 0.031, z + 0.001),
    block(0.0035, 0.0191, 0.0022, 0.0008, 2).translate(0.03525, 0.031, z + 0.001),
    block(0.04, 0.0016, 0.0105, 0.0006, 2).rotateX(0.35).translate(0, 0.0166, z + 0.0048),
    solid(new THREE.CapsuleGeometry(0.0016, 0.0372, 6, 14)).rotateZ(Math.PI / 2).translate(0, 0.0149, z + 0.0098),
    ...[-0.0424, 0.0424].map((x) =>
      solid(new THREE.SphereGeometry(0.0026, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2)).scale(1, 0.55, 1).rotateX(Math.PI / 2).translate(x, 0.031, z),
    ),
  ]).translate(TRAY.x, 0, 0);
}

/** A hexagonal pencil along x, point at +x, resting on y = 0. */
function pencil() {
  const radius = 0.0037;
  const flat = radius * Math.cos(Math.PI / 6);
  const hex = (geometry: THREE.CylinderGeometry) => geometry.rotateY(Math.PI / 6).rotateZ(-Math.PI / 2).toNonIndexed();
  const faceted = (geometry: THREE.BufferGeometry) => {
    geometry.computeVertexNormals();
    return metricUV(geometry);
  };
  return {
    flat,
    barrel: faceted(hex(new THREE.CylinderGeometry(radius, radius, 0.128, 6))).translate(-0.009, 0, 0),
    cone: solid(new THREE.CylinderGeometry(0.00105, 0.00335, 0.0165, 24).rotateZ(-Math.PI / 2)).translate(0.0632, 0, 0),
    lead: solid(new THREE.CylinderGeometry(0.0002, 0.00105, 0.0053, 16).rotateZ(-Math.PI / 2)).translate(0.0741, 0, 0),
    ferrule: solid(new THREE.CylinderGeometry(0.0039, 0.0039, 0.013, 28).rotateZ(-Math.PI / 2)).translate(-0.0785, 0, 0),
  };
}

const paper = (s: Surfaces, map: THREE.Texture) => s.finish(s.sheets.paper, 0.35, { map, roughness: 0.95 });

/** Place a texture on geometry whose UVs are metres. */
function spread(texture: THREE.Texture, width: number, height: number) {
  texture.repeat.set(1 / width, 1 / height);
  texture.offset.x = 0.5;
  return texture;
}

export function deskIndex({ surfaces: s, refresh }: Kit): Artifact {
  const object = new THREE.Group();
  const serif = family("--font-eb-garamond", "Georgia, serif");
  const mono = family("--font-geist-mono", "monospace");
  const prints: { texture: THREE.CanvasTexture; draw: (ctx: CanvasRenderingContext2D) => void }[] = [];
  function print(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void) {
    const texture = drawn(Math.round(width * PX), Math.round(height * PX), draw);
    prints.push({ texture, draw });
    return texture;
  }

  const wood = pencil();
  const brass = [pull()];
  const loose = new THREE.Matrix4().makeRotationY(-0.09).setPosition(0.181, 0.0002, 0.036);
  const lying = new THREE.Matrix4()
    .makeRotationY(-1.16)
    .setPosition(0.182, 0.0002 + CARD.stock + wood.flat + 0.0001, 0.034);
  brass.push(wood.ferrule.applyMatrix4(lying));

  // Blank stock behind the index
  const blank = new THREE.Shape([
    [-0.142, 0],
    [0.142, 0],
    [0.142, 0.117],
    [0.14, 0.119],
    [-0.14, 0.119],
    [-0.142, 0.117],
  ].map(([x, y]) => new THREE.Vector2(x, y)));
  const blanks = Array.from({ length: 10 }, (_, i) =>
    metricUV(stock(blank))
      .rotateX(-0.52 - Math.sin(i * 2.4) * 0.008)
      .translate(TRAY.x + Math.sin(i * 1.7) * 0.0012, FLOOR + 0.0006, 0.0005 - i * 0.0038),
  );
  object.add(
    mesh(tray(), s.walnut),
    mesh(mergeGeometries(brass), s.brass),
    mesh(mergeGeometries(blanks), s.paper),
    mesh(wood.barrel.applyMatrix4(lying), s.orange),
    mesh(wood.cone.applyMatrix4(lying), s.oak),
    mesh(wood.lead.applyMatrix4(lying), s.graphite),
  );

  const slip = { width: 0.076, height: 0.127 };
  const sheet = stock(
    new THREE.Shape(
      [[-slip.width / 2, 0], [slip.width / 2, 0], [slip.width / 2, slip.height], [-slip.width / 2, slip.height]].map(([x, y]) => new THREE.Vector2(x, y)),
    ),
  );
  const ruled = drawn(slip.width * PX, slip.height * PX, (ctx) => rules(ctx, slip.width * PX, slip.height * PX, 120));
  object.add(
    mesh(
      sheet.rotateX(-Math.PI / 2).translate(0, 0, slip.height / 2).applyMatrix4(loose),
      paper(s, spread(ruled, slip.width, slip.height)),
    ),
  );

  const name = new THREE.Mesh(
    new THREE.PlaneGeometry(0.068, 0.0205),
    new THREE.MeshStandardMaterial({
      map: print(0.068, 0.0205, (ctx) => {
        const { width, height } = ctx.canvas;
        ctx.fillStyle = PAPER;
        ctx.fillRect(0, 0, width, height);
        ctx.fillStyle = INK;
        ctx.textAlign = "center";
        fitted(ctx, title, mono, 46, width - 50);
        ctx.fillText(title, width / 2, height / 2 + 14);
      }),
      roughness: 0.95,
    }),
  );
  name.position.set(TRAY.x, 0.031, TRAY.depth / 2 + 0.0005);
  name.receiveShadow = true;
  object.add(name);

  const cards = links.map((link, i) => {
    const map = print(CARD.width, HEIGHT, (ctx) => drawCard(ctx, link, i, serif, mono));
    const card = mesh(tabbed(i), paper(s, spread(map, CARD.width, HEIGHT)));
    object.add(card);
    return { card, z: FRONT - i * GAP, over: i > 0 ? 0.153 : 0, out: 0 };
  });
  function place() {
    const lean = LEAN + 0.12 * ramp(0, 1, Math.max(...cards.map(({ out }) => out)));
    for (const { card, z, over, out } of cards) {
      // Slide up out of the row, cross over the cards in front, then settle before them.
      const up = ramp(0, 0.4, out) * over - ramp(0.6, 1, out) * (over - 0.016);
      const along = z + (0.088 - z) * ramp(0.32, 0.68, out);
      card.position.set(TRAY.x, FLOOR + 0.0004 + up * Math.cos(lean), along - up * Math.sin(lean));
      card.rotation.x = -lean;
    }
  }
  place();

  let disposed = false;
  Promise.all([document.fonts.load(`40px ${serif}`), document.fonts.load(`40px ${mono}`)]).then(
    () => {
      if (disposed) return;
      for (const { texture, draw } of prints) {
        draw(texture.image.getContext("2d"));
        texture.needsUpdate = true;
      }
      refresh();
    },
    () => {}, // The fallback faces are already on the cards.
  );

  let picked: THREE.Object3D | null = null;
  return {
    object,
    press({ object: hit }) {
      picked = hit !== picked && cards.some(({ card }) => card === hit) ? hit : null;
    },
    tick({ dt, focused }) {
      if (!focused) picked = null;
      let moving = false;
      for (const item of cards) {
        // A card waits until the last one is back behind the row.
        const free = cards.every((other) => other === item || other.out < 0.28);
        if (item.card === picked && !free && dt !== Infinity) continue;
        const step = dt / 0.85;
        const next = item.card === picked ? Math.min(1, item.out + step) : Math.max(0, item.out - step);
        if (next === item.out) continue;
        item.out = next;
        moving = true;
      }
      if (moving) place();
      return moving;
    },
    dispose() {
      disposed = true;
    },
  };
}
