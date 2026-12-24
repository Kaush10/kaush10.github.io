import * as THREE from "three";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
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

async function sheet(name: string) {
  const texture = await new THREE.TextureLoader().loadAsync(`${FOLDER}${name}.webp`);
  // glTF counts v from the top.
  texture.flipY = false;
  texture.colorSpace = THREE.NoColorSpace;
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  return texture;
}

/** Load every model and sort it into a few merged meshes and the parts that move. */
export async function loadStudio(scene: THREE.Scene) {
  const draco = new DRACOLoader().setDecoderPath("/world/draco/").preload();
  const loader = new GLTFLoader().setDRACOLoader(draco);
  try {
    const [a, b, ...files] = await Promise.all([
      sheet("light-a"), sheet("light-b"), ...FILES.map((name) => loader.loadAsync(`${FOLDER}${name}.glb`)),
    ]);
    const materials = createMaterials({ a, b });
    const meshes = files.flatMap(({ scene: root }) => {
      root.updateMatrixWorld(true);
      const found: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[] = [];
      root.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return;
        materials.learn(object.material);
        found.push(object);
      });
      return found;
    });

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
    files.forEach(({ scene: root }) => scene.add(root));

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
        blank.dispose();
        materials.dispose();
      },
    };
  } finally {
    draco.dispose();
  }
}
export type Studio = Awaited<ReturnType<typeof loadStudio>>;
