import * as THREE from "three";
import { Reflector } from "three/addons/objects/Reflector.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import type { Station } from "./World";
import { pigmentFragment, pigmentVertex, pondShader } from "./shaders";
import { addPrints } from "./prints";
import { sleeve } from "./music";

export type Courtyard = Awaited<ReturnType<typeof mount>>;

const views: Record<Station, { eye: number[]; target: number[] }> = {
  Overview: { eye: [1.04, 2.42, 3.44], target: [0, 1.26, -0.7] },
  Turntable: { eye: [0.2, 2.03, 1.54], target: [-0.35, 1.13, 0.03] },
  Games: { eye: [-1.21, 1.41, 1.34], target: [-1.48, 1.14, 0] },
  "Work Desk": { eye: [1.28, 2.46, 0.96], target: [1, 0.91, 0.08] },
};

export async function mount(
  canvas: HTMLCanvasElement,
  context: WebGL2RenderingContext,
  pick: (name: Station) => void,
) {
  const scene = new THREE.Scene();
  const loader = new THREE.TextureLoader();
  const textures = new Set<THREE.Texture>();
  const renderer = new THREE.WebGLRenderer({ canvas, context });
  const camera = new THREE.PerspectiveCamera(46, 1, 0.035, 60);
  const pond = new Reflector(new THREE.PlaneGeometry(28, 14, 144, 96), {
    textureWidth: 640,
    textureHeight: 384,
    shader: pondShader,
    multisample: 0,
  });
  pond.rotation.x = -Math.PI / 2;
  pond.position.set(0, -0.32, -6);
  scene.add(pond);
  scene.background = new THREE.Color("#ffefbf");
  const tall = { value: 0 };
  const time = { value: 0 };
  (pond.material as THREE.ShaderMaterial).uniforms.time = time;
  const events = new AbortController();
  let prints: ReturnType<typeof addPrints> | undefined;
  let resizeObserver: ResizeObserver | undefined;
  let frame = 0;
  let hoverFrame = 0;
  function dispose() {
    cancelAnimationFrame(frame);
    frame = 0;
    cancelAnimationFrame(hoverFrame);
    hoverFrame = 0;
    resizeObserver?.disconnect();
    events.abort();
    prints?.dispose();
    pond.dispose();
    pond.geometry.dispose();
    scene.remove(pond);
    scene.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      obj.geometry.dispose();
      if (obj.material.map) textures.add(obj.material.map);
      obj.material.dispose();
    });
    textures.forEach((t) => t.dispose());
    renderer.dispose();
  }

  try {
    const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync("/world/courtyard.glb");
    scene.add(gltf.scene);
    const [brush, contact, art] = await Promise.all(
      ["/world/gouache.png", "/world/contact.png", sleeve].map(async (url) => {
        const texture = await loader.loadAsync(url);
        if (events.signal.aborted) texture.dispose();
        else textures.add(texture);
        return texture;
      }),
    );
    brush.wrapS = brush.wrapT = THREE.RepeatWrapping;
    art.colorSpace = THREE.SRGBColorSpace;
    gltf.scene.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      object.material.dispose();
      const name = object.name;
      const defines: Record<string, number> = { [name.toUpperCase()]: 1 };
      if (name === "Studio" || name === "Table") defines.WOOD = 1;
      object.material = new THREE.ShaderMaterial({
        vertexColors: true,
        side: THREE.DoubleSide,
        defines,
        uniforms: { brush: { value: brush }, contact: { value: contact }, time, tall },
        vertexShader: pigmentVertex,
        fragmentShader: pigmentFragment,
      });
    });
    prints = addPrints(scene, art, refresh);
    const record = prints.label;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const pointer = new THREE.Vector2();
    const ray = new THREE.Raycaster();
    const eye = new THREE.Vector3();
    const aim = new THREE.Vector3();
    const target = new THREE.Vector3();
    const selectable = new Map<string, Station>([
      ["Desk", "Work Desk"],
      ["Games", "Games"],
      ["Turntable", "Turntable"],
    ]);
    // Only the three stations and their printed surfaces can receive a pick.
    const objects = [...gltf.scene.children, ...scene.children].filter((obj) => selectable.has(obj.name));
    const options = { signal: events.signal };
    let station: Station = "Overview";
    let inset = 0;
    let last = 0;
    let initialized = false;
    let width = 0;
    let height = 0;
    let pixelRatio = 0;
    let pointerDirty = false;
    let pointerX = 0;
    let pointerY = 0;
    function updatePointer(clientX: number, clientY: number) {
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (w <= 0 || h <= 0) return false;
      pointer.set((clientX / w) * 2 - 1, 1 - (clientY / h) * 2);
      return true;
    }
    function pickAtPointer() {
      ray.setFromCamera(pointer, camera);
      const hit = ray.intersectObjects(objects)[0];
      return hit && selectable.get(hit.object.name);
    }
    function flushHover() {
      hoverFrame = 0;
      if (!pointerDirty || document.hidden) return;
      pointerDirty = false;
      canvas.style.cursor = updatePointer(pointerX, pointerY) && pickAtPointer() ? "pointer" : "";
    }
    function pause() {
      cancelAnimationFrame(frame);
      frame = 0;
      cancelAnimationFrame(hoverFrame);
      hoverFrame = 0;
      last = 0;
    }
    canvas.addEventListener(
      "click",
      (e) => {
        pointerDirty = false;
        if (!updatePointer(e.clientX, e.clientY)) return;
        const name = pickAtPointer();
        if (name) pick(name);
      },
      options,
    );
    canvas.addEventListener(
      "pointermove",
      (e) => {
        pointerX = e.clientX;
        pointerY = e.clientY;
        pointerDirty = true;
        if (reduced.matches && !document.hidden && !hoverFrame) {
          hoverFrame = requestAnimationFrame(flushHover);
        }
      },
      options,
    );
    canvas.addEventListener(
      "pointerleave",
      () => {
        pointerDirty = false;
        cancelAnimationFrame(hoverFrame);
        hoverFrame = 0;
        pointer.set(0, 0);
        canvas.style.cursor = "";
      },
      options,
    );

    function draw(now: number) {
      frame = 0;
      if (document.hidden) {
        last = 0;
        return;
      }
      const w = canvas.clientWidth,
        h = canvas.clientHeight;
      if (w <= 0 || h <= 0) {
        last = 0;
        return;
      }
      const shouldPick = pointerDirty;
      if (shouldPick) {
        pointerDirty = false;
        updatePointer(pointerX, pointerY);
      }
      const portrait = w <= 700 || h > w;
      const aspect = w / h;
      const overview = station === "Overview";
      const dt = last ? Math.min(0.1, Math.max(0, (now - last) / 1000)) : 0;
      const immediate = !initialized || reduced.matches;
      const amount = immediate ? 1 : 1 - Math.exp(-6.7 * dt);
      const view = views[station];
      eye.fromArray(view.eye);
      aim.fromArray(view.target);
      tall.value = portrait ? 1.82 : 0.06;
      if (overview && portrait) {
        eye.set(1.22, 3.31, 3.84);
        aim.set(0.08, 1.42, -0.2);
      }
      if (overview && !reduced.matches) {
        eye.x += pointer.x * 0.24;
        eye.y += pointer.y * 0.105;
      }
      camera.position.lerp(eye, amount);
      target.lerp(aim, amount);
      camera.lookAt(target);
      inset = THREE.MathUtils.lerp(inset, overview ? 0 : 1, amount);
      camera.fov = THREE.MathUtils.lerp(
        camera.fov,
        portrait ? (2 * Math.atan((overview ? 0.48 : 0.46) / aspect) * 180) / Math.PI : 46,
        amount,
      );
      camera.setViewOffset(w, h, portrait ? 0 : w * 0.14 * inset, portrait ? h * 0.18 * inset : 0, w, h);
      if (!reduced.matches) {
        time.value += dt;
        record.rotation.z = -time.value * 1.45;
      }
      renderer.render(scene, camera);
      if (shouldPick) {
        canvas.style.cursor = pickAtPointer() ? "pointer" : "";
      }
      last = now;
      initialized = true;
      if (canvas.dataset.view !== station && camera.position.distanceToSquared(eye) < 0.0001)
        canvas.dataset.view = station;
      if (!reduced.matches && !document.hidden) frame = requestAnimationFrame(draw);
    }
    function refresh() {
      if (document.hidden || canvas.clientWidth <= 0 || canvas.clientHeight <= 0) {
        pause();
        return;
      }
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(draw);
    }
    function syncSize() {
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (w <= 0 || h <= 0) {
        width = 0;
        height = 0;
        return false;
      }
      const dpr = Math.min(devicePixelRatio, 1.65);
      if (w !== width || h !== height || dpr !== pixelRatio) {
        width = w;
        height = h;
        pixelRatio = dpr;
        renderer.setPixelRatio(dpr);
        renderer.setSize(w, h, false);
      }
      return true;
    }
    function resize() {
      if (!syncSize() || document.hidden) {
        pause();
        return;
      }
      cancelAnimationFrame(frame);
      frame = 0;
      draw(performance.now());
    }
    function onVisibilityChange() {
      if (document.hidden) {
        pause();
        return;
      }
      last = 0;
      if (!syncSize()) return;
      refresh();
    }
    window.addEventListener("resize", resize, options);
    document.addEventListener("visibilitychange", onVisibilityChange, options);
    reduced.addEventListener("change", refresh, options);
    if (!events.signal.aborted && typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver(() => {
        const w = canvas.clientWidth;
        const h = canvas.clientHeight;
        const dpr = Math.min(devicePixelRatio, 1.65);
        if (w <= 0 || h <= 0) {
          width = 0;
          height = 0;
          pause();
          return;
        }
        if (w === width && h === height && dpr === pixelRatio && initialized && (frame || reduced.matches)) return;
        resize();
      });
      resizeObserver.observe(canvas);
    }
    renderer.debug.onShaderError = () => {
      throw new Error("Could not compile courtyard shaders");
    };
    if (!events.signal.aborted) resize();
    return {
      focus(name: Station) {
        station = name;
        refresh();
      },
      artwork(url: string) {
        prints?.artwork(url);
        refresh();
      },
      dispose,
    };
  } catch (error) {
    dispose();
    throw error;
  }
}
