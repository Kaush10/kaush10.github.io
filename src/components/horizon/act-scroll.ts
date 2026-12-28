import { useMotionValue } from "motion/react";
import { type RefObject, useCallback, useEffect, useRef } from "react";
import { type Act, ActEngine, LAST_ACT } from "./act-engine";

/** No scroll for this long, with nothing touching the screen, means the gesture is over. */
const QUIET_MS = 90;
/** A finger or a mouse button that has moved this many px is dragging, not tapping. */
const SLOP = 5;
/** Taken hold of this near the pill, in px, the pill keeps its place under the finger. */
const PILL_REACH = 22;
/** A wheel that counts in lines counts three to a notch. This makes a notch the usual 100px. */
const LINE_PX = 33;
/** Coming from another room, the eclipse holds this long, while the veil over it lifts. */
const HOLD_DARK_MS = 160;

const KEYS: Record<string, number> = { ArrowDown: 1, PageDown: 1, " ": 1, End: LAST_ACT, ArrowUp: -1, PageUp: -1, Home: -LAST_ACT };

/** A pointer that is down. If it came down on the rail, `top` and `height` are the rail's, and `offset` is from the pointer to the pill, in px. */
type Rail = { element: HTMLElement; top: number; height: number; offset: number };
type Grip = { id: number; x: number; y: number; rail: Rail | null; state: "pressed" | "dragging" | "ignored" };

/**
 * Wires input to the engine. Left to itself, the browser would scroll ahead of
 * the picture on a hard wheel, and slide a phone's toolbar about under a
 * finger. So the page takes the vertical moves of both (for a finger, see
 * `data-own-touch` in horizon.css) and the browser keeps the sideways ones, the
 * pinch and the scrollbar. The stage is sticky, so putting the scroll in its
 * place after a gesture can't be seen. It never happens on every frame.
 *
 * `progress` runs 0..1 through all three acts. `fromDark` opens in the eclipse
 * and comes out of it to wherever the scroll is.
 */
