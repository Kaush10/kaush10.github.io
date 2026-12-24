import type { StopId } from "./plaques";
import { onWall, wallYaw } from "./room";
import plan from "./room.json";

export type Shot = {
  target: [x: number, y: number, z: number];
  /** Radians. Yaw 0 looks straight at the middle wall, positive moves the camera right. */
  yaw: number;
  pitch: number;
  /** Metres that must stay in view around the target. */
  width: number;
  height: number;
  /** Angle of view from top to bottom in degrees. A portrait lens unless the shot is about the room. */
  lens?: number;
  /** How far a drag may turn the view: to either side, down and up. Radians. */
  look: [side: number, down: number, up: number];
};
/** CSS pixels of the canvas that the interface covers. */
export type Cover = { top: number; right: number; bottom: number };
export type Size = { width: number; height: number };

const PORTRAIT_LENS = 26;
const CLOSE: Shot["look"] = [0.5, 0.1, 0.4];
const WALL: Shot["look"] = [0.32, 0.12, 0.14];

const shots: Record<StopId, Shot> = {
  overview: { target: [0.1, 0.36, 0.1], yaw: 0.05, pitch: 0.085, width: 4.75, height: 2.36, lens: 46, look: [0.3, 0.07, 0.12] },
  projects: { target: [-0.125, 0.262, -0.13], yaw: 0.05, pitch: 0.045, width: 0.66, height: 0.6, look: CLOSE },
  keyboard: { target: [-0.135, 0.02, 0.2], yaw: -0.12, pitch: 0.72, width: 0.38, height: 0.22, look: CLOSE },
  rig: { target: [0.665, 0.156, -0.08], yaw: -0.2, pitch: 0.015, width: 0.47, height: 0.35, lens: 38, look: [0.5, 0.05, 0.4] },
  music: { target: onWall("music", 0, 0.27, 0.15), yaw: wallYaw.music - 0.24, pitch: 0.2, width: 1.86, height: 1.1, lens: 33, look: WALL },
  games: { target: onWall("games", 0, 0.52, -0.05), yaw: wallYaw.games + 0.2, pitch: 0.07, width: 1.8, height: 1.44, lens: 33, look: WALL },
};

/** A phone is tall, so it sees less of the walls and more of the floor and the ceiling. */
const upright: Partial<Record<StopId, Shot>> = {
  overview: { target: [-0.06, 0.4, 0], yaw: 0.1, pitch: 0.1, width: 2.35, height: 2.5, lens: 34, look: [0.34, 0.07, 0.12] },
  music: { target: onWall("music", -0.03, 0.27, 0.15), yaw: wallYaw.music - 0.16, pitch: 0.2, width: 1.42, height: 1.05, look: [0.3, 0.1, 0.08] },
  games: { target: onWall("games", 0, 0.66, -0.05), yaw: wallYaw.games + 0.14, pitch: 0.06, width: 1.46, height: 1.2, look: [0.3, 0.1, 0.08] },
};

/** The library shelf from close by, where the spines can be read and a case has room to come out. */
const shelf = (width: number): Shot => ({
  target: onWall("games", 0, plan.library.shelf + 0.14, 0.02), yaw: wallYaw.games + 0.16, pitch: 0.06, width, height: 0.52, lens: 33, look: [0.3, 0.1, 0.1],
});

export const isPortrait = ({ width, height }: Size) => width <= 700 || height > width;

/** `near` steps up to the library when the stop is the games wall. */
export const shotFor = (stop: StopId, size: Size, near = false): Shot =>
  near && stop === "games" ? shelf(isPortrait(size) ? 0.62 : 0.94) : (isPortrait(size) && upright[stop]) || shots[stop];

/**
 * Camera distance that fits the shot in the uncovered part of the canvas, and the shift that centres it there.
 * A tall canvas gets a wider lens. The desk lens would put the camera at the far end of the room.
 */
export function frame({ width, height, lens = PORTRAIT_LENS }: Shot, size: Size, cover: Cover) {
  const freeWidth = Math.max(0.25, (size.width - cover.right) / size.width);
  const freeHeight = Math.max(0.25, (size.height - cover.top - cover.bottom) / size.height);
  const aspect = size.width / size.height;
  const tan = Math.tan((lens * Math.PI) / 360) * Math.max(1, 0.8 / aspect);
  return {
    fov: (Math.atan(tan) * 360) / Math.PI,
    distance: Math.max(height / (2 * tan * freeHeight), width / (2 * tan * aspect * freeWidth)),
    shiftX: cover.right / 2,
    shiftY: (cover.bottom - cover.top) / 2,
  };
}

/** Where the camera stands for a view of `target` from an angle and a distance. */
export function stand([x, y, z]: Shot["target"], yaw: number, pitch: number, distance: number): Shot["target"] {
  const flat = Math.cos(pitch) * distance;
  return [x + Math.sin(yaw) * flat, y + Math.sin(pitch) * distance, z + Math.cos(yaw) * flat];
}

/** A drag pulls freely at first and then against a spring, and never past `limit`. */
export const spring = (pull: number, limit: number) => limit * Math.tanh(pull / limit);
