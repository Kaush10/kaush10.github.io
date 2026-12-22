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

export const FOV = 26;
const tan = Math.tan((FOV * Math.PI) / 360);

const shots: Record<StopId, Shot> = {
  overview: { target: [0.06, 0.2, -0.12], yaw: 0.2, pitch: 0.2, width: 2.75, height: 1.45 },
  keyboard: { target: [0, 0.02, 0.2], yaw: -0.16, pitch: 0.82, width: 0.5, height: 0.24 },
  riduMonitor: { target: [-0.02, 0.2, -0.12], yaw: 0.3, pitch: 0.1, width: 0.5, height: 0.44 },
  thorHandheld: { target: [0.47, 0.085, 0.09], yaw: -0.24, pitch: 0.42, width: 0.33, height: 0.29 },
  turntable: { target: [-0.9, 0.09, -0.06], yaw: 0.34, pitch: 0.5, width: 0.62, height: 0.48 },
  gamesShelf: { target: [0.72, 0.52, -0.32], yaw: -0.26, pitch: 0.06, width: 0.74, height: 0.42 },
  deskIndex: { target: [0.95, 0.07, 0.06], yaw: -0.2, pitch: 0.6, width: 0.46, height: 0.32 },
};

/** A phone looks down the length of the desk, so the row of objects stacks up the screen. */
const portraitOverview: Shot = { target: [-0.02, 0.17, -0.1], yaw: 0.72, pitch: 0.3, width: 1.75, height: 2.1 };

export const isPortrait = ({ width, height }: Size) => width <= 700 || height > width;

export function shotFor(stop: StopId, size: Size): Shot {
  return stop === "overview" && isPortrait(size) ? portraitOverview : shots[stop];
}

/** Camera distance that fits the shot in the uncovered part of the canvas, and the shift that centres it there. */
export function frame(shot: Shot, size: Size, cover: Cover) {
  const freeWidth = Math.max(0.25, (size.width - cover.right) / size.width);
  const freeHeight = Math.max(0.25, (size.height - cover.top - cover.bottom) / size.height);
  const aspect = size.width / size.height;
  return {
    distance: Math.max(shot.height / (2 * tan * freeHeight), shot.width / (2 * tan * aspect * freeWidth)),
    shiftX: cover.right / 2,
    shiftY: (cover.bottom - cover.top) / 2,
  };
}
