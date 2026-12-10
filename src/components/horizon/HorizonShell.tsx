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
      <motion.span aria-hidden style={{ top }} className="pointer-events-none absolute left-1/2 h-[11px] w-[3px] -translate-x-1/2 -translate-y-1/2">
        <motion.span
          data-rail-thumb
          style={thumb}
          className="block h-full w-full rounded-full bg-current"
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

/** Near a stop, within this much progress, the pill is "at" the end of the rail. */
const RAIL_END = 0.005;

/**
 * The rail pill's body language. It stretches along the rail with scroll
 * speed and slims to keep its area, and when it reaches either end carrying
 * momentum (or the visitor keeps pushing into an end) it squashes against it
 * and springs back. Reduced motion: it just slides.
 */
function usePillPhysics(progress: MotionValue<number>, raw: MotionValue<number>, reduceMotion: boolean) {
  const velocity = useVelocity(progress);
  const rawVelocity = useVelocity(raw);
  const stretch = useTransform(velocity, (v) => (reduceMotion ? 1 : 1 + Math.min(0.9, Math.abs(v) * 0.6)));
  const squash = useMotionValue(1);
  const scaleY = useTransform(() => stretch.get() * squash.get());
  // Area kept: the stretch thins as 1/sqrt, the squash widens a touch more (0.7 -> 1.26).
  const scaleX = useTransform(() => Math.pow(stretch.get(), -0.5) * Math.pow(squash.get(), -0.65));
  // Pinned to the wall it meets: the top edge at the top, the bottom edge at the bottom.
  const originY = useTransform(progress, [0, RAIL_END, 0.03, 0.97, 1 - RAIL_END, 1], [0, 0, 0.5, 0.5, 1, 1]);

  const lastImpact = useRef(0);
  const pendingImpact = useRef<{ edge: "top" | "bottom"; at: number } | null>(null);

  const impact = useCallback(() => {
    const now = performance.now();
    if (reduceMotion || now - lastImpact.current < 450) return;
    lastImpact.current = now;
    animate(squash, 0.71, { duration: 0.085, ease: [0.3, 0, 0.6, 1] }).then(() =>
      animate(squash, 1, { type: "spring", stiffness: 520, damping: 30, mass: 0.6 }),
    );
  }, [reduceMotion, squash]);

  // The real scroll reaches an end with speed: the pill, which trails it on
  // the smoothed progress, squashes when it gets there too.
  useMotionValueEvent(raw, "change", (p) => {
    const speed = Math.abs(rawVelocity.get());
    if (speed < 0.35) return;
    if (p <= RAIL_END) pendingImpact.current = { edge: "top", at: performance.now() };
    if (p >= 1 - RAIL_END) pendingImpact.current = { edge: "bottom", at: performance.now() };
  });
  useMotionValueEvent(progress, "change", (p) => {
    const pending = pendingImpact.current;
    if (!pending || performance.now() - pending.at > 1200) return;
    if ((pending.edge === "top" && p <= RAIL_END) || (pending.edge === "bottom" && p >= 1 - RAIL_END)) {
      pendingImpact.current = null;
      impact();
    }
  });

  // Pushing a wheel into an end that can't scroll further.
  useEffect(() => {
    const onWheel = (e: WheelEvent) => {
      const p = raw.get();
      if ((e.deltaY < 0 && p <= 0.001) || (e.deltaY > 0 && p >= 0.999)) impact();
    };
    window.addEventListener("wheel", onWheel, { passive: true });
    return () => window.removeEventListener("wheel", onWheel);
  }, [raw, impact]);

  return { scaleX, scaleY, originY };
}
