import * as THREE from "three";
import { deskIndex } from "./artifacts/desk-index";
import { gamesShelf } from "./artifacts/games-shelf";
import { keyboard } from "./artifacts/keyboard";
import type { GameThemes } from "./artifacts/game-themes";
import type { Artifact, Kit } from "./artifacts/kit";
import { riduMonitor } from "./artifacts/ridu-monitor";
import { thorHandheld } from "./artifacts/thor-handheld";
import { turntable } from "./artifacts/turntable";
import { glide } from "./lighting";
import { MOODS, type Mood } from "./mood";
import type { ArtifactId, StopId } from "./plaques";
import { BEST, TIERS, nextQuality, pixelRatio, type Quality } from "./quality";
import { buildRoom } from "./room";
import { frame, isPortrait, shotFor, type Cover } from "./shots";
import { createSurfaces } from "./surfaces";

export type Stage = Awaited<ReturnType<typeof mount>>;
export type StageEvents = {
  /** An artifact was clicked while the camera was elsewhere. */
  pick(id: ArtifactId): void;
  /** The pointer is over an artifact the camera is not on. */
  hover(id: ArtifactId | null): void;
  /** The deck was pressed. The page answers with `spin`. */
  toggleDeck(): void;
  /** Shared with the label, so that a case and its row agree. */
  themes: GameThemes;
};

const places: Record<ArtifactId, { at: [number, number, number]; turn: number }> = {
  turntable: { at: [-0.71, 0, -0.03], turn: 0.1 },
  riduMonitor: { at: [-0.04, 0, -0.17], turn: 0.04 },
  keyboard: { at: [-0.02, 0, 0.2], turn: -0.03 },
  thorHandheld: { at: [0.36, 0, 0.09], turn: -0.2 },
  deskIndex: { at: [0.72, 0, 0.07], turn: -0.14 },
  gamesShelf: { at: [0.52, 0.4, -0.46], turn: 0 },
};

export function pointerToNdc(
  clientX: number,
  clientY: number,
  rect: { left: number; top: number; width: number; height: number },
) {
  if (rect.width <= 0 || rect.height <= 0) return null;
  return {
    x: ((clientX - rect.left) / rect.width) * 2 - 1,
    y: 1 - ((clientY - rect.top) / rect.height) * 2,
  };
}

const { clamp, smoothstep } = THREE.MathUtils;
const CAMERA_RATE = 5.2;
/** Day turns to golden hour in about two seconds. */
const EVENING_RATE = 2.4;
/** Without input the studio comes to rest and stops drawing, unless the record is playing. */
const REST_AFTER_MS = 15_000;
const CENTRE = { x: 0, y: 0 };

