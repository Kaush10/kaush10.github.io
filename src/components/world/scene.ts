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
  let frame = 0;
  function dispose() {
    cancelAnimationFrame(frame);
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
    function point(e: MouseEvent) {
      pointer.set((e.clientX / canvas.clientWidth) * 2 - 1, 1 - (e.clientY / canvas.clientHeight) * 2);
      ray.setFromCamera(pointer, camera);
      const hit = ray.intersectObjects(objects)[0];
      return hit && selectable.get(hit.object.name);
    }
    canvas.addEventListener(
      "click",
      (e) => {
        const name = point(e);
        if (name) pick(name);
      },
      options,
    );
    canvas.addEventListener(
      "pointermove",
      (e) => {
        canvas.style.cursor = point(e) ? "pointer" : "";
      },
      options,
    );
    canvas.addEventListener("pointerleave", () => pointer.set(0, 0), options);

    function draw(now: number) {
      const w = canvas.clientWidth,
        h = canvas.clientHeight;
      const portrait = w <= 700 || h > w;
      const aspect = w / h;
      const overview = station === "Overview";
      const dt = Math.min(0.1, (now - last) / 1000);
      const immediate = !last || reduced.matches;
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
      last = now;
      if (canvas.dataset.view !== station && camera.position.distanceToSquared(eye) < 0.0001)
        canvas.dataset.view = station;
      if (!reduced.matches) frame = requestAnimationFrame(draw);
    }
    function refresh() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(draw);
    }
    function resize() {
      renderer.setPixelRatio(Math.min(devicePixelRatio, 1.65));
      renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
      cancelAnimationFrame(frame);
      draw(performance.now());
    }
    window.addEventListener("resize", resize, options);
    reduced.addEventListener("change", refresh, options);
    renderer.debug.onShaderError = () => {
      throw new Error("Could not compile courtyard shaders");
    };
    resize();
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
