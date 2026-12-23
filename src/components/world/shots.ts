import type { StopId } from "./plaques";

export type Shot = {
  target: [x: number, y: number, z: number];
  /** Radians. Yaw 0 looks straight at the wall, positive moves the camera right. */
  yaw: number;
  pitch: number;
  /** Metres that must stay in view around the target. */
  width: number;
  height: number;
};
/** CSS pixels of the canvas that the interface covers. */
export type Cover = { top: number; right: number; bottom: number };
type Size = { width: number; height: number };

/** Half-height of the view one metre away, through a portrait lens of 26 degrees. */
const LENS = Math.tan((26 * Math.PI) / 360);

const shots: Record<StopId, Shot> = {
  overview: { target: [0, 0.4, -0.2], yaw: 0, pitch: 0.075, width: 4.62, height: 2 },
  projects: { target: [-0.125, 0.262, -0.13], yaw: 0.05, pitch: 0.045, width: 0.66, height: 0.6 },
  keyboard: { target: [-0.135, 0.02, 0.2], yaw: -0.12, pitch: 0.72, width: 0.38, height: 0.22 },
  rig: { target: [0.665, 0.152, -0.1], yaw: 0.3, pitch: 0.12, width: 0.5, height: 0.4 },
  music: { target: [-1.6, 0.1, -0.2], yaw: 0.14, pitch: 0.36, width: 1.3, height: 0.62 },
  games: { target: [1.64, 0.56, -0.3], yaw: -0.14, pitch: 0.03, width: 1.24, height: 1.08 },
};

/** A phone sees the desk, with a slice of the music and the games on either side. */
const portraitOverview: Shot = { target: [0.04, 0.42, -0.2], yaw: 0, pitch: 0.09, width: 1.95, height: 1.9 };

export const isPortrait = ({ width, height }: Size) => width <= 700 || height > width;

export function shotFor(stop: StopId, size: Size): Shot {
  return stop === "overview" && isPortrait(size) ? portraitOverview : shots[stop];
}

/**
 * Camera distance that fits the shot in the uncovered part of the canvas, and the shift that centres it there.
 * A tall canvas gets a wider lens. The desk lens would put the camera at the far end of the room.
 */
export function frame(shot: Shot, size: Size, cover: Cover) {
  const freeWidth = Math.max(0.25, (size.width - cover.right) / size.width);
  const freeHeight = Math.max(0.25, (size.height - cover.top - cover.bottom) / size.height);
  const aspect = size.width / size.height;
  const tan = LENS * Math.max(1, 0.8 / aspect);
  return {
    fov: (Math.atan(tan) * 360) / Math.PI,
    distance: Math.max(shot.height / (2 * tan * freeHeight), shot.width / (2 * tan * aspect * freeWidth)),
    shiftX: cover.right / 2,
    shiftY: (cover.bottom - cover.top) / 2,
  };
}
