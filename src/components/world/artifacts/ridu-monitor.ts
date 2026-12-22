import * as THREE from "three";
import { block, mesh } from "../surfaces";
import type { Artifact, Kit } from "./kit";

export function riduMonitor({ surfaces: s }: Kit): Artifact {
  const object = new THREE.Group();
  object.add(mesh(block(0.4, 0.35, 0.3, 0.03), s.graphite, 0, 0.175, 0));
  return { object };
}
