import * as THREE from "three";
import { block, mesh } from "../surfaces";
import type { Artifact, Kit } from "./kit";

export type Deck = Artifact & {
  /** Put this image on the sleeve and the record label. */
  artwork(url: string): void;
  /** Lower the arm and run the platter, or lift it and let the platter coast. */
  spin(on: boolean): void;
};

export function turntable({ surfaces: s, toggleDeck }: Kit): Deck {
  const object = new THREE.Group();
  object.add(mesh(block(0.45, 0.09, 0.35, 0.006), s.walnut, 0, 0.055, 0));
  return { object, press: toggleDeck, artwork() {}, spin() {} };
}
