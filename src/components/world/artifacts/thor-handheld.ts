import * as THREE from "three";
import { block, mesh } from "../surfaces";
import type { Artifact, Kit } from "./kit";

export function thorHandheld({ surfaces: s }: Kit): Artifact {
  const object = new THREE.Group();
  object.add(mesh(block(0.26, 0.02, 0.15, 0.008), s.graphite, 0, 0.01, 0.05), mesh(block(0.26, 0.15, 0.014, 0.006), s.graphite, 0, 0.1, -0.04));
  return { object };
}
