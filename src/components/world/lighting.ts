import * as THREE from "three";

/** Every light in the room at one moment. */
type Moment = {
  /** 0 is daylight, 1 golden hour, 2 night: the index of a mood in `MOODS`. */
  hour: number;
  /** Towards the sun, or the moon once the sun is down. */
  toSun: THREE.Vector3;
  sun: THREE.Color;
  sunPower: number;
  /** What the window looks out on, and the leaves in front of it. */
  sky: THREE.Color;
  leaves: THREE.Color;
  /** Behind the walls, and the haze that fades into it. */
  air: THREE.Color;
  haze: THREE.Color;
  /** Light from the sky and light that the oak and plaster bounce back. */
  above: THREE.Color;
  below: THREE.Color;
  fill: number;
  reflections: number;
  lamp: number;
  shade: number;
  dust: THREE.Color;
};

const towards = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).normalize();
const paint = (color: string) => new THREE.Color(color);

/** The evening, in order. The sun is down for a moment between golden hour and moonlight. */
export const evening: readonly Moment[] = [
  {
    hour: 0,
    // Late afternoon: low enough to rake the plaster and throw the window across it.
    toSun: towards(-1, 0.44, 0.62),
    sun: paint("#ffd8ab"),
    sunPower: 5.8,
    sky: paint("#fff3d8"),
    leaves: paint("#7c8a5a"),
    air: paint("#cdb797"),
    haze: paint("#e0c7a0"),
    above: paint("#cddcf0"),
    below: paint("#c99a6c"),
    fill: 0.6,
    reflections: 0.7,
    lamp: 0.34,
    shade: 0.85,
    dust: new THREE.Color(1, 0.86, 0.62),
  },
  {
    hour: 1,
    toSun: towards(-1, 0.29, 0.5),
    sun: paint("#ff9d4e"),
    sunPower: 5.6,
    sky: paint("#ffb768"),
    leaves: paint("#5e4f28"),
    air: paint("#b98654"),
    haze: paint("#d9965a"),
    above: paint("#c0a8bc"),
    below: paint("#d07f3c"),
    fill: 0.38,
    reflections: 0.34,
    lamp: 0.6,
    shade: 1.05,
    dust: new THREE.Color(1.2, 0.72, 0.36),
  },
  {
    hour: 1.5,
    toSun: towards(-1, 0.12, 0.5),
    sun: paint("#ff7a4a"),
    sunPower: 0,
    sky: paint("#8a5a6e"),
    leaves: paint("#2c2426"),
    air: paint("#4d3c44"),
    haze: paint("#5a4248"),
    above: paint("#8a83b4"),
    below: paint("#7a4e38"),
    fill: 0.4,
    reflections: 0.16,
    lamp: 1.1,
    shade: 1.3,
    dust: new THREE.Color(0.4, 0.28, 0.3),
  },
  {
    hour: 2,
    toSun: towards(-1, 0.56, 0.66),
    sun: paint("#6f93f0"),
    sunPower: 0.42,
    sky: paint("#1b2748"),
    leaves: paint("#10161c"),
    air: paint("#171a26"),
    haze: paint("#151a2a"),
    above: paint("#4a66b8"),
    below: paint("#4a3428"),
    fill: 0.36,
    reflections: 0.2,
    lamp: 1.3,
    shade: 1,
    dust: new THREE.Color(0.24, 0.28, 0.4),
  },
];

/** The two moments around `hour`, and how far it is from the first to the second. */
export function between(hour: number) {
  const later = evening.findIndex((moment) => moment.hour > hour);
  const to = later < 0 ? evening.length - 1 : Math.max(1, later);
  const [a, b] = [evening[to - 1], evening[to]];
  return { a, b, t: THREE.MathUtils.clamp((hour - a.hour) / (b.hour - a.hour), 0, 1) };
}

/**
 * Critically damped, so a goal picked mid-move bends the path instead of restarting it.
 * At dt = Infinity it lands on the goal.
 */
export function glide(at: number, speed: number, goal: number, rate: number, dt: number): [at: number, speed: number] {
  if (dt === Infinity) return [goal, 0];
  const decay = Math.exp(-rate * dt);
  const gap = at - goal;
  const lean = speed + rate * gap;
  return [goal + (gap + lean * dt) * decay, (speed - rate * lean * dt) * decay];
}
