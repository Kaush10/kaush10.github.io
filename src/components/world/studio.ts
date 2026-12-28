import * as THREE from "three";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { loadImage } from "./artifacts/print";
import { createMaterials, type Zone } from "./materials";

const FOLDER = "/world/models/";
const FILES = ["room", "furniture", "desk", "rig", "keyboard", "music", "games"] as const;
/** Parts that move or change their picture keep a node of their own. Everything else is merged by material. */
const MOVES = /^(key-|fan-|pump|platter|arm|sleeve-art|deck-lamp|player-lamp|oled|disc|lid|cd-|hero-|case-|bookend-|screen|strip-screen|vu|needle-|keyglow|city-)/;
/** Their pictures come from the page. */
const PRINTED = new Set(["cover", "screen", "city", "signal"]);

/** What stands on a side wall hangs in the tree under a frame that is named after it. */
const zoneOf = (names: string[]): Zone => (["music", "games"] as const).find((side) => names.some((name) => name === side || name.startsWith(`side-${side}`))) ?? "desk";

function ancestry(object: THREE.Object3D) {
  const names: string[] = [];
  for (let at: THREE.Object3D | null = object; at?.parent; at = at.parent) names.push(at.name);
  return names;
}

async function sheet(name: string, signal?: AbortSignal) {
  const texture = new THREE.Texture(await loadImage(`${FOLDER}${name}.webp`, signal));
  texture.needsUpdate = true;
  // glTF counts v from the top.
  texture.flipY = false;
  texture.colorSpace = THREE.NoColorSpace;
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  return texture;
}

/** Load every model and sort it into a few merged meshes and the parts that move. */
export async function loadStudio(scene: THREE.Scene, parent?: AbortSignal) {
  parent?.throwIfAborted();
  const requests = new AbortController();
  const { signal } = requests;
  const cancel = () => requests.abort(parent?.reason);
  parent?.addEventListener("abort", cancel, { once: true });
  const draco = new DRACOLoader().setDecoderPath("/world/draco/");
  const loader = new GLTFLoader().setDRACOLoader(draco);
  const bitmaps = new Set<ImageBitmap>();
  const closeImages = () => bitmaps.forEach((image) => image.close());
  const models = FILES.map(async (name) => {
    const response = await fetch(`${FOLDER}${name}.glb`, { signal });
    if (!response.ok) {
      void response.body?.cancel().catch(() => {});
      throw new Error(`Could not load ${name}`);
    }
    const bytes = await response.arrayBuffer();
    signal.throwIfAborted();
    const { scene: root } = await loader.parseAsync(bytes, FOLDER);
    root.updateMatrixWorld(true);
    const meshes: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[] = [];
    // A glTF image can belong to several textures. Texture.dispose only frees its GPU copy.
    root.traverse((mesh) => {
      if (!(mesh instanceof THREE.Mesh)) return;
      meshes.push(mesh);
      for (const value of Object.values(mesh.material)) {
        if (value instanceof THREE.Texture && value.image?.close) bitmaps.add(value.image);
      }
    });
    return { root, meshes };
  });
  const loads = [sheet("light-a", signal), sheet("light-b", signal), ...models] as const;
  // A sibling parse can still start a decoder worker after the first rejection.
  const drained = Promise.allSettled(loads).then(() => draco.dispose());
  try {
    const [a, b, ...files] = await Promise.all(loads);
    signal.throwIfAborted();
    const materials = createMaterials({ a, b });
    const meshes = files.flatMap((file) => file.meshes);
    for (const mesh of meshes) materials.learn(mesh.material);

    const blank = new THREE.MeshBasicMaterial({ color: 0x000000 });
    const piles = new Map<THREE.Material, THREE.BufferGeometry[]>();
    for (const mesh of meshes) {
      const names = ancestry(mesh);
      const { geometry } = mesh;
      const { name } = mesh.material;
      const baked = geometry.hasAttribute("uv1") ? "sheet" : "corners";
      const zone = zoneOf(names);
      if (names.some((each) => MOVES.test(each))) {
        mesh.material = (PRINTED.has(name) ? blank : materials.surface(name, baked, zone, name === "cap" || names[0].startsWith("key-"))) as THREE.MeshStandardMaterial;
        continue;
      }
      const material = materials.surface(name, baked, zone);
      if (!(material as THREE.MeshStandardMaterial).map) geometry.deleteAttribute("uv");
      geometry.applyMatrix4(mesh.matrixWorld);
      piles.set(material, [...(piles.get(material) ?? []), geometry]);
      // What hangs on a merged part stays where it is.
      [...mesh.children].forEach((child) => mesh.parent!.attach(child));
      mesh.removeFromParent();
    }
    for (const [material, pile] of piles) {
      const mesh = new THREE.Mesh(mergeGeometries(pile), material);
      // Parts are found by name, so a merged pile must never have the name of one.
      mesh.name = `merged ${material.name}`;
      mesh.matrixAutoUpdate = false;
      pile.forEach((geometry) => geometry.dispose());
      scene.add(mesh);
    }
    files.forEach(({ root }) => scene.add(root));

    return {
      materials,
      /** A part by the name it has in assets/blender. */
      part(name: string) {
        const found = scene.getObjectByName(name);
        if (!found) throw new Error(`The studio has no part called ${name}`);
        return found;
      },
      /** The mesh of a part that is one flat piece, such as a screen or a cover. */
      face(name: string) {
        const found = scene.getObjectByName(name);
        if (!(found instanceof THREE.Mesh)) throw new Error(`The studio has no face called ${name}`);
        return found as THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
      },
      dispose() {
        scene.traverse((object) => {
          if (object instanceof THREE.Mesh && !(object instanceof THREE.BatchedMesh)) object.geometry.dispose();
        });
        blank.dispose();
        materials.dispose();
        closeImages();
      },
    };
  } catch (error) {
    cancel();
    void drained.then(closeImages);
    throw error;
  } finally {
    parent?.removeEventListener("abort", cancel);
  }
}
export type Studio = Awaited<ReturnType<typeof loadStudio>>;
