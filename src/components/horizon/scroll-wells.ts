import { type RefObject, useCallback, useEffect, useRef } from "react";

// Gravity wells on the horizon's scroll. When the visitor lets the scroll come
// to rest, it is drawn softly into the nearest act: the top light (p=0), the
// eclipse (p=0.5) or the sunrise (p=1). It waits for real rest (momentum
// included) and lets go the instant the visitor does anything.

/** The act a resting scroll is drawn into. */
export function wellStop(p: number): 0 | 0.5 | 1 {
  if (p < 0.25) return 0;
  if (p <= 0.75) return 0.5;
  return 1;
}

/** Closer than this to a stop, there is nothing to pull. */
const DEADZONE = 0.003;
/** Quiet time after the last scroll before the pull may start. */
const REST_MS = 300;
const NAV_KEYS = new Set(["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "]);

/**
 * The draw: slow to start, then a long settle, 1 - (1 - t^a)^3. Its speed is
 * zero at both ends. The eclipse pulls heavier (a slower start) and longer.
 */
function draw(t: number, heavy: boolean): number {
  return 1 - Math.pow(1 - Math.pow(t, heavy ? 1.6 : 1.45), 3);
}
function glideMs(distance: number, heavy: boolean): number {
  const ms = 700 + 280 * Math.min(1, distance / 0.25);
  return heavy ? ms * 1.12 : ms;
}

type Motion = "glide" | "jump";

/**
 * Pulls the resting scroll over `trackRef` into its well (when `pull` is on)
 * and returns `goTo(p, motion)` for anything that moves the scroll on purpose.
 */
export function useScrollWells(
  trackRef: RefObject<HTMLElement | null>,
  { pull, reduceMotion }: { pull: boolean; reduceMotion: boolean },
) {
  // The running glide, and the last scroll position it wrote, so its own
  // scroll events aren't mistaken for the visitor's.
  const glide = useRef({ frame: 0, active: false, wroteY: Number.NaN });

  const span = useCallback(() => {
    const track = trackRef.current;
    if (!track) return null;
    const top = track.getBoundingClientRect().top + window.scrollY;
    return { top, range: Math.max(1, track.offsetHeight - window.innerHeight) };
  }, [trackRef]);

  const stop = useCallback(() => {
    cancelAnimationFrame(glide.current.frame);
    glide.current.active = false;
  }, []);

  const goTo = useCallback(
    (p: number, motion: Motion) => {
      const s = span();
      if (!s) return;
      stop();
      const from = window.scrollY;
      const to = s.top + p * s.range;
      if (motion === "jump" || reduceMotion) {
        window.scrollTo({ top: to, behavior: "instant" });
        return;
      }
      const heavy = p === 0.5;
      const ms = glideMs(Math.abs(to - from) / s.range, heavy);
      const start = performance.now();
      const g = glide.current;
      g.active = true;
      const step = (now: number) => {
        const t = Math.min(1, (now - start) / ms);
        window.scrollTo({ top: from + (to - from) * draw(t, heavy), behavior: "instant" });
        g.wroteY = window.scrollY;
        if (t < 1) g.frame = requestAnimationFrame(step);
        else g.active = false;
      };
      g.frame = requestAnimationFrame(step);
    },
    [span, stop, reduceMotion],
  );

  useEffect(() => {
    const g = glide.current;
    let rest = 0;
    let held = false;

    const settle = () => {
      if (held || g.active) return;
      // Momentum can coast with gaps between scroll events: only pull if the
      // position also holds still across two frames.
      const y = window.scrollY;
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          if (held || g.active) return;
          if (Math.abs(window.scrollY - y) > 0.5) return arm();
          const s = span();
          if (!s) return;
          const p = (window.scrollY - s.top) / s.range;
          const target = wellStop(p);
          if (Math.abs(p - target) >= DEADZONE) goTo(target, "glide");
        }),
      );
    };
    function arm() {
      clearTimeout(rest);
      if (pull) rest = window.setTimeout(settle, REST_MS);
    }
    const yieldToVisitor = () => {
      stop();
      arm();
    };

    const onScroll = () => {
      if (g.active && Math.abs(window.scrollY - g.wroteY) <= 1) return;
      if (!g.active && window.scrollY === g.wroteY) return;
      yieldToVisitor();
    };
    const onPointerDown = (e: PointerEvent) => {
      if ((e.target as Element | null)?.closest?.("[data-scroll-rail]")) return;
      held = true;
      yieldToVisitor();
    };
    const onRelease = () => {
      held = false;
      arm();
    };
    const onTouchStart = () => {
      held = true;
      yieldToVisitor();
    };
    const onKey = (e: KeyboardEvent) => {
      if (NAV_KEYS.has(e.key)) yieldToVisitor();
    };

    const passive = { passive: true } as const;
    window.addEventListener("scroll", onScroll, passive);
    window.addEventListener("wheel", yieldToVisitor, passive);
    window.addEventListener("touchstart", onTouchStart, passive);
    window.addEventListener("touchend", onRelease, passive);
    window.addEventListener("touchcancel", onRelease, passive);
    window.addEventListener("pointerdown", onPointerDown, passive);
    window.addEventListener("pointerup", onRelease, passive);
    window.addEventListener("pointercancel", onRelease, passive);
    window.addEventListener("keydown", onKey);

    return () => {
      clearTimeout(rest);
      stop();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("wheel", yieldToVisitor);
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchend", onRelease);
      window.removeEventListener("touchcancel", onRelease);
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointerup", onRelease);
      window.removeEventListener("pointercancel", onRelease);
      window.removeEventListener("keydown", onKey);
    };
  }, [pull, span, stop, goTo]);

  return goTo;
}
