import * as THREE from "three";
import { block, mesh } from "../surfaces";
import type { Artifact, Kit } from "./kit";

export function deskIndex({ surfaces: s }: Kit): Artifact {
  const object = new THREE.Group();
  object.add(mesh(block(0.34, 0.03, 0.24, 0.004), s.paper, 0, 0.015, 0));
  return { object };
}
