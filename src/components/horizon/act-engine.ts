// How a scroll becomes a place in the three acts. The browser owns the scroll
// position. This owns the picture's, which follows on a critically damped
// spring, and decides which act a gesture is on its way to. It knows
// nothing of the DOM: act-scroll.ts feeds it. Places are in acts, 0..2.

export type Act = 0 | 1 | 2;
export const LAST_ACT = 2;

/** Moving less than this is drift. Moving more is a decision to leave the act. */
const DECISIVE_PX = 32;
/** A finger still going this fast as it lifts, in px per ms, has flicked. A flick only has to move this far. */
const FLICK = 0.3;
const FLICK_PX = 10;
/** A finger that hasn't scrolled for this long before it lifts had stopped. */
const STOPPED_MS = 50;
/** A gesture that slows to this share of its top speed is coasting. */
const COASTING = 0.5;
/** Speeding up past twice the slowest coast, and by this much, is a new push. In px per ms. */
const PUSH_MARGIN = 0.1;
/** Speed is averaged over about this long. */
const SPEED_MEMORY_MS = 30;
const ARRIVED = 0.02;
/** This near an act, it already counts as reached for a push as strong as this share of the one before. */
const NEARLY = 0.15;
const STRONG = 0.4;

/** The spring's rate, in radians per second: tightest under a finger, tight under any other moving scroll, soft on the way in to an act. */
const GRIP = 45;
const FOLLOW = 20;
const LAND = 7.5;

const clamp = (n: number) => Math.min(LAST_ACT, Math.max(0, n));

/** The first act past a place in a direction. */
export function nextAct(place: number, direction: number): Act {
  return clamp(direction > 0 ? Math.floor(place + ARRIVED) + 1 : Math.ceil(place - ARRIVED) - 1) as Act;
}

/** The act nearest a place, except that a decisive move always reaches at least the next one. */
export function restingAct(from: number, to: number, decisive: number): Act {
  const nearest = Math.round(to);
  if (Math.abs(to - from) < decisive) return clamp(nearest) as Act;
  const next = nextAct(from, to - from);
  return clamp(to > from ? Math.max(next, nearest) : Math.min(next, nearest)) as Act;
}

type Pace = { speed: number; time: number };

/** Takes a scroll into a running speed, in px per ms. */
function track(pace: Pace, px: number, time: number) {
  const elapsed = Math.max(1, time - pace.time);
  pace.time = time;
  pace.speed += (px / elapsed - pace.speed) * (1 - Math.exp(-elapsed / SPEED_MEMORY_MS));
}

export class ActEngine {
  /** Where the picture is, and its speed in acts per second. */
  at: number;
  velocity = 0;
  /** Where the picture is going: the scroll while it moves, then the act it is landing on. */
  goal: number;
  landing: Act | null = null;

  private length: number;
  private scroll: number;
  /** How far the picture's path is ahead of the scroll, in px, until the scroll is next placed. */
  private offset = 0;
  /** Where the gesture set out from, and the furthest it has got. */
  private from: number;
  private furthest: number;
  /** A finger let go: whatever still scrolls is momentum, until rest(). */
  private released = false;
  private gesture: (Pace & { top: number; slowest: number }) | null = null;
  private finger: Pace | null = null;

  /** Every visit sets out from the top, so a scroll made before this existed still has a direction. */
  constructor(length: number, scroll: number) {
    this.length = length;
    this.scroll = scroll;
    this.from = 0;
    this.at = this.goal = this.furthest = clamp(scroll / length);
  }

  /** How far the picture still is from the act it is landing on. */
  private get left() {
    return this.landing === null ? Infinity : Math.abs(this.at - this.landing);
  }

  private get decisive() {
    return DECISIVE_PX / this.length;
  }

  /** A wheel turned. The scrolls that follow belong to a gesture, until rest(). */
  wheel(time: number) {
    if (this.gesture) return;
    this.gesture = { speed: 0, time, top: 0, slowest: 0 };
    if (this.landing !== null && this.left > ARRIVED) return;
    this.landing = null;
    this.from = this.at;
  }

  /** A finger came down. The picture stays under it until release(). */
  hold(time: number) {
    this.finger = { speed: 0, time };
    this.from = this.furthest = this.landing ?? this.at;
  }