export async function mount(
  canvas: HTMLCanvasElement,
  context: WebGL2RenderingContext,
  events: StageEvents,
  signal?: AbortSignal,
) {
  signal?.throwIfAborted();
  const compact = isPortrait({ width: canvas.clientWidth, height: canvas.clientHeight });
  const renderer = new THREE.WebGLRenderer({ canvas, context });
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.toneMappingExposure = 1.3;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.debug.onShaderError = (gl, program, vertex, fragment) => {
    throw new Error(`Could not compile a studio shader: ${gl.getShaderInfoLog(vertex) ?? ""}${gl.getShaderInfoLog(fragment) ?? ""}`);
  };
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(26, 1, 0.05, 14);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const surfaces = createSurfaces(renderer);
  const room = buildRoom(renderer, scene, surfaces, compact);
  const kit: Kit = { surfaces, refresh, toggleDeck: events.toggleDeck, themes: events.themes };
  const deck = turntable(kit);
  const artifacts: Record<ArtifactId, Artifact> = {
    turntable: deck,
    riduMonitor: riduMonitor(kit),
    keyboard: keyboard(kit),
    thorHandheld: thorHandheld(kit),
    deskIndex: deskIndex(kit),
    gamesShelf: gamesShelf(kit),
  };
  const ids = Object.keys(artifacts) as ArtifactId[];
  for (const id of ids) {
    const { object } = artifacts[id];
    object.name = id;
    object.position.set(...places[id].at);
    object.rotation.y = places[id].turn;
    scene.add(object);
  }
  room.settle();

  const listeners = new AbortController();
  const options = { signal: listeners.signal };
  const ray = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const parallax = new THREE.Vector2();
  // Smoothed camera state: where it looks, from which angle, through which lens, how far, and how it is shifted.
  const now = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, fov: 26, distance: 1, shiftX: 0, shiftY: 0 };
  type Rail = typeof now;
  const speed: Rail = { ...now, fov: 0, distance: 0 };
  const orbit = { yaw: 0, pitch: 0 };
  let stop: StopId = "overview";
  let cover: Cover = { top: 0, right: 0, bottom: 0 };
  let drag: { x: number; y: number; moved: boolean } | null = null;
  let hovered: ArtifactId | null = null;
  let frameId = 0;
  let last = 0;
  let clock = 0;
  let woken = 0;
  let playing = false;
  let settled = false;
  let disposed = false;
  let quality: Quality = BEST;
  let mood: Mood | undefined;
  // Smoothed like the camera. The sun, the lamp, the sky and the haze all follow from this one number.
  let hour = 0;
  let hourSpeed = 0;

  function dispose() {
    if (disposed) return;
    disposed = true;
    signal?.removeEventListener("abort", dispose);
    cancelAnimationFrame(frameId);
    observer.disconnect();
    listeners.abort();
    ids.forEach((id) => artifacts[id].dispose?.());
    const materials = new Set<THREE.Material>();
    scene.traverse((object) => {
      if (!(object instanceof THREE.Mesh || object instanceof THREE.Points)) return;
      object.geometry.dispose();
      if (object instanceof THREE.InstancedMesh) object.dispose();
      [object.material].flat().forEach((material: THREE.Material) => materials.add(material));
    });
    const textures = new Set<THREE.Texture>();
    materials.forEach((material) => {
      Object.values(material).forEach((value) => value instanceof THREE.Texture && textures.add(value));
      material.dispose();
    });
    textures.forEach((texture) => texture.dispose());
    room.dispose();
    surfaces.dispose();
    renderer.dispose();
  }

  function goal(): Rail {
    const size = { width: canvas.clientWidth, height: canvas.clientHeight };
    const shot = shotFor(stop, size);
    const [x, y, z] = shot.target;
    const sway = reduced.matches ? 0 : 1;
    return {
      x,
      y,
      z,
      yaw: shot.yaw + orbit.yaw + parallax.x * 0.035 * sway,
      pitch: shot.pitch + orbit.pitch - parallax.y * 0.02 * sway,
      ...frame(shot, size, cover),
    };
  }

  /** Move the camera. Returns true until it gets there. */
  function travel(to: Rail, dt: number) {
    let moving = false;
    for (const key of Object.keys(now) as (keyof Rail)[]) {
      [now[key], speed[key]] = glide(now[key], speed[key], to[key], CAMERA_RATE, dt);
      const tolerance = key === "shiftX" || key === "shiftY" ? 0.5 : key === "fov" ? 0.05 : 0.002;
      if (Math.abs(now[key] - to[key]) > tolerance) moving = true;
    }
    return moving;
  }

  /** Move the evening towards the mood. Returns true once it is there. */
  function pass(to: Mood, dt: number) {
    const goal = MOODS.indexOf(to);
    if (hour === goal) return true;
    [hour, hourSpeed] = glide(hour, hourSpeed, goal, EVENING_RATE, dt);
    if (Math.abs(hour - goal) < 0.002) [hour, hourSpeed] = [goal, 0];
    room.light(hour);
    renderer.shadowMap.needsUpdate = true;
    return hour === goal;
  }

  function hitAt(clientX: number, clientY: number) {
    const ndc = pointerToNdc(clientX, clientY, canvas.getBoundingClientRect());
    if (!ndc) return null;
    ray.setFromCamera(pointer.set(ndc.x, ndc.y), camera);
    const hit = ray.intersectObjects(ids.map((id) => artifacts[id].object), true)[0];
    if (!hit) return null;
    const id = ids.find((name) => {
      for (let node: THREE.Object3D | null = hit.object; node; node = node.parent) {
        if (node === artifacts[name].object) return true;
      }
      return false;
    });
    return id ? { id, hit } : null;
  }

  function setHover(id: ArtifactId | null, cursor: string) {
    canvas.style.cursor = cursor;
    if (id === hovered) return;
    hovered = id;
    events.hover(id);
  }

  function draw(time: number) {
    frameId = 0;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (disposed || document.hidden || !width || !height) {
      last = 0;
      return;
    }
    // The last frame before a rest is posed like a reduced-motion one, so nothing freezes halfway.
    const still = reduced.matches || (!playing && time - woken > REST_AFTER_MS);
    const elapsed = last ? Math.max(0, time - last) / 1000 : 0;
    // A rest is not a slow frame.
    last = still ? 0 : time;
    const dt = still ? Infinity : Math.min(elapsed, 0.05);
    if (!still) {
      clock += dt;
      measure(elapsed);
    }
    const moving = travel(goal(), settled ? dt : Infinity);
    settled = true;
    const lit = mood && pass(mood, dt);
    const dark = smoothstep(hour, 1, 2);
    room.tick(clock);
    let shadows = false;
    for (const id of ids) {
      const focused = id === stop;
      if (artifacts[id].tick?.({ time: clock, dt, dark, focused, pointer: reduced.matches ? CENTRE : parallax })) shadows = true;
    }
    if (shadows) renderer.shadowMap.needsUpdate = true;

    const flat = Math.cos(now.pitch) * now.distance;
    camera.position.set(
      now.x + Math.sin(now.yaw) * flat,
      now.y + Math.sin(now.pitch) * now.distance,
      now.z + Math.cos(now.yaw) * flat,
    );
    camera.lookAt(now.x, now.y, now.z);
    camera.aspect = width / height;
    camera.fov = now.fov;
    room.haze(now.distance);
    camera.setViewOffset(width, height, now.shiftX, now.shiftY, width, height);
    renderer.render(scene, camera);
    if (!moving && canvas.dataset.view !== stop) canvas.dataset.view = stop;
    if (lit && canvas.dataset.mood !== mood) canvas.dataset.mood = mood;

    if (!still) frameId = requestAnimationFrame(draw);
  }

  /** Trade detail for smoothness on slow hardware. Runs before the frame is drawn, since a new size clears it. */
  function measure(elapsed: number) {
    if (!elapsed) return;
    const next = nextQuality(quality, elapsed);
    if (next.tier === quality.tier) {
      quality = next;
      return;
    }
    adopt(next);
    fit();
  }

  function adopt(next: Quality) {
    quality = next;
    canvas.dataset.quality = String(quality.tier);
    room.shadowDetail(TIERS[quality.tier].shadow);
    renderer.shadowMap.needsUpdate = true;
  }

  function fit() {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    const scale = pixelRatio(quality.tier, Math.min(devicePixelRatio, compact ? 1.75 : 2));
    if (canvas.width !== Math.floor(width * scale) || canvas.height !== Math.floor(height * scale)) {
      renderer.setDrawingBufferSize(width, height, scale);
    }
  }

  function refresh() {
    woken = performance.now();
    if (!frameId && !disposed && !document.hidden) frameId = requestAnimationFrame(draw);
  }

  /** The pointer moves the camera and the eyes, except under reduced motion. */
  function stir() {
    if (!reduced.matches) refresh();
  }

  function resize() {
    cancelAnimationFrame(frameId);
    frameId = 0;
    last = 0;
    woken = performance.now();
    if (!canvas.clientWidth || !canvas.clientHeight || document.hidden) return;
    fit();
    draw(performance.now());
  }

  canvas.addEventListener("pointerdown", (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    drag = { x: event.clientX, y: event.clientY, moved: false };
    canvas.setPointerCapture(event.pointerId);
  }, options);
  canvas.addEventListener("pointermove", (event) => {
    if (drag) {
      const dx = event.clientX - drag.x;
      const dy = event.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) < 6) return;
      Object.assign(drag, { x: event.clientX, y: event.clientY, moved: true });
      const overview = stop === "overview";
      orbit.yaw = clamp(orbit.yaw - dx * 0.0032, overview ? -0.28 : -0.55, overview ? 0.28 : 0.55);
      orbit.pitch = clamp(orbit.pitch + dy * 0.0026, overview ? -0.12 : -0.3, overview ? 0.3 : 0.4);
      setHover(null, "grabbing");
      refresh();
      return;
    }
    if (event.pointerType === "touch") return;
    const ndc = pointerToNdc(event.clientX, event.clientY, canvas.getBoundingClientRect());
    if (ndc) parallax.set(ndc.x, ndc.y);
    const found = hitAt(event.clientX, event.clientY);
    setHover(found && found.id !== stop ? found.id : null, found ? "pointer" : "grab");
    if (stop !== "overview") artifacts[stop].hover?.(found?.id === stop ? found.hit : null);
    stir();
  }, options);
  canvas.addEventListener("pointerup", (event) => {
    const click = drag && !drag.moved;
    drag = null;
    canvas.style.cursor = "";
    if (!click) return;
    const found = hitAt(event.clientX, event.clientY);
    if (!found) return;
    if (found.id === stop) artifacts[found.id].press?.(found.hit);
    else events.pick(found.id);
    refresh();
  }, options);
  canvas.addEventListener("pointercancel", () => (drag = null), options);
  // Not `pointerleave`: that comes after React has told the label that the pointer entered it.
  canvas.addEventListener("pointerout", () => {
    parallax.set(0, 0);
    setHover(null, "");
    if (stop !== "overview") artifacts[stop].hover?.(null);
    stir();
  }, options);
  window.addEventListener("resize", resize, options);
  document.addEventListener("visibilitychange", () => {
    adopt(BEST);
    resize();
  }, options);
  reduced.addEventListener("change", refresh, options);
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  signal?.addEventListener("abort", dispose, { once: true });

  try {
    room.light(hour);
    adopt(BEST);
    fit();
    await renderer.compileAsync(scene, camera);
    signal?.throwIfAborted();
    resize();
  } catch (error) {
    dispose();
    throw error;
  }

  return {
    focus(next: StopId, nextCover: Cover) {
      if (next !== stop) Object.assign(orbit, { yaw: 0, pitch: 0 });
      stop = next;
      cover = nextCover;
      refresh();
    },
    /** The first mood is there at once, because the page has not shown the canvas yet. */
    light(next: Mood) {
      const first = !mood;
      mood = next;
      if (first) pass(next, Infinity);
      refresh();
    },
    artwork(url: string) {
      deck.artwork(url);
      refresh();
    },
    spin(on: boolean) {
      playing = on;
      deck.spin(on);
      refresh();
    },
    key(code: string, down: boolean) {
      const used = stop !== "overview" && (artifacts[stop].key?.(code, down) ?? false);
      if (used) refresh();
      return used;
    },
    dispose,
  };
}

