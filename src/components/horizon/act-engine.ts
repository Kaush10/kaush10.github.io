// How a gesture becomes a place in the three acts. A wheel, a trackpad or a
// finger moves the picture itself, and the browser's scroll is put in its place
// once the gesture has landed. This decides which act that is: one push goes to
// the next act at most, however hard, and no act is passed without being shown.
// It knows nothing of the DOM: act-scroll.ts feeds it. Places are in acts, 0..2.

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
/** Speed is averaged over about this long. A wheel's turns can reach the page in bunches, which over a shorter time look like pushes. */
const FINGER_MEMORY_MS = 30;
const WHEEL_MEMORY_MS = 70;
const ARRIVED = 0.02;
/** An act on the way to another has been shown once the picture has been this near it for this long, in seconds. */
const NEAR = 0.1;
const SHOWN = 0.2;
/**
 * A push made while the picture is still on its way counts if it is as strong
 * as this share of the one before, and either the act is this near or the push
 * is this long. Shorter ones are the same hand, still turning.
 */
const STRONG = 0.4;
const NEARLY = 0.15;
const LONG_PX = 150;

/** The spring's rate, in radians per second: tightest under a finger, tight under a push, soft on the way in to an act. */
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
/**
 * A wheel's push: its top speed, and once it coasts, the slowest it has got.
 * `again` if it began with the picture already on its way to an act, and
 * `length` is then how far it has gone, in px.
 */
type Push = Pace & { top: number; slowest: number | null; again: boolean; length: number };
/**
 * A finger's path in acts: the act it took hold of, where it last set out or
 * turned back from, and how far it has got. It can move the picture between
 * `back` and `on`: if it caught the picture on its way to an act, no further
 * than that one, which would go by unseen.
 */
type Finger = Pace & { start: number; from: number; path: number; furthest: number; back: Act; on: Act };

/** Takes a move into a running speed, in px per ms. */
function track(pace: Pace, px: number, time: number, memory: number) {
  const elapsed = Math.max(1, time - pace.time);
  pace.time = time;
  pace.speed += (px / elapsed - pace.speed) * (1 - Math.exp(-elapsed / memory));
}

export class ActEngine {
  /** Where the picture is, and its speed in acts per second. */
  at: number;
  velocity = 0;
  /** Where the picture is going: the push while it lasts, then the act it is landing on. */
  goal: number;
  landing: Act | null = null;

  /** Asked for on the way to another act. The picture goes on to it once that one has been shown. */
  private next: Act | null = null;
  /** How long the picture has been near the act it is landing on, in seconds. */
  private near = 0;
  private bouncing = false;
  private length: number;
  /** Where the push set out from. */
  private from = 0;
  /** Nothing has landed yet, so a scroll made before this existed still counts from the top. */
  private fresh = true;
  private push: Push | null = null;
  private finger: Finger | null = null;

  constructor(length: number, scroll: number) {
    this.length = length;
    this.at = this.goal = clamp(scroll / length);
  }

  /** Where the browser's scroll belongs, in px, once a gesture is over. */
  get scroll() {
    return Math.round(this.goal * this.length);
  }

  /** How far the picture still is from the act it is landing on. */
  private get left() {
    return this.landing === null ? Infinity : Math.abs(this.at - this.landing);
  }

  private get decisive() {
    return DECISIVE_PX / this.length;
  }

  /** A wheel turned by some px. Turns belong to one gesture until rest(). */
  wheel(px: number, time: number) {
    if (!px || this.finger) return;
    if (!this.push) {
      this.push = { speed: 0, time, top: 0, slowest: 0, again: false, length: 0 };
      if (this.landing === null) this.from = this.goal;
    }
    const push = this.push;
    const before = push.speed;
    track(push, px, time, WHEEL_MEMORY_MS);
    // Turned round, it is a push of its own, however hard the one before.
    if (before * push.speed < 0) push.top = 0;
    const speed = Math.abs(push.speed);

    if (this.landing !== null) {
      const way = this.landing - this.from;
      const turned = push.speed * way < 0 && px * way < 0;
      const arrived = this.left < ARRIVED;
      if (push.slowest !== null) push.slowest = turned ? 0 : Math.min(push.slowest, speed);
      else {
        push.top = Math.max(push.top, speed);
        if (speed < push.top * COASTING) push.slowest = speed;
      }
      // Coasting moves nothing: the picture knows where it is going. A bump in it isn't a push.
      if (push.slowest !== null && speed >= 2 * push.slowest + PUSH_MARGIN && (turned || arrived || speed > push.top * STRONG)) {
        Object.assign(push, { top: speed, slowest: null, again: true });
      }
      const pushing = push.slowest === null;
      if (push.again) push.length += Math.abs(px);
      const waiting = !arrived || this.next !== null;
      if (!pushing || (waiting && !turned)) {
        if (push.length >= LONG_PX || (push.again && pushing && this.left < NEARLY)) {
          this.next = nextAct(this.landing, way || px);
        }
        return;
      }
      // Back at any time, from where the picture is. On only from an act that has been shown.
      this.from = this.goal = turned ? this.at : this.landing;
      this.landing = this.next = null;
    }

    push.top = Math.max(push.top, speed);
    const [back, on] = [nextAct(this.from, -1), nextAct(this.from, 1)];
    this.goal = Math.min(on, Math.max(back, this.goal + px / this.length));
    // For a moment after turning round, the average still runs the old way.
    const slowing = speed < push.top * COASTING && push.speed * px > 0;
    const moved = Math.abs(this.goal - this.from) >= this.decisive;
    if (this.goal !== this.from && (this.goal === on || this.goal === back)) this.land(this.goal as Act);
    else if (slowing && moved) this.land(restingAct(this.from, this.goal, this.decisive));
    if (this.landing !== null) Object.assign(push, { length: 0, slowest: slowing ? speed : null, again: false });
  }

