"use client";

import {
  animate,
  type MotionValue,
  motion,
  useMotionValue,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
  useVelocity,
} from "motion/react";
import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";
import { ROOMS } from "@/components/rooms";
import { HorizonCanvas } from "./HorizonCanvas";
import { ECLIPSE, frameWidth, litDistance, poseAt } from "./horizon-pose";
import { DEFAULT_TUNING, type ShaderTuning } from "./horizon-shader";
import { ShaderTuner } from "./ShaderTuner";
import { useScrollWells } from "./scroll-wells";

const INK = "#141413";
const INK_SOFT = "#8a8984";
const PAPER_INK = "#f0efe9";
const BONE = "#eeeeea";
const MIDNIGHT = "#090810";

/**
 * How dark the screen is under some points, 0..1. Each point is [x, y] as
 * fractions of the viewport (x from the centre, -0.5..0.5; y from the top).
 */
function darknessAt(p: number, points: readonly (readonly [number, number])[]): number {
  if (typeof window === "undefined") return 0;
  const pose = poseAt(p);
  const width = frameWidth(window.innerWidth / window.innerHeight);
  const inside = points.map(([x, y]) => {
    const d = litDistance(pose, x * width, y);
    return Math.min(1, Math.max(0, (0.012 - d) / 0.024));
  });
  return inside.reduce((a, b) => a + b, 0) / inside.length;
}

// Act 2's beats sit inside the eclipse, so its text only ever shows on
// midnight, and are all fully in before p=0.5, the eclipse's gravity well.
const ACT_TWO = {
  start: ECLIPSE.start,
  shown: ECLIPSE.start + 0.075,
  leaving: ECLIPSE.end - 0.04,
  gone: ECLIPSE.end - 0.008,
};
/** The scroll stop for each act; the scroll's gravity wells draw into these. */
const ACT_STOPS = [
  { p: 0, label: "Act 1: Kaush Rajesh" },
  { p: 0.5, label: "Act 2: enter the room" },
  { p: 1, label: "Act 3: field notes and links" },
] as const;

const subscribeNoop = () => () => {};
const readTuneFlag = () => new URLSearchParams(window.location.search).get("tune") === "1";

/**
 * The entry: a 3-act scroll over one sticky stage. Act 1 is the horizon
 * rising under the name, act 2 the eclipse with the way into the room, act 3
 * the light hanging from above with the notes and links.
 */
export function HorizonShell() {
  const trackRef = useRef<HTMLDivElement>(null);
  const tuning = useRef<ShaderTuning>(DEFAULT_TUNING);
  const reduceMotion = useReducedMotion() ?? false;
  const tune = useSyncExternalStore(subscribeNoop, readTuneFlag, () => false);

  const { scrollYProgress } = useScroll({ target: trackRef, offset: ["start start", "end end"] });
  // Overdamped (ratio ~1.5): arrow-key steps and trackpad flicks glide in without overshoot.
  const smoothed = useSpring(scrollYProgress, { stiffness: 115, damping: 26, mass: 0.65, restDelta: 0.0001 });
  const progress = reduceMotion ? scrollYProgress : smoothed;

  // In tuning mode the scroll stays parked wherever it is left.
  const goTo = useScrollWells(trackRef, { pull: !reduceMotion && !tune, reduceMotion });
  // Keyboard focus on a link in a hidden act jumps that act into view.
  const revealAt = (p: number) => goTo(p, "jump");

  return (
    <div ref={trackRef} className="relative h-[380vh]">
      <div className="sticky top-0 h-svh w-full overflow-hidden">
        <Fallback progress={progress} />
        <HorizonCanvas progress={progress} tuning={tuning} reduceMotion={reduceMotion} />
        <Header progress={progress} />
        <ActOne progress={progress} />
        <ActTwo progress={progress} onFocusLink={() => revealAt(ACT_STOPS[1].p)} />
        <ActThree progress={progress} onFocusLink={() => revealAt(1)} />
        <ActRail
          progress={progress}
          raw={scrollYProgress}
          reduceMotion={reduceMotion}
          onSeek={(p) => goTo(p, "glide")}
        />
        {tune && <ShaderTuner targetRef={tuning} />}
      </div>
    </div>
  );
}

type ProgressProps = { progress: MotionValue<number> };

