import assert from "node:assert/strict";
import { register } from "node:module";
import { afterEach, beforeEach, test } from "node:test";
import { Mesh, MeshStandardMaterial, Scene, Texture } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";

register("../scripts/world/ts-loader.mjs", import.meta.url);
const { games } = await import("../src/components/world/artifacts/games.ts");
const { music } = await import("../src/components/world/artifacts/music.ts");
const { projects } = await import("../src/components/world/artifacts/projects.ts");
const { loadStudio } = await import("../src/components/world/studio.ts");
const { sleeve } = await import("../src/components/world/music.ts");
const { artifacts } = await import("../src/components/world/plaques.ts");
const { default: seed } = await import("../src/content/games.json");
const { default: plan } = await import("../src/components/world/room.json");

// Hold each decode until the test chooses which picture arrives next.
let images, studio, events, canvases, drawings;
const turn = () => new Promise(resolve => setImmediate(resolve));
const type = { mono: "mono", serif: "serif", sans: "sans" };
const parts = new Map();

beforeEach(t => {
  images = [];
  canvases = 0;
  drawings = [];
  globalThis.Path2D = class {};
  globalThis.Image = class {
    naturalWidth = 640;
    naturalHeight = 640;
    pending = Promise.withResolvers();
    decode() { images.push(this); return this.pending.promise; }
    removeAttribute() { this.pending.reject(new Error("cancelled")); }
  };
  globalThis.document = {
    createElement() {
      canvases++;
      const canvas = { getContext: () => pen };
      const pen = new Proxy({
        canvas,
        createImageData: (w, h) => ({ data: new Uint8Array(w * h * 4) }),
        measureText: () => ({ width: 50 }),
        createLinearGradient: () => ({ addColorStop() {} }),
        createRadialGradient: () => ({ addColorStop() {} }),
        drawImage(image) { if (image.src) drawings.push([image.src, this.globalAlpha]); },
      }, { get: (obj, name) => obj[name] ?? (() => {}) });
      return canvas;
    },
  };
  function part(name) {
    if (!parts.has(name)) parts.set(name, new Mesh());
    return parts.get(name);
  }
  studio = { part, face: part, materials: { printed: () => new MeshStandardMaterial() } };
  events = { refresh: t.mock.fn() };
});

afterEach(() => {
  parts.clear();
  delete globalThis.Image;
  delete globalThis.Path2D;
  delete globalThis.document;
});

test("a failed light sheet drains late mesh decodes before releasing the shared decoder", async t => {
  const late = Promise.withResolvers();
  const close = t.mock.fn();
  const dispose = t.mock.method(DRACOLoader.prototype, "dispose", () => {});
  let signal;
  t.mock.method(globalThis, "fetch", async (_, options) => {
    signal = options.signal;
    return new Response("mesh");
  });
  t.mock.method(GLTFLoader.prototype, "parseAsync", async () => {
    await late.promise;
    const texture = new Texture({ close });
    return { scene: new Mesh(undefined, new MeshStandardMaterial({ map: texture, normalMap: texture })) };
  });
  const failed = assert.rejects(loadStudio(new Scene()), /sheet/);
  await turn();
  images[0].pending.reject(new Error("sheet failed"));
  await failed;
  assert(signal.aborted, "cancel sibling requests before falling back");
  assert.equal(dispose.mock.callCount(), 0);
  late.resolve();
  await turn();
  assert.equal(dispose.mock.callCount(), 1);
  assert.equal(close.mock.callCount(), 7);
});

test("only visible cases need covers, and a late cover redraws only its own boxes", async () => {
  const selected = { selected: null };
  const wall = games(studio, type, { state: () => selected }, events);
  const library = Array.from({ length: 200 }, (_, i) => ({
    ...seed[0], id: String(i), mark: String(i), coverUrl: "/" + i, featuredRank: i < 3 ? i + 1 : null,
  }));
  wall.stock(library);
  assert.equal(images.length, plan.library.slots);
  const count = canvases;
  images[0].pending.resolve();
  await turn();
  assert.equal(canvases - count, 3, "one front and the two spines");
  selected.selected = "199";
  wall.tick({ dt: Infinity, stop: "games" });
  assert.equal(images.at(-1).src, "/199");
  wall.dispose();
  const after = canvases;
  for (const image of images) image.pending.resolve();
  await turn();
  assert.equal(canvases, after);
  assert.equal(events.refresh.mock.callCount(), 1);
});

test("failed album art uses the local sleeve and obsolete rack decodes cannot repaint", async () => {
  const table = music(studio, type, events);
  table.sleeve("/first");
  images[0].pending.resolve();
  await turn();
  table.sleeve("/bad");
  images[1].pending.reject(new Error("decode"));
  await turn();
  assert.equal(images[2].src, sleeve);
  images[2].pending.resolve();
  await turn();
  const disc = { id: "one", name: "One", cover: "/old" };
  table.stock([disc]);
  table.stock([{ ...disc, cover: "/new" }]);
  images[3].pending.resolve();
  images[4].pending.resolve();
  await turn();
  assert.deepEqual(drawings.map(([url]) => url), ["/first", sleeve, "/new"]);
  table.stock([disc]);
  table.sleeve("/late");
  table.dispose();
  const count = canvases;
  for (const image of images) image.pending.resolve();
  await turn();
  assert.equal(canvases, count);
  assert.equal(events.refresh.mock.callCount(), 3);
});

test("out-of-order project pictures never restart the current fade and failures retry on return", async () => {
  const entries = ["/one", "/two", "/three"].map(hero => ({ ...artifacts.projects.about, hero }));
  const monitor = projects(studio, entries, type, events);
  const show = i => {
    monitor.show(i);
    monitor.tick({ dt: Infinity, stop: "projects" });
  };
  show(0);
  show(1);
  images[1].pending.resolve();
  await turn();
  show(1);
  images[0].pending.resolve();
  await turn();
  monitor.tick({ dt: 0.01, stop: "projects" });
  assert.deepEqual(drawings, [["/two", 1]]);
  show(2);
  images[2].pending.reject(new Error("decode"));
  await turn();
  show(1);
  show(2);
  assert.equal(images.length, 4);
  monitor.dispose();
  images[3].pending.resolve();
  await turn();
  assert.equal(events.refresh.mock.callCount(), 1);
});
