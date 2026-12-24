// How a gesture becomes a place in the three acts. A wheel or trackpad scrolls
// the browser and the picture follows on a spring. A finger, on the stage or on
// the rail, moves the picture itself and the scroll follows. Either way this
// decides which act the gesture is on its way to. It knows nothing of the DOM:
// act-scroll.ts feeds it. Places are in acts, 0..2.

export type Act = 0 | 1 | 2;
export const LAST_ACT = 2;

/** Moving less than this is drift. Moving more is a decision to leave the act. */
const DECISIVE_PX = 32;
/** A finger still going this fast as it lifts, in px per ms, has flicked. A flick only has to move this far. */
const FLICK = 0.3;
const FLICK_PX = 10;
/** A finger that hasn't moved for this long before it lifts had stopped. */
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
const GRIP = 90;
const FOLLOW = 20;
const LAND = 7.5;
/** Let go of on the rail, the picture springs to its act: this fast, and loose enough to run past it once. */
const BOUNCE = 13;
const BOUNCE_DAMPING = 0.55;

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
/** A finger's path in acts: the act it took hold of, where it last set out or turned back from, and how far it has got. */
type Finger = Pace & { start: number; from: number; path: number; furthest: number };

/** Takes a move into a running speed, in px per ms. */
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

  private bouncing = false;
  private length: number;
  private scroll: number;
  /** How far the picture's path is ahead of the scroll, in px, until the scroll is next placed. */
  private offset = 0;
  /** Where the scroll set out from. */
  private from = 0;
  /** Nothing has landed yet, so a scroll made before this existed still counts from the top. */
  private fresh = true;
  private gesture: (Pace & { top: number; slowest: number }) | null = null;
  private finger: Finger | null = null;

  constructor(length: number, scroll: number) {
    this.length = length;
    this.scroll = scroll;
    this.at = this.goal = clamp(scroll / length);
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

  /** A finger took hold. The picture stays under it until release() or letGo(). */
  hold(time: number) {
    const start = this.landing ?? this.at;
    this.finger = { speed: 0, time, start, from: start, path: start, furthest: start };
    this.goal = this.at;
    this.landing = null;
    this.gesture = null;
    this.offset = 0;
  }

  /** The finger moved the page by some px, as a scroll would. Returns where the scroll belongs, in px. */
  drag(px: number, time: number): number {
    const f = this.finger!;
    track(f, px, time);
    this.goal = clamp(this.goal + px / this.length);
    f.path = clamp(f.path + px / this.length);
    const turned = (f.path - f.furthest) * (f.furthest - f.from) < 0;
    if (!turned || Math.abs(f.path - f.furthest) >= this.decisive) {
      if (turned) f.from = f.furthest;
      f.furthest = f.path;
    }
    return this.sync();
  }

  /** The finger is on the rail, at a place. Returns where the scroll belongs, in px. */
  scrub(place: number): number {
    this.goal = clamp(place);
    return this.sync();
  }

  /** The finger left the stage: on to the next act its way, never further, or back. Returns where the scroll belongs, in px. */
  release(time: number): number {
    const { start, from, path, speed, time: moved } = this.finger!;
    const way = Math.sign(path - from);
    const flicked = time - moved < STOPPED_MS && speed * way > FLICK;
    const enough = flicked ? FLICK_PX / this.length : this.decisive;
    if ((path - from) * way < enough) this.land(Math.round(from) as Act);
    // Taken back, it returns to where it started. Taken back past that, it goes on.
    else this.land(nextAct((path - start) * way < enough ? from : start, way));
    return this.place();
  }

  /** The finger left the rail: the picture springs into the nearest act. Returns where the scroll belongs, in px. */
  letGo(): number {
    this.land(Math.round(this.goal) as Act);
    this.bouncing = true;
    return this.place();
  }

  /** The browser scrolled to y. */
  scrolled(y: number, time: number) {
    const before = this.scroll;
    if (y === before) return;
    this.scroll = y;
    if (this.finger) return;
    const g = this.gesture;
    if (!g) {
      // The scrollbar or the browser itself: follow it exactly. It has no
      // direction of its own, so it rests on the nearest act.
      this.offset = 0;
      this.landing = null;
      this.goal = clamp(y / this.length);
      if (!this.fresh) this.from = this.goal;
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
    this.fresh = this.bouncing = false;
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
    this.gesture = this.finger = null;
    this.offset = 0;
    return this.sync();
  }

  private sync(): number {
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
    // Both springs use the exact solution, so they land the same at any frame rate.
    if (this.bouncing && this.landing !== null) {
      const slow = BOUNCE * BOUNCE_DAMPING;
      const swing = BOUNCE * Math.sqrt(1 - BOUNCE_DAMPING ** 2);
      const push = (this.velocity + slow * away) / swing;
      const [sin, cos] = [Math.sin(swing * seconds), Math.cos(swing * seconds)];
      const decay = Math.exp(-slow * seconds);
      this.at = this.goal + (away * cos + push * sin) * decay;
      this.velocity = ((push * swing - slow * away) * cos - (away * swing + slow * push) * sin) * decay;
      return true;
    }
    // Coming in too fast for the soft landing, it brakes harder instead of running past.
    const rate = this.landing === null ? (this.finger ? GRIP : FOLLOW) : Math.max(LAND, away ? -this.velocity / away : 0);
    const push = this.velocity + rate * away;
    const decay = Math.exp(-rate * seconds);
    this.at = this.goal + (away + push * seconds) * decay;
    this.velocity = (this.velocity - rate * push * seconds) * decay;
    return true;
  }
}