  /** A finger took hold. The picture stays under it until release() or letGo(). */
  hold(time: number) {
    const start = this.next ?? this.landing ?? this.at;
    const owed = this.near < SHOWN ? this.landing : null;
    const back = owed !== null && this.at > owed ? owed : 0;
    const on = owed !== null && this.at < owed ? owed : LAST_ACT;
    this.finger = { speed: 0, time, start, from: start, path: start, furthest: start, back, on };
    this.goal = this.at;
    this.landing = this.next = this.push = null;
  }

  /** The finger moved the page by some px, as a scroll would. */
  drag(px: number, time: number) {
    const f = this.finger!;
    track(f, px, time, FINGER_MEMORY_MS);
    this.goal = Math.min(f.on, Math.max(f.back, this.goal + px / this.length));
    f.path = clamp(f.path + px / this.length);
    const turned = (f.path - f.furthest) * (f.furthest - f.from) < 0;
    if (!turned || Math.abs(f.path - f.furthest) >= this.decisive) {
      if (turned) f.from = f.furthest;
      f.furthest = f.path;
    }
  }

  /** The finger is on the rail, at a place. */
  scrub(place: number) {
    this.goal = clamp(place);
  }

  /** The finger left the stage: on to the next act its way, never further, or back. */
  release(time: number, cancelled = false) {
    const { start, from, path, speed, time: moved, back, on } = this.finger!;
    // Pinch zoom and other browser gestures take ownership without a flick.
    if (cancelled) {
      this.velocity = 0;
      return this.goTo(Math.round(start) as Act);
    }
    const way = Math.sign(path - from);
    const flicked = time - moved < STOPPED_MS && speed * way > FLICK;
    const enough = flicked ? FLICK_PX / this.length : this.decisive;
    // Taken back, it returns to where it started. Taken back past that, it goes on.
    const to = (path - from) * way < enough
      ? Math.round(from) as Act
      : nextAct((path - start) * way < enough ? from : start, way);
    // A quick second swipe can ask for the act beyond. The one in between is shown first.
    const first = Math.min(on, Math.max(back, to)) as Act;
    this.land(first);
    if (first !== to) this.next = to;
    this.finger = null;
  }

  /** The finger left the rail: the picture springs into the nearest act. */
  letGo() {
    // The drag's much faster spring must not fling the pill through the next act.
    this.velocity = 0;
    this.land(Math.round(this.goal) as Act);
    this.bouncing = true;
    this.finger = null;
  }

  /** The browser scrolled to y by itself: a scrollbar, or a wheel with less motion asked for. The picture follows exactly. */
  scrolled(y: number) {
    if (this.finger) return;
    this.landing = this.next = null;
    this.goal = clamp(y / this.length);
    // It has no direction of its own, so it rests on the nearest act.
    if (!this.fresh) this.from = this.goal;
  }

  private land(act: Act) {
    this.landing = this.goal = act;
    this.next = null;
    this.fresh = this.bouncing = false;
  }

  /** The gesture went quiet. */
  rest() {
    if (this.landing === null) this.land(restingAct(this.from, this.goal, this.decisive));
    this.push = null;
  }

  /** Go to an act, or by a number of acts from where the picture is headed. */
  goTo(act: Act) {
    this.from = this.at;
    this.land(act);
    this.push = this.finger = null;
  }
  goBy(step: number) {
    const base = this.next ?? this.landing ?? nextAct(this.goal, step) - Math.sign(step);
    this.goTo(clamp(base + step) as Act);
  }

  /** The acts changed length. The picture keeps its place. */
  resize(length: number) {
    this.length = length;
  }

  /** Moves the picture on by some seconds. Returns false once it is still. */
  step(seconds: number): boolean {
    this.near = this.left < NEAR ? this.near + seconds : 0;
    if (this.next !== null && this.left < ARRIVED && this.near >= SHOWN) {
      this.from = this.landing!;
      this.land(this.next);
    }
    const away = this.at - this.goal;
    if (this.next === null && Math.abs(away) < 1e-4 && Math.abs(this.velocity) < 1e-3) {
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
