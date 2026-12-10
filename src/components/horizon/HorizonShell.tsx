"use client";

import {
  type MotionValue,
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from "motion/react";
import { useCallback, useRef, useSyncExternalStore } from "react";
import { ROOMS } from "@/components/rooms";
import { HorizonCanvas } from "./HorizonCanvas";
import { frameWidth, litDistance, poseAt } from "./horizon-pose";
import { DEFAULT_TUNING, type ShaderTuning } from "./horizon-shader";
import { ShaderTuner } from "./ShaderTuner";

const INK = "#141413";
const INK_SOFT = "#8a8984";
const PAPER_INK = "#f0efe9";
const BONE = "#eeeeea";
const MIDNIGHT = "#090810";

/** How dark the screen is along a row at height y (fraction of the viewport), 0..1. */
function darknessAlong(p: number, y: number): number {
  if (typeof window === "undefined") return 0;
  const pose = poseAt(p);
  const width = frameWidth(window.innerWidth / window.innerHeight);
  const xs = [-0.42, 0, 0.42].map((f) => f * width);
  const inside = xs.map((x) => {
    const d = litDistance(pose, x, y);
    return Math.min(1, Math.max(0, (0.012 - d) / 0.024));
  });
  return inside.reduce((a, b) => a + b, 0) / inside.length;
}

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
  const smoothed = useSpring(scrollYProgress, { stiffness: 170, damping: 32, mass: 0.5, restDelta: 0.0001 });
  const progress = reduceMotion ? scrollYProgress : smoothed;

  // Keyboard focus on a link in a hidden act scrolls that act into view.
  const revealAt = useCallback((p: number) => {
    const track = trackRef.current;
    if (!track) return;
    const top = track.getBoundingClientRect().top + window.scrollY;
    const target = top + p * (track.offsetHeight - window.innerHeight);
    if (Math.abs(window.scrollY - target) > 4) window.scrollTo({ top: target });
  }, []);

  return (
    <div ref={trackRef} className="relative h-[380vh]">
      <div className="sticky top-0 h-svh w-full overflow-hidden">
        <Fallback progress={progress} />
        <HorizonCanvas progress={progress} tuning={tuning} reduceMotion={reduceMotion} />
        <Header progress={progress} />
        <ActOne progress={progress} />
        <ActTwo progress={progress} onFocusLink={() => revealAt(0.52)} />
        <ActThree progress={progress} onFocusLink={() => revealAt(1)} />
        {tune && <ShaderTuner targetRef={tuning} />}
      </div>
    </div>
  );
}

type ProgressProps = { progress: MotionValue<number> };

/** Shown if WebGL can't start: the stage still darkens through the eclipse so the text stays legible. */
function Fallback({ progress }: ProgressProps) {
  const darkness = useTransform(progress, (p) => darknessAlong(p, 0.5));
  const background = useTransform(darkness, [0, 1], [BONE, MIDNIGHT]);
  return <motion.div aria-hidden style={{ background }} className="absolute inset-0" />;
}

function Header({ progress }: ProgressProps) {
  const darkness = useTransform(progress, (p) =>
    darknessAlong(p, typeof window === "undefined" ? 0.03 : 28 / window.innerHeight),
  );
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
  const out = useTransform(progress, [0.6, 0.65], [1, 0]);
  const lift = useTransform(progress, [0.6, 0.65], [0, -18]);
  const firstIn = useTransform(progress, [0.42, 0.48], [0, 1]);
  const firstY = useTransform(progress, [0.42, 0.48], [14, 0]);
  const firstOpacity = useTransform(() => firstIn.get() * out.get());
  // The second line rises out from behind a feathered edge.
  const secondY = useTransform(progress, [0.45, 0.54], ["72%", "0%"]);
  const secondIn = useTransform(progress, [0.44, 0.47], [0, 1]);
  const secondOpacity = useTransform(() => secondIn.get() * out.get());
  const linkOpacity = useTransform(() => Math.min(1, Math.max(0, (progress.get() - 0.52) / 0.05)) * out.get());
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
