import * as THREE from "three";
import { block, mesh } from "../surfaces";
import type { Artifact, Kit } from "./kit";

export function gamesShelf({ surfaces: s }: Kit): Artifact {
  const object = new THREE.Group();
  object.add(mesh(block(0.66, 0.022, 0.16), s.walnut, 0, 0, 0.08), mesh(block(0.135, 0.19, 0.02), s.charcoal, -0.2, 0.106, 0.08));
  return { object };
}
