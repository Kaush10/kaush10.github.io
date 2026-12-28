"use client";

import {
  motion,
  useMotionValue,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
  type MotionValue,
} from "motion/react";
import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";

import { float } from "@/components/room/fluid";
import { timelineLit } from "@/components/room/timeline-light";

const DESKTOP = "(min-width: 768px)";

function subscribeDesktop(onChange: () => void) {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return () => {};
  }
  const query = window.matchMedia(DESKTOP);
  if (typeof query.addEventListener === "function") {
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }
  if (typeof query.addListener === "function") {
    query.addListener(onChange);
    return () => query.removeListener(onChange);
  }
  return () => {};
}

function getDesktopSnapshot() {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return true;
  }
  return window.matchMedia(DESKTOP).matches;
}

function getDesktopServerSnapshot() {
  return true;
}

function useIsDesktop() {
  return useSyncExternalStore(
    subscribeDesktop,
    getDesktopSnapshot,
    getDesktopServerSnapshot,
  );
}

/**
 * Floats its children in the page's fluid (see fluid.ts). Entries hang from
 * the spine, so a left-hand entry on desktop pivots around its right edge.
 */
export function FloatingEntry({
  index,
  side,
  children,
}: {
  index: number;
  side: "left" | "right";
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotion();
  const isDesktop = useIsDesktop();
  const anchor = side === "left" && isDesktop ? "end" : "start";

  useEffect(() => {
    if (!ref.current || reduceMotion) return;
    return float(ref.current, index, anchor);
  }, [index, anchor, reduceMotion]);

  return (
    <div
      ref={ref}
      style={{
        transformOrigin: anchor === "end" ? "right center" : "left center",
      }}
    >
      {children}
    </div>
  );
}

// The light that travels down the spine dims as it goes: full white at the
// first entry, down to LIGHT_END at the last. Positions are fractions of the
// track's height, so adding entries spreads the same fade over more of them.
const LIGHT_TOP = [255, 255, 255];
const LIGHT_END = [92, 92, 98];

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** The light's colour and glow at fraction `t` (0 top, 1 bottom) of the track. */
export function lightAt(t: number) {
  const k = Number.isFinite(t) ? Math.min(1, Math.max(0, t)) : 0;
  const [r, g, b] = LIGHT_TOP.map((v, i) =>
    Math.round(mix(v, LIGHT_END[i], k)),
  );
  return {
    color: `rgb(${r} ${g} ${b})`,
    glow: `0 0 ${mix(18, 6, k).toFixed(1)}px ${mix(4, 1, k).toFixed(1)}px rgb(255 255 255 / calc(${mix(0.45, 0.07, k).toFixed(3)} * var(--glow, 1)))`,
  };
}

/**
 * Square on the spine that lights up as the reader reaches it, in the colour the
 * travelling light has at that point (so lower squares light dimmer). Its entry
 * stays dim until then and comes up with it.
 */
export function SpineNode({ className = "" }: { className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const reduceMotion = useReducedMotion();
  const [at, setAt] = useState(0);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start 0.7", "start 0.5"],
  });
  // Once the light at the end of the page is on, every square stays lit.
  const lit = useTransform(() => Math.max(scrollYProgress.get(), timelineLit.get()));

  // Where this square sits along the track, re-measured whenever the track's size changes.
  useEffect(() => {
    const node = ref.current;
    const list = node?.closest("ol[data-track]");
    if (!node || !list) return;
    const measure = () => {
      const n = node.getBoundingClientRect();
      const l = list.getBoundingClientRect();
      setAt(l.height > 0 ? (n.top + n.height / 2 - l.top) / l.height : 0);
    };
    measure();
    const observer =
      typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    observer?.observe(list);
    observer?.observe(node);
    window.addEventListener("resize", measure, { passive: true });
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);

  // Apply opacity & translate directly on `.entry-dim` (sibling) rather than an
  // inherited `--lit` custom property on `<li>`, avoiding subtree style recalcs.
  useMotionValueEvent(lit, "change", (v) => {
    if (reduceMotion) return;
    const target = ref.current?.nextElementSibling as HTMLElement | null;
    if (!target) return;
    const k = Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0;
    target.style.setProperty("opacity", (0.9 + 0.1 * k).toFixed(4));
    target.style.setProperty("translate", k >= 0.999 ? "0 0px" : `0 ${(10 * (1 - k)).toFixed(2)}px`);
  });
  useEffect(() => {
    const target = ref.current?.nextElementSibling as HTMLElement | null;
    if (!target) return;
    if (reduceMotion) {
      target.style.removeProperty("opacity");
      target.style.removeProperty("translate");
      return;
    }
    const v = lit.get();
    const k = Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0;
    target.style.setProperty("opacity", (0.9 + 0.1 * k).toFixed(4));
    target.style.setProperty("translate", k >= 0.999 ? "0 0px" : `0 ${(10 * (1 - k)).toFixed(2)}px`);
    return () => {
      target.style.removeProperty("opacity");
      target.style.removeProperty("translate");
    };
  }, [lit, reduceMotion]);

  const light = lightAt(at);

  return (
    <span
      ref={ref}
      aria-hidden
      className={`absolute top-1.5 left-[calc(var(--spine)-4px)] size-[9px] border border-white/25 bg-black ${className}`}
    >
      <motion.span
        style={{
          opacity: lit,
          scale: lit,
          backgroundColor: light.color,
          boxShadow: light.glow,
        }}
        className="absolute -inset-px"
      />
    </span>
  );
}

function TimelineSpine({ progress }: { progress: MotionValue<number> }) {
  const spineRef = useRef<HTMLSpanElement>(null);
  const spineHeight = useMotionValue(0);
  const beadY = useTransform(() => progress.get() * spineHeight.get());
  const beadOpacity = useTransform(progress, [0, 0.01, 0.97, 1], [0, 1, 1, 0]);
  const beadStep = useTransform(progress, (p) => Math.round(p * 40) / 40);
  const beadColor = useTransform(beadStep, (p) => lightAt(p).color);
  const beadGlow = useTransform(beadStep, (p) => lightAt(p).glow);
  // The lit part of the spine is one gradient over the whole track, revealed
  // from the top, so each point keeps the brightness of the light that passed it.
  const filled = useTransform(
    progress,
    (p) => `inset(0 0 ${((1 - p) * 100).toFixed(2)}% 0)`,
  );

  useEffect(() => {
    const spine = spineRef.current;
    if (!spine) return;
    const measure = () => spineHeight.set(spine.clientHeight);
    measure();
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    observer?.observe(spine);
    window.addEventListener("resize", measure, { passive: true });
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [spineHeight]);

  return (
    <span
      ref={spineRef}
      aria-hidden
      className="absolute inset-y-0 left-[var(--spine)] w-px from-white/10 via-white/[0.06] to-transparent md:left-1/2 md:bg-gradient-to-b"
    >
      <motion.span
        style={{ clipPath: filled }}
        className="absolute inset-0 will-change-[clip-path] bg-[linear-gradient(to_bottom,rgb(255_255_255/0.7),rgb(255_255_255/0.35)_45%,rgb(92_92_98/0.3))]"
      />
      <motion.span
        style={{
          y: beadY,
          opacity: beadOpacity,
          backgroundColor: beadColor,
          boxShadow: beadGlow,
        }}
        className="pointer-events-none absolute top-0 -left-0.5 size-[5px] -translate-y-1/2 will-change-transform"
      />
    </span>
  );
}

function SpringTimelineSpine({ reach }: { reach: MotionValue<number> }) {
  const progress = useSpring(reach, { stiffness: 120, damping: 24 });
  return <TimelineSpine progress={progress} />;
}

/**
 * Timeline list with a spine (on phones, the frame's own left rail) that fills in as the reader scrolls through it.
 * A light rides the leading edge, dimming from the top of the track to the
 * bottom, where it becomes the lamp over the résumé (see ResumeDrop).
 */
export function TimelineTrack({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLOListElement>(null);
  const reduceMotion = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start 0.6", "end 0.6"],
  });
  // Once the light at the end is on, the spine stays full.
  const reach = useTransform(() => Math.max(scrollYProgress.get(), timelineLit.get()));

  return (
    // flow-root keeps the last entry's margin inside the list, so the spine
    // runs all the way down to the lamp under it.
    <ol ref={ref} data-track className="relative flow-root">
      {reduceMotion ? (
        <TimelineSpine progress={reach} />
      ) : (
        <SpringTimelineSpine reach={reach} />
      )}
      {children}
    </ol>
  );
}