  /** The finger let go, which settles where the picture is going. */
  release(time: number) {
    const { finger } = this;
    this.finger = null;
    const flicked = finger && time - finger.time < STOPPED_MS && Math.abs(finger.speed) > FLICK && finger.speed * (this.goal - this.from) > 0;
    if (this.landing === null) this.land(restingAct(this.from, this.goal, flicked ? FLICK_PX / this.length : this.decisive));
    this.released = true;
  }

  /** The browser scrolled to y. */
  scrolled(y: number, time: number) {
    const before = this.scroll;
    if (y === before) return;
    this.scroll = y;
    if (this.released) return;
    const g = this.gesture;
    if (!g) {
      // A finger, the scrollbar or the browser itself: follow it exactly.
      if (this.finger) track(this.finger, y - before, time);
      this.offset = 0;
      // It sets out from the act the last one landed on.
      if (this.landing !== null) this.from = this.furthest = this.landing;
      this.landing = null;
      this.goal = clamp(y / this.length);
      const turned = (this.goal - this.furthest) * (this.furthest - this.from) < 0;
      if (turned && Math.abs(this.goal - this.furthest) < this.decisive) return;
      if (turned) this.from = this.furthest;
      this.furthest = this.goal;
      return;
    }

    track(g, y - before, time);
    const speed = Math.abs(g.speed);

    if (this.landing !== null) {
      // Coasting moves the scroll, but the picture already knows where it is
      // going. Only a new push moves it on: back at any time, further once it
      // is there or nearly. A bump in the coasting is neither.
      const turned = g.speed * (this.landing - this.from) < 0;
      g.slowest = turned ? 0 : Math.min(g.slowest, speed);
      const ready = turned || this.left < ARRIVED || (this.left < NEARLY && speed > g.top * STRONG);
      if (!ready || speed < 2 * g.slowest + PUSH_MARGIN) return;
      this.from = turned ? this.at : this.landing;
      this.offset = this.from * this.length - before;
      this.landing = null;
      g.top = speed;
    }
    this.goal = clamp((y + this.offset) / this.length);
    g.top = Math.max(g.top, speed);
    if (speed < g.top * COASTING && Math.abs(this.goal - this.from) >= this.decisive) {
      this.land(restingAct(this.from, this.goal, this.decisive));
      g.slowest = speed;
    }
  }

  private land(act: Act) {
    this.landing = this.goal = act;
  }

  /** The gesture went quiet. Returns where the scroll belongs, in px. */
  rest(): number {
    if (this.landing === null) this.land(restingAct(this.from, this.goal, this.decisive));
    return this.place();
  }

  /** Go to an act, or by a number of acts from where the picture is headed. Returns where the scroll belongs, in px. */
  goTo(act: Act): number {
    this.from = this.at;
    this.land(act);
    return this.place();
  }
  goBy(step: number): number {
    const base = this.landing ?? nextAct(this.goal, step) - Math.sign(step);
    return this.goTo(clamp(base + step) as Act);
  }

  /** The acts changed length. Returns where the scroll belongs to keep the same place, in px. */
  resize(length: number): number {
    this.length = length;
    return this.place();
  }

  private place(): number {
    this.gesture = null;
    this.released = false;
    this.offset = 0;
    this.scroll = Math.round(this.goal * this.length);
    return this.scroll;
  }

  /** Where the browser really put the scroll, which it rounds to device pixels. Hearing of it later must not look like a new scroll. */
  placed(y: number) {
    this.scroll = y;
  }

  /** Moves the picture on by some seconds. Returns false once it is still. */
  step(seconds: number): boolean {
    const away = this.at - this.goal;
    if (Math.abs(away) < 1e-4 && Math.abs(this.velocity) < 1e-3) {
      this.at = this.goal;
      this.velocity = 0;
      return false;
    }
    // Coming in too fast for the soft landing, it brakes harder instead of running past.
    const rate = this.landing === null ? (this.finger ? GRIP : FOLLOW) : Math.max(LAND, away ? -this.velocity / away : 0);
    // The exact solution, so it lands the same at any frame rate.
    const push = this.velocity + rate * away;
    const decay = Math.exp(-rate * seconds);
    this.at = this.goal + (away + push * seconds) * decay;
    this.velocity = (this.velocity - rate * push * seconds) * decay;
    return true;
  }
}
