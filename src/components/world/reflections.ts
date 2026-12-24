import * as THREE from "three";
import type { Materials, Zone } from "./materials";
import { onWall } from "./room";

const SPOTS: Record<Zone, [number, number, number]> = {
  desk: [0.05, 0.42, 0.75],
  music: onWall("music", 0, 0.42, 0.9),
  games: onWall("games", 0, 0.55, 0.8),
};
const ZONES = Object.keys(SPOTS) as Zone[];

/** Photographs of the room from the middle of each zone, for everything that shines. */
export function createReflections(renderer: THREE.WebGLRenderer, scene: THREE.Scene, materials: Materials, size: number) {
  const generator = new THREE.PMREMGenerator(renderer);
  const shots = new Map<Zone, THREE.WebGLRenderTarget>();
  let stale: Zone[] = [];
  const position = new THREE.Vector3();
  // Three builds a shader for a reflection of one size, so an empty one of that size has to be there first.
  const nothing = generator.fromScene(new THREE.Scene(), 0, 0.05, 20, { size });
  ZONES.forEach((zone) => materials.reflect(zone, nothing.texture));

  function shoot(zone: Zone) {
    materials.shared.mirrorPlane.value.y = 0;
    const shot = generator.fromScene(scene, 0, 0.05, 20, { size, position: position.set(...SPOTS[zone]) });
    materials.reflect(zone, shot.texture);
    shots.get(zone)?.dispose();
    shots.set(zone, shot);
  }
  return {
    /** The light has changed. */
    invalidate() {
      stale = [...ZONES];
    },
    /** One zone per call keeps a change of mood smooth. `all` finishes at once. */
    update(all: boolean) {
      do {
        const zone = stale.shift();
        if (!zone) return;
        shoot(zone);
      } while (all);
    },
    dispose() {
      nothing.dispose();
      shots.forEach((shot) => shot.dispose());
      generator.dispose();
    },
  };
}

/** The room upside down, as a table top sees it. Small and mipmapped, because lacquer blurs what it mirrors. */
export function createMirror(renderer: THREE.WebGLRenderer, scene: THREE.Scene, { shared }: Materials) {
  const target = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter,
  });
  const camera = new THREE.PerspectiveCamera();
  camera.matrixAutoUpdate = camera.matrixWorldAutoUpdate = false;
  const flip = new THREE.Matrix4();
  const plane = new THREE.Plane();
  const clip = new THREE.Vector4();
  const corner = new THREE.Vector4();
  shared.mirror.value = target.texture;

  return {
    size(width: number, height: number) {
      target.setSize(Math.max(1, width >> 1), Math.max(1, height >> 1));
    },
    /** `height` is the surface to look from, or null for none. */
    render(from: THREE.PerspectiveCamera, height: number | null) {
      shared.mirrorPlane.value.set(height ?? 0, 0);
      if (height === null) return;
      flip.set(1, 0, 0, 0, 0, -1, 0, 2 * height, 0, 0, 1, 0, 0, 0, 0, 1);
      from.updateMatrixWorld();
      // A mirrored camera would turn every triangle inside out, so its own y is mirrored back.
      camera.matrixWorld.multiplyMatrices(flip, from.matrixWorld).scale(new THREE.Vector3(1, -1, 1));
      camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
      camera.projectionMatrix.copy(from.projectionMatrix);
      const [m, n] = [camera.projectionMatrix.elements, from.projectionMatrix.elements];
      m[9] = -n[9];
      // Cut away what stands below the surface by leaning the near plane onto it.
      plane.set(new THREE.Vector3(0, 1, 0), -height - 0.0005).applyMatrix4(camera.matrixWorldInverse);
      clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
      corner.set((Math.sign(clip.x) + m[8]) / m[0], (Math.sign(clip.y) + m[9]) / m[5], -1, (1 + m[10]) / m[14]);
      clip.multiplyScalar(2 / clip.dot(corner));
      m[2] = clip.x;
      m[6] = clip.y;
      m[10] = clip.z + 1;
      m[14] = clip.w;
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      shared.mirrorView.value
        .set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
        .multiply(camera.projectionMatrix)
        .multiply(camera.matrixWorldInverse);
      // A picture cannot be read while it is drawn.
      shared.mirror.value = null;
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      shared.mirror.value = target.texture;
      shared.mirrorPlane.value.y = 1;
    },
    dispose: () => target.dispose(),
  };
}