export function useActScroll(trackRef: RefObject<HTMLElement | null>, reduceMotion: boolean, fromDark: boolean) {
  const progress = useMotionValue(fromDark ? 0.5 : 0);
  const firstVisit = useRef(true);
  const leaving = useRef(false);
  const goTo = useRef<(act: Act) => void>(() => {});
  const goDark = useRef<() => void>(() => {});

  useEffect(() => {
    // A motion preference change during departure must still close the eclipse.
    if (leaving.current) {
      progress.set(0.5);
      return;
    }
    const track = trackRef.current!;
    // Both are in the same viewport units, so a phone's toolbar can't change this.
    const actLength = () => (track.offsetHeight - (track.firstElementChild as HTMLElement).offsetHeight) / LAST_ACT;
    let length = actLength();
    /** The scroll as last put or heard of. */
    let known = window.scrollY;
    let engine = new ActEngine(length, known);
    // Changing motion preferences rewires input without replaying the entrance.
    const initial = firstVisit.current;
    firstVisit.current = false;
    let arriving = initial && fromDark && !reduceMotion;
    if (arriving) engine.at = 1;
    const show = () => progress.set(engine.at / LAST_ACT);
    show();

    let frame = 0;
    let last = 0;
    const tick = (now: number) => {
      // After a dropped frame, catch up over the next few instead of jumping. A
      // frame can also carry a time from just before the scroll that woke it.
      const { landing } = engine;
      const moving = engine.step(Math.min(1 / 30, Math.max(0, now - last) / 1000));
      last = now;
      show();
      // It went on to an act that was asked for on the way to this one.
      if (engine.landing !== landing) place();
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
    const place = () => {
      const top = engine.scroll;
      // Already there, a scrollTo could still cut into a pinch or a moving toolbar.
      if (Math.abs(window.scrollY - top) >= 1) window.scrollTo({ top, behavior: "instant" });
      // Read back, as the browser rounds it to device pixels. The scroll event it sends is then no news.
      known = window.scrollY;
      wake();
    };
    goTo.current = (act) => {
      if (leaving.current) return;
      interrupt();
      engine.goTo(act);
      place();
    };

    // Nobody drags a scrollbar on a phone, so any scroll there ends on an act.
    const phone = matchMedia("(pointer: coarse)");
    const viewport = window.visualViewport!;
    const zoomed = () => viewport.scale > 1.01;
    let grip: Grip | null = null;
    // A seek replaces the engine's gesture. Ignore its remaining pointer events.
    const interrupt = () => {
      if (!grip) return;
      grip.rail?.element.removeAttribute("data-scrubbing");
      grip.state = "ignored";
    };
    /** The last press was a drag. */
    let dragged = false;
    let quiet = 0;
    let quietFrame = 0;
    const cancelQuiet = () => {
      clearTimeout(quiet);
      cancelAnimationFrame(quietFrame);
      quiet = 0;
    };
    const rest = () => {
      cancelQuiet();
      arriving = false;
      if (window.scrollY !== known) engine.scrolled(window.scrollY);
      engine.rest();
      place();
    };
    const awaitQuiet = () => {
      cancelQuiet();
      // On a busy page the timer can beat scrolls that are already on their
      // way. They arrive before the next frame, and start the wait again.
      quiet = window.setTimeout(() => { quietFrame = requestAnimationFrame(rest); }, QUIET_MS);
    };

    const controller = new AbortController();
    const { signal } = controller;
    window.addEventListener("scroll", () => {
      if (arriving || grip?.state === "dragging" || window.scrollY === known) return;
      if (phone.matches) {
        // A toolbar, a tap on the status bar, a swipe from before the page
        // woke up. The picture waits until it is over, then goes to its act.
        if (!zoomed()) awaitQuiet();
        return;
      }
      known = window.scrollY;
      engine.scrolled(known);
      if (quiet) awaitQuiet();
      wake();
    }, { signal, passive: true });
    if (!reduceMotion) {
      window.addEventListener("wheel", (e) => {
        // Sideways is the strip's, and with ctrl held it is a pinch.
        if (e.ctrlKey || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
        if (e.cancelable) {
          e.preventDefault();
          if (arriving) rest();
          engine.wheel(e.deltaY * [1, LINE_PX, length][e.deltaMode], e.timeStamp);
          wake();
        }
        awaitQuiet();
      }, { signal, passive: false });
    }

    // Zoomed in, a finger moves around the page instead.
    const own = () => track.toggleAttribute("data-own-touch", !zoomed());
    own();
    viewport.addEventListener("resize", own, { signal });

    const press = (e: PointerEvent) => {
      dragged = false;
      const rail = (e.target as Element).closest<HTMLElement>("[data-scroll-rail]");
      if (!e.isPrimary || e.button > 0 || !(rail || (e.pointerType === "touch" && !zoomed()))) return;
      grip = { id: e.pointerId, x: e.clientX, y: e.clientY, rail: null, state: "pressed" };
      if (!rail) return;
      const { top, height } = rail.getBoundingClientRect();
      const toPill = top + (engine.at / LAST_ACT) * height - e.clientY;
      grip.rail = { element: rail, top, height, offset: Math.abs(toPill) < PILL_REACH ? toPill : 0 };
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
        rail?.element.setPointerCapture(e.pointerId);
        rail?.element.toggleAttribute("data-scrubbing", true);
      }
      if (rail) engine.scrub(((e.clientY + rail.offset - rail.top) / rail.height) * LAST_ACT);
      else engine.drag(grip.y - e.clientY, e.timeStamp);
      grip.y = e.clientY;
      wake();
    }, { signal });
    const lift = (e: PointerEvent) => {
      if (grip?.id !== e.pointerId) return;
      const { rail, state } = grip;
      grip = null;
      if (state !== "dragging") return;
      rail?.element.toggleAttribute("data-scrubbing", false);
      dragged = true;
      if (rail) engine.letGo();
      else engine.release(e.timeStamp, e.type === "pointercancel");
      place();
    };
    window.addEventListener("pointerup", lift, { signal });
    window.addEventListener("pointercancel", lift, { signal });
    // The click that can follow a drag, on a phone some time later, must not also seek. One from the keyboard has no detail.
    window.addEventListener("click", (e) => { if (dragged && e.detail) e.stopPropagation(); }, { signal, capture: true });

    window.addEventListener("resize", () => {
      if (Math.abs(actLength() - length) < 1) return;
      length = actLength();
      engine.resize(length);
      if (grip?.state !== "dragging") place();
    }, { signal });
    window.addEventListener("keydown", (e) => {
      const step = KEYS[e.key] * (e.shiftKey && e.key === " " ? -1 : 1);
      if (!step || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === " " && (e.target as Element).closest("button")) return;
      e.preventDefault();
      if (e.repeat) return;
      interrupt();
      engine.goBy(step);
      // A seek can be reversed before the act ever became visible enough to blur.
      const act = document.activeElement?.closest<HTMLElement>("[data-act]");
      if (act && Number(act.dataset.act) !== engine.goal + 1 && document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      place();
    }, { signal });

    // By then the router has put the scroll in its place.
    if (arriving) quiet = window.setTimeout(rest, HOLD_DARK_MS);
    // Scrolled before any of this was listening.
    else if (initial && engine.at % 1 && (phone.matches || !reduceMotion)) awaitQuiet();

    // On the way out the picture goes dark and nothing else moves it. The scroll stays, for the way back.
    goDark.current = () => {
      leaving.current = true;
      interrupt();
      if (quiet) rest();
      controller.abort();
      engine.goTo(1);
      wake();
    };
    const suspend = () => {
      interrupt();
      grip = null;
      cancelQuiet();
      cancelAnimationFrame(frame);
      frame = 0;
    };
    window.addEventListener("pagehide", suspend, { signal });
    window.addEventListener("pageshow", event => {
      if (!event.persisted) return;
      arriving = false;
      known = window.scrollY;
      length = actLength();
      engine = new ActEngine(length, known);
      show();
    }, { signal });
    return () => {
      controller.abort();
      suspend();
    };
  }, [fromDark, progress, reduceMotion, trackRef]);

  return {
    progress,
    goTo: useCallback((act: Act) => goTo.current(act), []),
    goDark: useCallback(() => goDark.current(), []),
  };
}
