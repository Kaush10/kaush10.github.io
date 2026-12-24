import { useMotionValue } from "motion/react";
import { type RefObject, useCallback, useEffect, useRef } from "react";
import { type Act, ActEngine, LAST_ACT } from "./act-engine";

/** No scroll for this long, with nothing touching the screen, means the gesture is over. */
const QUIET_MS = 90;
/** A finger or a mouse button that has moved this many px is dragging, not tapping. */
const SLOP = 5;
/** Taken hold of this near the pill, in px, the pill keeps its place under the finger. */
const PILL_REACH = 22;
/** Coming from another room, the eclipse holds this long, while the veil over it lifts. */
const HOLD_DARK_MS = 160;

const KEYS: Record<string, number> = { ArrowDown: 1, PageDown: 1, " ": 1, End: LAST_ACT, ArrowUp: -1, PageUp: -1, Home: -LAST_ACT };

/** A pointer that is down. `rail` is set if it came down there, and `offset` is then from the pointer to the pill, in px. */
type Grip = { id: number; x: number; y: number; rail: HTMLElement | null; offset: number; state: "pressed" | "dragging" | "ignored" };

/**
 * Wires input to the engine. A wheel, trackpad or scrollbar scrolls the
 * browser, which is never held back. A finger is different: the momentum a
 * phone adds after it lifts can't be told from a new scroll, and slides its
 * toolbar about. So the page takes the finger's vertical moves itself (see
 * `data-own-touch` in horizon.css) and the browser keeps the sideways ones and
 * the pinch. The stage is sticky, so moving the scroll to match the picture
 * can't be seen.
 *
 * `progress` runs 0..1 through all three acts. `fromDark` opens in the eclipse
 * and comes out of it to wherever the scroll is.
 */
export function useActScroll(trackRef: RefObject<HTMLElement | null>, reduceMotion: boolean, fromDark: boolean) {
  const progress = useMotionValue(fromDark ? 0.5 : 0);
  const goTo = useRef<(act: Act) => void>(() => {});
  const goDark = useRef<() => void>(() => {});

  useEffect(() => {
    const track = trackRef.current!;
    // Both are in the same viewport units, so a phone's toolbar can't change this.
    const actLength = () => (track.offsetHeight - (track.firstElementChild as HTMLElement).offsetHeight) / LAST_ACT;
    let length = actLength();
    const engine = new ActEngine(length, window.scrollY);
    if (fromDark) engine.at = 1;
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

    // Nobody drags a scrollbar on a phone, so any scroll there ends on an act.
    const phone = matchMedia("(pointer: coarse)");
    const viewport = window.visualViewport!;
    const zoomed = () => viewport.scale > 1.01;
    let grip: Grip | null = null;
    let turning = false;
    let dragged = false;
    let arriving = fromDark;
    let quiet = 0;
    const cancelQuiet = () => {
      clearTimeout(quiet);
      quiet = 0;
      turning = false;
    };
    const rest = () => {
      cancelQuiet();
      arriving = false;
      engine.scrolled(window.scrollY, performance.now());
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
      if (arriving || grip?.state === "dragging") return;
      if (phone.matches && !turning) {
        // A toolbar, a tap on the status bar, a swipe from before the page
        // woke up. The picture waits until it is over, then goes to its act.
        if (!zoomed()) awaitQuiet();
        return;
      }
      engine.scrolled(window.scrollY, e.timeStamp);
      if (quiet) awaitQuiet();
      wake();
    }, { signal, passive: true });
    if (!reduceMotion) {
      window.addEventListener("wheel", (e) => {
        if (e.ctrlKey) return;
        engine.wheel(e.timeStamp);
        awaitQuiet();
        turning = true;
      }, { signal, passive: true });
    }

    // Zoomed in, a finger moves around the page instead.
    const own = () => track.toggleAttribute("data-own-touch", !zoomed());
    own();
    viewport.addEventListener("resize", own, { signal });

    const press = (e: PointerEvent) => {
      const rail = (e.target as Element).closest<HTMLElement>("[data-scroll-rail]");
      if (!e.isPrimary || e.button > 0 || !(rail || (e.pointerType === "touch" && !zoomed()))) return;
      let offset = 0;
      if (rail) {
        const { top, height } = rail.getBoundingClientRect();
        const toPill = top + (engine.at / LAST_ACT) * height - e.clientY;
        if (Math.abs(toPill) < PILL_REACH) offset = toPill;
      }
      grip = { id: e.pointerId, x: e.clientX, y: e.clientY, rail, offset, state: "pressed" };
    };
    window.addEventListener("pointerdown", press, { signal });
    window.addEventListener("pointermove", (e) => {
      // A finger that came down before the page was listening.
      if (!grip && e.pointerType === "touch") press(e);
      if (grip?.id !== e.pointerId || grip.state === "ignored") return;
      const { rail } = grip;
      if (grip.state === "pressed") {
        const [across, along] = [Math.abs(e.clientX - grip.x), Math.abs(e.clientY - grip.y)];
        if (Math.max(across, along) < SLOP) return;
        // Sideways belongs to the strip of previews.
        grip.state = !rail && across > along ? "ignored" : "dragging";
        if (grip.state === "ignored") return;
        if (quiet || arriving) rest();
        engine.hold(e.timeStamp);
        rail?.setPointerCapture(e.pointerId);
        rail?.toggleAttribute("data-scrubbing", true);
      }
      if (rail) {
        const { top, height } = rail.getBoundingClientRect();
        place(engine.scrub(((e.clientY + grip.offset - top) / height) * LAST_ACT));
      } else place(engine.drag(grip.y - e.clientY, e.timeStamp));
      grip.y = e.clientY;
    }, { signal });
    const lift = (e: PointerEvent) => {
      if (grip?.id !== e.pointerId) return;
      const { rail, state } = grip;
      grip = null;
      if (state !== "dragging") return;
      rail?.toggleAttribute("data-scrubbing", false);
      dragged = true;
      setTimeout(() => { dragged = false; });
      place(rail ? engine.letGo() : engine.release(e.timeStamp));
    };
    window.addEventListener("pointerup", lift, { signal });
    window.addEventListener("pointercancel", lift, { signal });
    // The click a mouse makes as it lifts from a drag must not also seek.
    window.addEventListener("click", (e) => { if (dragged) e.stopPropagation(); }, { signal, capture: true });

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

    // By then the router has put the scroll in its place.
    if (arriving) setTimeout(() => { if (arriving && !signal.aborted) rest(); }, HOLD_DARK_MS);
    // Scrolled before any of this was listening.
    else if (engine.at % 1 && (phone.matches || !reduceMotion)) awaitQuiet();

    // On the way out the picture goes dark and nothing else moves it. The scroll stays, for the way back.
    goDark.current = () => {
      controller.abort();
      cancelQuiet();
      engine.goTo(1);
      wake();
    };
    return () => {
      controller.abort();
      cancelQuiet();
      cancelAnimationFrame(frame);
    };
  }, [progress, reduceMotion, fromDark, trackRef]);

  return {
    progress,
    goTo: useCallback((act: Act) => goTo.current(act), []),
    goDark: useCallback(() => goDark.current(), []),
  };
}
