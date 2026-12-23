import type * as THREE from "three";
import type { Surfaces } from "../surfaces";
import type { GameThemes } from "./game-themes";

export type Kit = {
  surfaces: Surfaces;
  /** Ask for a frame after an async load. The loop is asleep under reduced motion. */
  refresh(): void;
  /** Start or stop the record. The page owns this state so the card and the deck agree. */
  toggleDeck(): void;
  /** Which game is selected and which theme plays. The shelf and its label share it. */
  themes: GameThemes;
};

export type Tick = {
  /** Seconds since mount. Frozen under reduced motion. */
  time: number;
  /** Seconds since the last frame, at most 0.05. Infinity means settle at once (reduced motion). */
  dt: number;
  /** How far night has fallen, 0 to 1. Things that light themselves turn up with it. */
  dark: number;
  /** The camera is on this artifact. */
  focused: boolean;
  /** Pointer in -1..1, 0,0 when it is off the canvas. */
  pointer: { x: number; y: number };
};

/**
 * One object in the room. `object` stands on y = 0, centred on its footprint, and faces +z.
 * Units are metres. The stage places it, lights it, picks it and disposes its geometry,
 * materials and textures.
 */
export type Artifact = {
  object: THREE.Group;
  /** Advance the animation. Return true while a shadow-casting part is moving. */
  tick?(tick: Tick): boolean;
  /** A click on the artifact while the camera is on it. */
  press?(hit: THREE.Intersection): void;
  /** The pointer moved over the artifact, or off it, while the camera is on it. */
  hover?(hit: THREE.Intersection | null): void;
  /** A physical key while the camera is on it. Return true when it is used. */
  key?(code: string, down: boolean): boolean;
  /** Stop what the scene graph does not own, such as audio. */
  dispose?(): void;
};

/** Frame-rate independent approach. At dt = Infinity it lands on the target. */
export const ease = (from: number, to: number, rate: number, dt: number) =>
  from + (to - from) * (1 - Math.exp(-rate * dt));