/** Shown if WebGL can't start: the stage still darkens through the eclipse so the text stays legible. */
function Fallback({ progress }: ProgressProps) {
  const darkness = useTransform(progress, (p) => darknessAt(p, [[-0.42, 0.5], [0, 0.5], [0.42, 0.5]]));
  const background = useTransform(darkness, [0, 1], [BONE, MIDNIGHT]);
  return <motion.div aria-hidden style={{ background }} className="absolute inset-0" />;
}

function Header({ progress }: ProgressProps) {
  const darkness = useTransform(progress, (p) => {
    const y = typeof window === "undefined" ? 0.03 : 28 / window.innerHeight;
    return darknessAt(p, [[-0.42, y], [0, y], [0.42, y]]);
  });
  const color = useTransform(darkness, [0, 1], [INK, PAPER_INK]);
  // The name in the corner waits until act 1's heading (the same name) leaves.
  const nameOpacity = useTransform(progress, [0.32, 0.4], [0, 1]);

  return (
    <motion.header
      style={{ color }}
      className="absolute inset-x-0 top-0 z-20 flex items-start justify-between px-[var(--m)] pt-[clamp(14px,1.5vw,22px)] text-[13px] leading-none tracking-[-0.01em]"
    >
      <motion.span style={{ opacity: nameOpacity }} aria-hidden>
        kaush rajesh
      </motion.span>
      <nav aria-label="Rooms">
        <ul className="flex items-center gap-2">
          {ROOMS.map((room, i) => (
            <li key={room.href} className="flex items-center gap-2">
              {i > 0 && (
                <span aria-hidden className="opacity-40">
                  ·
                </span>
              )}
              <a
                href={room.href}
                className="opacity-70 transition-opacity hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-1 focus-visible:outline-offset-4"
              >
                {room.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>
    </motion.header>
  );
}

function ActOne({ progress }: ProgressProps) {
  const opacity = useTransform(progress, [0.32, 0.4], [1, 0]);
  const y = useTransform(progress, [0.28, 0.4], [0, -14]);
  return (
    <motion.h1
      style={{ opacity, y }}
      className="horizon-display absolute top-[var(--act1-top)] left-[var(--m)] z-10"
    >
      <span className="block" style={{ color: INK }}>
        Kaush Rajesh
      </span>
      <span className="block" style={{ color: INK_SOFT }}>
        design, systems & notes
      </span>
    </motion.h1>
  );
}

function ActTwo({ progress, onFocusLink }: ProgressProps & { onFocusLink: () => void }) {
  const { start, shown, leaving, gone } = ACT_TWO;
  const out = useTransform(progress, [leaving, gone], [1, 0]);
  const lift = useTransform(progress, [leaving, gone], [0, -18]);
  const firstIn = useTransform(progress, [start + 0.006, start + 0.04], [0, 1]);
  const firstY = useTransform(progress, [start + 0.006, start + 0.04], [14, 0]);
  const firstOpacity = useTransform(() => firstIn.get() * out.get());
  // The second line rises out from behind a feathered edge.
  const secondY = useTransform(progress, [start + 0.02, start + 0.07], ["72%", "0%"]);
  const secondIn = useTransform(progress, [start + 0.02, start + 0.035], [0, 1]);
  const secondOpacity = useTransform(() => secondIn.get() * out.get());
  const linkIn = useTransform(progress, [shown - 0.02, shown], [0, 1]);
  const linkOpacity = useTransform(() => linkIn.get() * out.get());
  const pointerEvents = useTransform(linkOpacity, (o) => (o > 0.6 ? "auto" : "none"));

  return (
    <motion.div style={{ y: lift }} className="absolute inset-x-0 top-[41%] z-10 flex flex-col items-center px-[var(--m)] text-center">
      <h2 className="horizon-display">
        <motion.span className="block" style={{ color: "#f4f3ef", opacity: firstOpacity, y: firstY }}>
          Past the horizon
        </motion.span>
        <motion.span className="horizon-feather block" style={{ opacity: secondOpacity }}>
          <motion.span className="block" style={{ color: "#a09f9b", y: secondY }}>
            enter the room
          </motion.span>
        </motion.span>
      </h2>
      <motion.div style={{ opacity: linkOpacity, pointerEvents }} className="mt-[clamp(20px,3.2vh,36px)]">
        <a
          href="/room/"
          onFocus={onFocusLink}
          className="group inline-flex items-center gap-2 py-2 text-[13px] tracking-[-0.005em] text-[#a09f9b] transition-colors hover:text-[#f4f3ef] focus-visible:text-[#f4f3ef] focus-visible:outline-1 focus-visible:outline-offset-4"
        >
          <span className="relative">
            Enter room
            <span className="absolute inset-x-0 -bottom-0.5 h-px origin-left scale-x-0 bg-current transition-transform duration-500 ease-out group-hover:scale-x-100 group-focus-visible:scale-x-100" />
          </span>
          <span aria-hidden className="transition-transform duration-500 ease-out group-hover:translate-x-1">
            →
          </span>
        </a>
      </motion.div>
    </motion.div>
  );
}

function ActThree({ progress, onFocusLink }: ProgressProps & { onFocusLink: () => void }) {
  const opacity = useTransform(progress, [0.84, 0.95], [0, 1]);
  const y = useTransform(progress, [0.84, 0.95], [18, 0]);
  const pointerEvents = useTransform(opacity, (o) => (o > 0.6 ? "auto" : "none"));

  return (
    <motion.div
      style={{ opacity, y, pointerEvents }}
      className="absolute inset-x-0 bottom-0 z-10 grid grid-cols-1 items-end gap-y-6 px-[var(--m)] pb-[var(--m)] md:grid-cols-2"
    >
      <h2 className="horizon-display">
        <span className="block" style={{ color: INK }}>
          Field notes
        </span>
        <span className="block" style={{ color: INK_SOFT }}>
          & collected links
        </span>
      </h2>
      <div className="flex items-end justify-between gap-6">
        <p className="text-[clamp(12.5px,1.12vw,16px)] leading-[1.45] tracking-[-0.01em]" style={{ color: INK_SOFT }}>
          Writing, tools, and visual references
          <br />
          <span className="font-medium" style={{ color: INK }}>
            in progress
          </span>
          . Start with the{" "}
          <a
            href="/links/"
            onFocus={onFocusLink}
            className="underline decoration-current/40 underline-offset-[3px] transition-colors hover:text-[#141413] focus-visible:outline-1 focus-visible:outline-offset-2"
          >
            links
          </a>
          .
        </p>
        <a
          href="/notes/"
          onFocus={onFocusLink}
          className="inline-flex h-[clamp(40px,3.3vw,48px)] min-w-[clamp(112px,9.8vw,160px)] shrink-0 items-center justify-center rounded-full bg-[#141413] px-[clamp(18px,1.6vw,24px)] text-[clamp(12px,0.98vw,14px)] font-medium tracking-[-0.01em] text-[#f0efe9] transition-[background-color,transform] duration-300 hover:bg-[#2a2a27] active:scale-[0.98] focus-visible:outline-1 focus-visible:outline-offset-4 focus-visible:outline-[#141413]"
        >
          Read notes
        </a>
      </div>
    </motion.div>
  );
}

/**
 * The way through: a hairline on the right margin with a stop per act and a
 * lean pill riding at the current scroll. Its ink follows the light under it.
 * At the very top a quiet "scroll" cue hangs below it, gone once scrolling starts.
 */
function ActRail({
  progress,
  raw,
  reduceMotion,
  onSeek,
}: ProgressProps & { raw: MotionValue<number>; reduceMotion: boolean; onSeek: (p: number) => void }) {
  const darkness = useTransform(progress, (p) => darknessAt(p, [[0.48, 0.44], [0.48, 0.5], [0.48, 0.56]]));
  const color = useTransform(darkness, [0, 1], [INK, PAPER_INK]);
  const top = useTransform(progress, (p) => `${Math.min(1, Math.max(0, p)) * 100}%`);
  const cueOpacity = useTransform(progress, [0, 0.06], [1, 0]);
  const thumb = usePillPhysics(progress, raw, reduceMotion);

  return (
    <motion.nav
      aria-label="Acts"
      data-scroll-rail
      style={{ color }}
      className="absolute top-1/2 right-[calc(var(--m)-10px)] z-20 h-[clamp(72px,12vh,120px)] w-5 -translate-y-1/2"
    >
      <span aria-hidden className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-current opacity-25" />
      {ACT_STOPS.map((stop) => (
        <button
          key={stop.label}
          type="button"
          aria-label={stop.label}
          title={stop.label}
          onClick={() => onSeek(stop.p)}
          style={{ top: `${stop.p * 100}%` }}
          className="group absolute left-1/2 grid h-5 w-5 -translate-x-1/2 -translate-y-1/2 place-items-center focus-visible:outline-1 focus-visible:outline-offset-1"
        >
          <span className="h-px w-[7px] bg-current opacity-45 transition-all duration-300 group-hover:w-[11px] group-hover:opacity-100" />
        </button>
      ))}
      <motion.span aria-hidden style={{ top }} className="pointer-events-none absolute left-1/2 h-0 w-0">
        <motion.span
          data-rail-thumb
          style={thumb}
          className="absolute top-0 left-0 block -translate-x-1/2 -translate-y-1/2 rounded-full bg-current"
        />
      </motion.span>
      <motion.span
        aria-hidden
        style={{ opacity: cueOpacity }}
        className="pointer-events-none absolute top-[calc(100%+26px)] left-1/2 flex -translate-x-1/2 flex-col items-center gap-2"
      >
        <span className="font-mono text-[9px] leading-none tracking-[0.24em] uppercase opacity-60 [writing-mode:vertical-rl]">
          scroll
        </span>
        <span className="horizon-cue-line block h-8 w-px" />
      </motion.span>
    </motion.nav>
  );
}

/**
 * The rail pill, in px. At rest it is the active tick thickened: a short
 * horizontal bar. Moving, it turns into a vertical droplet along the rail;
 * hitting an end, it flattens and spreads against it.
 */
const PILL = {
  rest: { width: 12, height: 3 },
  moving: { width: 4.5, height: 13 },
  crash: { width: 17.5, height: 1.7 },
};
/** Scroll speed (progress per second) at which the pill is fully stretched. */
const FULL_STRETCH_SPEED = 1.4;
/** Within this much of an end, the pill has arrived there. */
const ARRIVAL = 0.02;
const IMPACT_COOLDOWN_MS = 280;
/**
 * How long a hard hit by the real scroll stays owed to the pill. The pill
 * rides the smoothed progress, which reaches an end ~0.4s after the real
 * scroll and slowed almost to rest, so it carries the hit until it arrives.
 */
const OWED_MS = 900;
/**
 * A trackpad keeps sending wheel events for about a second after the fingers
 * lift. Wheel events into an end that has already crashed belong to the same
 * gesture until they pause this long, or spike back up as a new push.
 */
const GESTURE_GAP_MS = 180;
const NEW_PUSH = { ratio: 1.8, min: 18 };

/**
 * The rail pill's body language, as real width and height (so its rounded
 * caps stay exact): stretched along the rail by speed, squashed flat against
 * an end on impact, pressed 1px into that end, and sprung back. It stays
 * centred on its point of the rail throughout. Reduced motion: it just slides.
 */
function usePillPhysics(progress: MotionValue<number>, raw: MotionValue<number>, reduceMotion: boolean) {
  const velocity = useVelocity(progress);
  // Damped so frame-to-frame noise in the measured speed never reaches the pill.
  const speed = useSpring(
    useTransform(velocity, (v) => Math.abs(v)),
    { stiffness: 320, damping: 40, mass: 0.5 },
  );
  const stretch = useTransform(speed, (v) => {
    if (reduceMotion) return 0;
    const f = Math.min(1, v / FULL_STRETCH_SPEED);
    return 1 - (1 - f) * (1 - f);
  });
  // 0 at rest, up to 1 at the deepest crash. Read through `flat`, which never
  // goes below 0, so a rebound can't swell the pill past its rest shape.
  const squash = useMotionValue(0);
  const wall = useMotionValue(0);
  const flat = () => Math.max(0, squash.get());

  const { rest, moving, crash } = PILL;
  // An impact absorbs the stretch, and arriving at an end tapers it out, so
  // the spring's last bit of speed can't puff the pill up against the wall.
  const carried = useTransform(() => {
    const p = progress.get();
    const atEnd = Math.min(1, Math.max(0, Math.min(p, 1 - p) / ARRIVAL));
    return stretch.get() * atEnd * (1 - Math.min(1, flat() * 2.2));
  });
  const width = useTransform(
    () => rest.width + (moving.width - rest.width) * carried.get() + (crash.width - rest.width) * flat(),
  );
  const height = useTransform(() =>
    Math.max(1.2, rest.height + (moving.height - rest.height) * carried.get() + (crash.height - rest.height) * flat()),
  );
  const y = useTransform(() => wall.get() * flat());

  const lastImpact = useRef(0);
  // The end that has crashed in the current gesture, if any (see GESTURE_GAP_MS).
  const latched = useRef<"top" | "bottom" | null>(null);
  const owed = useRef<{ top: { at: number; speed: number }; bottom: { at: number; speed: number } }>({
    top: { at: -Infinity, speed: 0 },
    bottom: { at: -Infinity, speed: 0 },
  });

  /** Squash against an end; `strength` 0..1 from a gentle tap to a hard flick. */
  const impact = useCallback(
    (edge: "top" | "bottom", strength: number) => {
      const now = performance.now();
      if (reduceMotion || now - lastImpact.current < IMPACT_COOLDOWN_MS) return;
      lastImpact.current = now;
      latched.current = edge;
      wall.set(edge === "top" ? -1 : 1);
      const depth = 0.45 + 0.55 * Math.min(1, Math.max(0, strength));
      // In fast, back out on a slightly overdamped spring: one clean return, no wobble.
      animate(squash, depth, { duration: 0.07, ease: [0.3, 0, 0.6, 1] }).then(() =>
        animate(squash, 0, { type: "spring", stiffness: 400, damping: 34, mass: 0.5 }),
      );
    },
    [reduceMotion, squash, wall],
  );

  // The real scroll hitting an end with speed: the hit is owed to the pill.
  // Speed comes from consecutive scroll positions; a lone jump (a fast wheel
  // notch, a scrollbar drop) happened within one frame, so its time is
  // floored at a frame and capped so a long-idle gap doesn't dilute it.
  const lastRaw = useRef({ p: raw.get(), at: 0 });
  useMotionValueEvent(raw, "change", (p) => {
    const now = performance.now();
    const dt = Math.min(50, Math.max(16, now - lastRaw.current.at)) / 1000;
    const speed = Math.abs(p - lastRaw.current.p) / dt;
    lastRaw.current = { p, at: now };
    if (speed < 0.35) return;
    if (p <= 0.002) owed.current.top = { at: performance.now(), speed };
    if (p >= 0.998) owed.current.bottom = { at: performance.now(), speed };
  });
  // The pill crossing into an end's arrival zone with momentum (its own, or
  // a hit it is owed): crash there and then.
  const previous = useRef(progress.get());
  useMotionValueEvent(progress, "change", (p) => {
    const before = previous.current;
    previous.current = p;
    const v = Math.abs(velocity.get());
    const now = performance.now();
    // Leaving the end it crashed into ends the gesture's hold on it.
    if ((latched.current === "top" && p > ARRIVAL) || (latched.current === "bottom" && p < 1 - ARRIVAL)) latched.current = null;
    for (const edge of ["top", "bottom"] as const) {
      const crossed = edge === "top" ? p <= ARRIVAL && before > ARRIVAL : p >= 1 - ARRIVAL && before < 1 - ARRIVAL;
      if (!crossed) continue;
      const hit = owed.current[edge];
      const owedSpeed = now - hit.at < OWED_MS ? hit.speed : 0;
      if (v > 0.25 || owedSpeed > 0) {
        owed.current[edge] = { at: -Infinity, speed: 0 };
        impact(edge, Math.max(v, owedSpeed * 0.5) / FULL_STRETCH_SPEED);
      }
    }
  });

  // Pushing a wheel into an end that can't scroll further: only once the pill
  // itself is there (the real scroll gets there first, mid-flick), and once
  // per gesture (a trackpad's inertia keeps pushing for a second after).
  useEffect(() => {
    let lastAt = -Infinity;
    let lastAbs = 0;
    const onWheel = (e: WheelEvent) => {
      const now = performance.now();
      const abs = Math.abs(e.deltaY);
      const paused = now - lastAt >= GESTURE_GAP_MS;
      const newPush = abs > lastAbs * NEW_PUSH.ratio && abs >= NEW_PUSH.min;
      lastAt = now;
      lastAbs = abs;
      const edge = e.deltaY < 0 ? "top" : e.deltaY > 0 ? "bottom" : null;
      if (!edge) return;
      const atEnd =
        edge === "top"
          ? raw.get() <= 0.002 && progress.get() <= ARRIVAL
          : raw.get() >= 0.998 && progress.get() >= 1 - ARRIVAL;
      if (!atEnd) return;
      if (latched.current === edge && !paused && !newPush) return;
      impact(edge, abs / 120);
    };
    window.addEventListener("wheel", onWheel, { passive: true });
    return () => window.removeEventListener("wheel", onWheel);
  }, [raw, progress, impact]);

  return { width, height, y };
}
