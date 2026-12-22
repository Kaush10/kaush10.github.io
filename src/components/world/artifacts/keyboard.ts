import * as THREE from "three";
import { block, mesh } from "../surfaces";
import type { Artifact, Kit } from "./kit";

export function keyboard({ surfaces: s }: Kit): Artifact {
  const object = new THREE.Group();
  object.add(mesh(block(0.42, 0.03, 0.16, 0.008), s.aluminium, 0, 0.015, 0));
  return { object };
}
