import { useMotionValue } from "motion/react";
import { type RefObject, useCallback, useEffect, useRef } from "react";
import { type Act, ActEngine, LAST_ACT } from "./act-engine";

/** No scroll for this long, with nothing touching the screen, means the gesture is over. */
const QUIET_MS = 90;

const KEYS: Record<string, number> = { ArrowDown: 1, PageDown: 1, " ": 1, End: LAST_ACT, ArrowUp: -1, PageUp: -1, Home: -LAST_ACT };

/**
 * Wires the scroll to the engine. Every listener is passive but the keys': the
 * browser does all the scrolling, so a finger, wheel, trackpad or scrollbar is
 * never held back. The stage is sticky, so moving the scroll to the act the
 * picture has landed on, once the gesture is over, can't be seen.
 *
 * `progress` runs 0..1 through all three acts.
 */
export function useActScroll(trackRef: RefObject<HTMLElement | null>, reduceMotion: boolean) {
  const progress = useMotionValue(0);
  const goTo = useRef<(act: Act) => void>(() => {});

  useEffect(() => {
    const track = trackRef.current!;
    // Both are in the same viewport units, so a phone's toolbar can't change this.
    const actLength = () => (track.offsetHeight - (track.firstElementChild as HTMLElement).offsetHeight) / LAST_ACT;
    let length = actLength();
    const engine = new ActEngine(length, window.scrollY);
    const show = () => progress.set(engine.at / LAST_ACT);
    show();

    let frame = 0;
    let last = 0;
    const tick = (now: number) => {
      // After a dropped frame, catch up over the next few instead of jumping. A
      // frame can also carry a time from just before the scroll that woke it.
      const moving = engine.step(Math.min(1 / 30, Math.max(0, now - last) / 1000));
      last = now;
      show();
      frame = moving ? requestAnimationFrame(tick) : 0;
    };
    const wake = () => {
      if (reduceMotion) {
        engine.at = engine.goal;
        show();
      } else if (!frame) {
        last = performance.now();
        frame = requestAnimationFrame(tick);
      }
    };
    const place = (top: number) => {
      // Already there, a scrollTo could still cut into a pinch or a moving toolbar.
      if (Math.abs(window.scrollY - top) >= 1) window.scrollTo({ top, behavior: "instant" });
      engine.placed(window.scrollY);
      wake();
    };
    goTo.current = (act) => place(engine.goTo(act));

    // Nobody drags a scrollbar on a phone, so any scroll that ends there lands on an act.
    const phone = matchMedia("(pointer: coarse)");
    let touching = false;
    let quiet = 0;
    const cancelQuiet = () => {
      clearTimeout(quiet);
      quiet = 0;
    };
    const rest = () => {
      cancelQuiet();
      touching = false;
      place(engine.rest());
    };
    const awaitQuiet = () => {
      clearTimeout(quiet);
      // On a busy page the timer can beat scrolls that are already on their
      // way. They arrive before the next frame, and start the wait again.
      const timer = window.setTimeout(() => requestAnimationFrame(() => {
        if (quiet === timer) rest();
      }), QUIET_MS);
      quiet = timer;
    };

    const controller = new AbortController();
    const { signal } = controller;
    window.addEventListener("scroll", (e) => {
      engine.scrolled(window.scrollY, e.timeStamp);
      if (quiet) awaitQuiet();
      wake();
    }, { signal, passive: true });
    if (!reduceMotion) {
      window.addEventListener("wheel", (e) => {
        if (e.ctrlKey) return;
        engine.wheel(e.timeStamp);
        awaitQuiet();
      }, { signal, passive: true });
      window.addEventListener("touchstart", (e) => {
        if (e.touches.length > 1) return;
        if (quiet) rest();
        touching = true;
        engine.hold(e.timeStamp);
      }, { signal, passive: true });
      // The scroll rest() makes under a new finger ends too, and must not count as that finger lifting.
      window.addEventListener("touchmove", cancelQuiet, { signal, passive: true });
      const letGo = (e: TouchEvent) => {
        if (e.touches.length) return;
        touching = false;
        engine.release(e.timeStamp);
        awaitQuiet();
        wake();
      };
      window.addEventListener("touchend", letGo, { signal, passive: true });
      window.addEventListener("touchcancel", letGo, { signal, passive: true });
      // Chrome drops the touchend of a finger that came down while the page was
      // busy. The scroll still ends.
      window.addEventListener("scrollend", () => {
        if (touching || phone.matches) awaitQuiet();
      }, { signal, passive: true });
      // Scrolled before any of this was listening.
      if (engine.at % 1) awaitQuiet();
    }
    window.addEventListener("resize", () => {
      if (Math.abs(actLength() - length) < 1) return;
      length = actLength();
      place(engine.resize(length));
    }, { signal });
    window.addEventListener("keydown", (e) => {
      const step = KEYS[e.key] * (e.shiftKey && e.key === " " ? -1 : 1);
      if (!step || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === " " && (e.target as Element).closest("button")) return;
      e.preventDefault();
      if (!e.repeat) place(engine.goBy(step));
    }, { signal });
    return () => {
      controller.abort();
      cancelQuiet();
      cancelAnimationFrame(frame);
    };
  }, [progress, reduceMotion, trackRef]);

  return { progress, goTo: useCallback((act: Act) => goTo.current(act), []) };
}
