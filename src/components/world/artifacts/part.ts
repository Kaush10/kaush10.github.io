import * as THREE from "three";
import type { ArtifactId, StopId } from "../plaques";

export type Tick = {
  /** Seconds since mount. Frozen under reduced motion. */
  time: number;
  /** Seconds since the last frame, at most 0.05. Infinity means settle at once (reduced motion). */
  dt: number;
  stop: StopId;
};

/** Something the pointer can find. `item` names the piece, such as a case or a disc. */
export type Target = { object: THREE.Object3D; stop: ArtifactId; item?: string };
export type Hit = { item?: string; point: THREE.Vector3; uv?: THREE.Vector2 };

/** One thing in the room that moves or answers. Units are metres. */
export type Part = {
  targets: Target[];
  tick?(tick: Tick): void;
  /** A click while the camera is on this stop. */
  press?(hit: Hit): void;
  /** The pointer moved over this stop, or off it, while the camera is on it. Return true over something to press. */
  hover?(hit: Hit | null): boolean;
  /** A physical key while the camera is on this stop. Return true when it is used. */
  key?(code: string, down: boolean): boolean;
  /** Stop what the scene graph does not own, such as audio. */
  dispose?(): void;
};

/** An unseen box that catches the pointer, given in the space of the part it belongs to. */
export function reachBox(part: THREE.Object3D, size: [number, number, number], at: [number, number, number]) {
  const box = new THREE.Mesh(new THREE.BoxGeometry(...size).translate(...at));
  part.updateWorldMatrix(true, false);
  box.matrixWorld.copy(part.matrixWorld);
  return box;
}
