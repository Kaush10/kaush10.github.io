import * as THREE from "three";
import type { GameThemes } from "./artifacts/game-themes";
import { games } from "./artifacts/games";
import { keyboard } from "./artifacts/keyboard";
import { music } from "./artifacts/music";
import type { Hit, Part, Target } from "./artifacts/part";
import { readyType, typefaces } from "./artifacts/print";
import { projects } from "./artifacts/projects";
import { rig } from "./artifacts/rig";
import type { Disc, Entry, Game } from "./catalog";
import { createCity } from "./city";
import { blend, darkness, glide } from "./lighting";
import { MOODS, type Mood } from "./mood";
import type { MusicTrack } from "./music";
import type { ArtifactId, StopId } from "./plaques";
import { createPost } from "./post";
import { BEST, TIERS, nextQuality, pixelRatio, type Quality } from "./quality";
import { createMirror, createReflections } from "./reflections";
import plan from "./room.json";
import { frame, isPortrait, shotFor, spring, stand, type Cover } from "./shots";
import { loadStudio } from "./studio";

export type Stage = Awaited<ReturnType<typeof mount>>;
export type StageEvents = {
  fail(): void;
  /** Something was clicked while the camera was elsewhere, or a station was picked on the strip display. */
  pick(id: StopId): void;
  /** The pointer is over a station the camera is not on. */
  hover(id: ArtifactId | null): void;
  /** A project was picked on the monitor, or a link on it was pressed. */
  project(index: number): void;
  visit(href: string): void;
  /** A CD was pulled out, or loaded into the player. */
  pickDisc(id: string): void;
  loadDisc(id: string | null): void;
  /** A case was picked: from the library shelf, or from the top three. */
  browse(library: boolean): void;
  /** Shared with the label, so that a case and its row agree. */
  themes: GameThemes;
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

const { clamp } = THREE.MathUtils;
/** How eagerly each part of the camera follows. It turns its head first and arrives last, so a move across the room swings. */
const RATES = { x: 4.4, y: 4.4, z: 4.4, yaw: 5.2, pitch: 4.4, fov: 4.2, distance: 3.9, shiftX: 5.2, shiftY: 5.2 };
/** Radians for each pixel of a drag. */
const DRAG = { yaw: 0.0032, pitch: 0.0026 };
/** Left alone for this long, a view of the whole room returns to where it was composed. */
const HOME_AFTER_MS = 5_000;
/** One mood turns into the next in about a second and a half. */
const MOOD_RATE = 3.4;
/** Without input the studio comes to rest and stops drawing, unless the record is playing. */
const REST_AFTER_MS = 15_000;
/** Which table top mirrors the room at each stop. */
const MIRRORS: Record<StopId, number> = { overview: 0, projects: 0, keyboard: 0.0032, rig: 0, music: plan.table, games: plan.table };

export async function mount(
  canvas: HTMLCanvasElement,
  context: WebGL2RenderingContext,
  events: StageEvents,
  entries: Entry[],
  signal?: AbortSignal,
) {
  signal?.throwIfAborted();
  const type = typefaces();
  const scene = new THREE.Scene();
  const [studio] = await Promise.all([loadStudio(scene, signal), readyType(type)]);
  if (signal?.aborted) {
    studio.dispose();
    signal.throwIfAborted();
  }
  const { materials } = studio;

  const resources: { dispose?(): void }[] = [];
  function keep<T extends { dispose?(): void }>(resource: T) {
    resources.push(resource);
    return resource;
  }

  function setup() {
    const renderer = keep(new THREE.WebGLRenderer({ canvas, context }));
    renderer.debug.onShaderError = (gl, program, vertex, fragment) => {
      const logs = [gl.getProgramInfoLog(program), gl.getShaderInfoLog(vertex), gl.getShaderInfoLog(fragment)];
      throw new Error(`Could not compile a studio shader: ${logs.filter(Boolean).join("\n")}`);
    };
    const post = keep(createPost(renderer, 4));
    const mirror = keep(createMirror(renderer, scene, materials));
    const compact = isPortrait({ width: canvas.clientWidth, height: canvas.clientHeight });
    const reflections = keep(createReflections(renderer, scene, materials, compact ? 128 : 256));
    const light = darkness();
    const city = keep(createCity([0, 1, 2].map((row) => studio.face(`city-${row}`)), light));
    const screens = keep(projects(studio, entries, type, { project: events.project, visit: events.visit, go: events.pick, refresh }));
    const table = keep(music(studio, type, { ...events, refresh }));
    const wall = keep(games(studio, type, events.themes, { refresh, browse: events.browse }));
    const typing = keep(keyboard(studio));
    const parts: Record<ArtifactId, Part> = { projects: screens, keyboard: typing, rig: keep(rig(studio)), music: table, games: wall };
    return { renderer, post, mirror, reflections, light, city, screens, table, wall, typing, parts };
  }

  function release() {
    studio.dispose();
    for (const resource of resources.reverse()) resource.dispose?.();
  }

  let room;
  try {
    room = setup();
  } catch (error) {
    release();
    throw error;
  }
  const { renderer, post, mirror, reflections, light, city, screens, table, wall, typing, parts } = room;
  const camera = new THREE.PerspectiveCamera(26, 1, 0.05, 16);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const all = Object.values(parts);
  const targets = all.flatMap((part) => part.targets);
  const owner = new Map<THREE.Object3D, Target>();
  targets.forEach((target) => target.object.traverse((object) => owner.set(object, target)));
  const reachable = targets.map(({ object }) => object);

  const listeners = new AbortController();
  const options = { signal: listeners.signal };
  const ray = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const parallax = new THREE.Vector2();
  // Smoothed camera state: where it looks, from which angle, through which lens, how far, and how it is shifted.
  const now = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, fov: 26, distance: 1, shiftX: 0, shiftY: 0 };
  type Rail = typeof now;
  const speed: Rail = { ...now, fov: 0, distance: 0 };
  /** How far the visitor has pulled the view round, before the spring holds it back. */
  const pull = { yaw: 0, pitch: 0 };
  let stop: StopId = "overview";
  let cover: Cover = { top: 0, right: 0, bottom: 0 };
  let drag: { id: number; x: number; y: number; moved: boolean } | null = null;
  let released = 0;
  let hovered: ArtifactId | null = null;
  let frameId = 0;
  let last = 0;
  let clock = 0;
  let woken = 0;
  let playing = false;
  let near = false;
  /** Nothing is drawn before every shader is built, or the page would freeze for each one. */
  let built = false;
  let settled = false;
  let disposed = false;
  let away = false;
  let overPart = false;
  let quality: Quality = BEST;
  let mood: Mood | undefined;
  // The share of each mood in the room, smoothed like the camera.
  const shares = Object.fromEntries(MOODS.map((each) => [each, 0])) as Record<Mood, number>;
  const drift = { ...shares };
  const unsubscribe = events.themes.subscribe(refresh);

  function dispose() {
    if (disposed) return;
    disposed = true;
    signal?.removeEventListener("abort", dispose);
    cancelAnimationFrame(frameId);
    observer.disconnect();
    listeners.abort();
    unsubscribe();
    cancelDrag();
    release();
  }

  function goal(): Rail {
    const size = { width: canvas.clientWidth, height: canvas.clientHeight };
    const shot = shotFor(stop, size, near);
    const [x, y, z] = shot.target;
    const [side, down, up] = shot.look;
    const sway = reduced.matches ? 0 : 1;
    return {
      x,
      y,
      z,
      yaw: shot.yaw + spring(pull.yaw, side) + parallax.x * 0.035 * sway,
      pitch: shot.pitch + spring(pull.pitch, pull.pitch < 0 ? down : up) - parallax.y * 0.02 * sway,
      ...frame(shot, size, cover),
    };
  }

  /** Move the camera. Returns true until it gets there. */
  function travel(to: Rail, dt: number) {
    let moving = false;
    for (const key of Object.keys(now) as (keyof Rail)[]) {
      [now[key], speed[key]] = glide(now[key], speed[key], to[key], RATES[key], dt);
      const tolerance = key === "shiftX" || key === "shiftY" ? 0.5 : key === "fov" ? 0.05 : 0.002;
      if (Math.abs(now[key] - to[key]) > tolerance) moving = true;
    }
    return moving;
  }

  /** Move the light towards the mood. Returns true once it is there. */
  function pass(to: Mood, dt: number) {
    if (shares[to] === 1) return true;
    for (const each of MOODS) {
      const wanted = each === to ? 1 : 0;
      [shares[each], drift[each]] = glide(shares[each], drift[each], wanted, MOOD_RATE, dt);
      if (Math.abs(shares[each] - wanted) < 0.002) [shares[each], drift[each]] = [wanted, 0];
    }
    materials.light(blend(shares, light));
    reflections.invalidate();
    return shares[to] === 1;
  }

  function hitAt(clientX: number, clientY: number): { stop: ArtifactId; hit: Hit } | null {
    const ndc = pointerToNdc(clientX, clientY, canvas.getBoundingClientRect());
    if (!ndc) return null;
    ray.setFromCamera(pointer.set(ndc.x, ndc.y), camera);
    const found = ray.intersectObjects(reachable, true).filter(({ object }) => {
      for (let at: THREE.Object3D | null = object; at; at = at.parent) if (!at.visible) return false;
      return true;
    });
    // The box around a station catches what its pieces let through, so a piece always wins.
    const first = found[0] && owner.get(found[0].object)!.stop;
    const best = found.find(({ object }) => owner.get(object)!.stop === first && owner.get(object)!.item) ?? found[0];
    if (!best) return null;
    const target = owner.get(best.object)!;
    return { stop: target.stop, hit: { item: target.item, point: best.point, uv: best.uv } };
  }

  function setHover(id: ArtifactId | null, cursor: string) {
    canvas.style.cursor = cursor;
    if (id === hovered) return;
    hovered = id;
    events.hover(id);
  }

  function draw(time: number) {
    try {
      render(time);
    } catch (error) {
      dispose();
      console.error(error);
      events.fail();
    }
  }

  function render(time: number) {
    frameId = 0;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!built || disposed || away || document.hidden || context.isContextLost() || !width || !height) {
      last = 0;
      return;
    }
    if (!last) fit();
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
    if (stop === "overview" && !drag && !reduced.matches && time - released > HOME_AFTER_MS) Object.assign(pull, { yaw: 0, pitch: 0 });
    const moving = travel(goal(), settled ? dt : Infinity);
    settled = true;
    const lit = mood && pass(mood, dt);
    city.tick(clock);
    for (const part of all) part.tick?.({ time: clock, dt, stop });

    camera.position.set(...stand([now.x, now.y, now.z], now.yaw, now.pitch, now.distance));
    camera.lookAt(now.x, now.y, now.z);
    camera.aspect = width / height;
    camera.fov = now.fov;
    camera.setViewOffset(width, height, now.shiftX, now.shiftY, width, height);
    reflections.update(still || !canvas.dataset.view);
    mirror.render(camera, TIERS[quality.tier].mirror ? MIRRORS[stop] : null);
    post.render(scene, camera, still ? 0 : (clock * 61) % 97);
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
  }

  function fit() {
    const compact = isPortrait({ width: canvas.clientWidth, height: canvas.clientHeight });
    const scale = pixelRatio(quality.tier, Math.min(devicePixelRatio, compact ? 1.75 : 2));
    const [width, height] = [canvas.clientWidth, canvas.clientHeight].map((side) => Math.floor(side * scale));
    if (post.picture.width === width && post.picture.height === height && canvas.width === width && canvas.height === height) return;
    renderer.setDrawingBufferSize(width, height, 1);
    post.size(width, height);
    mirror.size(width, height);
  }

  function refresh() {
    woken = performance.now();
    if (built && !frameId && !disposed && !away && !document.hidden) frameId = requestAnimationFrame(draw);
  }

  function resize() {
    cancelAnimationFrame(frameId);
    frameId = 0;
    last = 0;
    woken = performance.now();
    if (!built || disposed || away || !canvas.clientWidth || !canvas.clientHeight || document.hidden) return;
    draw(performance.now());
  }

  function cancelDrag(event?: PointerEvent) {
    if (!drag || (event && event.pointerId !== drag.id)) return;
    const { id } = drag;
    drag = null;
    released = performance.now();
    canvas.style.cursor = "";
    if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
  }

  canvas.addEventListener("pointerdown", (event) => {
    if (drag || !event.isPrimary || event.button !== 0) return;
    canvas.setPointerCapture(event.pointerId);
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
  }, options);
  canvas.addEventListener("pointermove", (event) => {
    if (drag) {
      if (event.pointerId !== drag.id) return;
      const dx = event.clientX - drag.x;
      const dy = event.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) < 6) return;
      Object.assign(drag, { x: event.clientX, y: event.clientY, moved: true });
      // Past twice the limit the spring gives nothing more, so the way back would start with dead travel.
      const [side, down, up] = shotFor(stop, { width: canvas.clientWidth, height: canvas.clientHeight }, near).look;
      pull.yaw = clamp(pull.yaw - dx * DRAG.yaw, -2 * side, 2 * side);
      pull.pitch = clamp(pull.pitch + dy * DRAG.pitch, -2 * down, 2 * up);
      setHover(null, "grabbing");
      refresh();
      return;
    }
    if (event.pointerType === "touch") return;
    const ndc = pointerToNdc(event.clientX, event.clientY, canvas.getBoundingClientRect());
    if (ndc) parallax.set(ndc.x, ndc.y);
    const found = hitAt(event.clientX, event.clientY);
    const here = found?.stop === stop ? found.hit : null;
    const pressable = stop !== "overview" && parts[stop].hover?.(here);
    setHover(found && found.stop !== stop ? found.stop : null, pressable || (found && !here) ? "pointer" : "grab");
    if (!reduced.matches || here || overPart) refresh();
    overPart = Boolean(here);
  }, options);
  canvas.addEventListener("pointerup", (event) => {
    if (!drag || event.pointerId !== drag.id) return;
    const click = !drag.moved;
    cancelDrag();
    if (!click) return;
    const found = hitAt(event.clientX, event.clientY);
    if (!found) return;
    if (found.stop === stop) parts[stop].press?.(found.hit);
    else events.pick(found.stop);
    refresh();
  }, options);
  canvas.addEventListener("pointercancel", cancelDrag, options);
  canvas.addEventListener("lostpointercapture", cancelDrag, options);
  function blur() {
    cancelDrag();
    typing.silence();
  }
  window.addEventListener("blur", blur, options);
  // Not `pointerleave`: that comes after React has told the label that the pointer entered it.
  canvas.addEventListener("pointerout", () => {
    parallax.set(0, 0);
    setHover(null, "");
    if (stop !== "overview") parts[stop].hover?.(null);
    if (!reduced.matches || overPart) refresh();
    overPart = false;
  }, options);
  function watchDensity() {
    matchMedia(`(resolution: ${devicePixelRatio}dppx)`).addEventListener("change", () => {
      watchDensity();
      resize();
    }, { ...options, once: true });
  }
  watchDensity();
  window.addEventListener("resize", resize, options);
  function visibility() {
    if (away || document.hidden) blur();
    adopt(BEST);
    resize();
  }
  window.addEventListener("pagehide", () => { away = true; visibility(); }, options);
  window.addEventListener("pageshow", () => { away = false; visibility(); }, options);
  document.addEventListener("visibilitychange", visibility, options);
  reduced.addEventListener("change", refresh, options);
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  signal?.addEventListener("abort", dispose, { once: true });

  try {
    adopt(BEST);
    pass(MOODS[0], Infinity);
    renderer.setRenderTarget(post.picture);
    // Three's compileAsync keeps polling disposed materials after an abort.
    renderer.compile(scene, camera);
    renderer.setRenderTarget(null);
    const parallel = context.getExtension("KHR_parallel_shader_compile");
    while (parallel && !context.isContextLost() && renderer.info.programs?.some(
      ({ program }) => !context.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR),
    )) {
      await new Promise((resolve) => setTimeout(resolve, 10));
      signal?.throwIfAborted();
    }
    signal?.throwIfAborted();
    built = true;
    resize();
  } catch (error) {
    dispose();
    throw error;
  }

  return {
    focus(next: StopId, nextCover: Cover) {
      if (next !== stop) {
        cancelDrag();
        if (stop === "keyboard") typing.silence();
        overPart = false;
        Object.assign(pull, { yaw: 0, pitch: 0 });
        if (stop !== "overview") parts[stop].hover?.(null);
      }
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
    project(index: number) {
      screens.show(index);
      refresh();
    },
    /** The record turns while the feed says that a song is playing, and at no other time. */
    listen(track: MusicTrack, sleeve: string) {
      playing = track.state === "playing";
      canvas.dataset.record = playing ? "spinning" : "parked";
      table.spin(playing);
      table.sleeve(sleeve);
      screens.playing(track);
      refresh();
    },
    rack(discs: Disc[]) {
      table.stock(discs);
      refresh();
    },
    disc(selected: string | null, loaded: string | null) {
      table.select(selected);
      table.load(loaded);
      refresh();
    },
    library(list: Game[]) {
      wall.stock(list);
      refresh();
    },
    /** Step up to the library shelf, or back to the whole games wall. */
    browse(library: boolean) {
      near = library;
      wall.browse(library);
      refresh();
    },
    key(code: string, down: boolean) {
      const used = stop !== "overview" && (parts[stop].key?.(code, down) ?? false);
      if (used) refresh();
      return used;
    },
    dispose,
  };
}
