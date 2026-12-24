import plan from "./room.json";

type Point = [x: number, y: number, z: number];
export type Side = "music" | "games";

const [SIN, COS] = [Math.sin(plan.splay), Math.cos(plan.splay)];

/** The way a side wall faces, as a camera yaw. A camera at this yaw looks straight at it. */
export const wallYaw = { music: Math.PI / 2 - plan.splay, games: plan.splay - Math.PI / 2 };

/** A point on a side wall in the room: along the wall to the right, up, and out of the wall. */
export function onWall(side: Side, along: number, up: number, out: number): Point {
  const way = side === "music" ? -1 : 1;
  const depth = plan.stations[side] + along * way;
  return [way * (plan.corner + SIN * depth - COS * out), up, plan.wall + COS * depth + SIN * out];
}

/** How far a point stands from the nearest wall, the floor or the ceiling. Less than zero is outside. */
export function clearance([x, y, z]: Point) {
  const back = z - plan.wall;
  return Math.min(back, COS * plan.reach - back, y - plan.floor, plan.soffit - y, COS * (plan.corner - Math.abs(x)) + SIN * back);
}
