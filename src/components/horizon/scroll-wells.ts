import { type RefObject, useCallback, useEffect, useRef } from "react";

type Motion = "glide" | "jump" | "settle";

function nearest(p: number) {
  return p < 0.25 ? 0 : p <= 0.75 ? 0.5 : 1;
}

function adjacent(p: number, delta: number) {
  return Math.max(0, Math.min(1, nearest(p) + Math.sign(delta) * 0.5));
}

export function useScrollWells(
  trackRef: RefObject<HTMLElement | null>,
  { enabled, reduceMotion }: { enabled: boolean; reduceMotion: boolean },
) {
  const glide = useRef({ frame: 0, wroteY: NaN, target: 0 });
  const range = useCallback(() => Math.max(1, (trackRef.current?.offsetHeight ?? 0) - window.innerHeight), [trackRef]);
  const stop = useCallback(() => {
    cancelAnimationFrame(glide.current.frame);
    glide.current.frame = 0;
  }, []);

  const goTo = useCallback((target: number, motion: Motion) => {
    stop();
    const g = glide.current;
    const from = window.scrollY;
    const to = target * range();
    const write = (y: number) => {
      window.scrollTo({ top: y, behavior: "instant" });
      g.wroteY = window.scrollY;
    };
    if (reduceMotion || motion === "jump" || Math.abs(to - from) < 1) return write(to);

    const settle = motion === "settle";
    const duration = settle ? 560 : 400;
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.max(0, Math.min(1, (now - start) / duration));
      // A swipe carries speed into the transition. Gravity starts from rest.
      const eased = settle ? t * t * (3 - 2 * t) : 1 - (1 - t) ** 3;
      write(from + (to - from) * eased);
      g.frame = t < 1 ? requestAnimationFrame(step) : 0;
    };
    g.wroteY = from;
    g.target = target;
    g.frame = requestAnimationFrame(step);
  }, [range, reduceMotion, stop]);

  useEffect(() => {
    if (!enabled) return;
    const g = glide.current;
    let rest = 0;
    let held = false;
    const position = () => window.scrollY / range();
    const interrupt = () => {
      clearTimeout(rest);
      stop();
    };
    const settle = () => {
      clearTimeout(rest);
      if (held || g.frame) return;
      rest = window.setTimeout(() => {
        const p = position();
        if (Math.abs(p - nearest(p)) > 0.001) goTo(nearest(p), "settle");
      }, 300);
    };
    // Keep the same act through phone rotation and browser toolbar changes.
    let lastPosition = position();
    const onResize = () => {
      if (!held) goTo(g.frame ? g.target : nearest(lastPosition), "jump");
    };
    const onScroll = () => {
      lastPosition = position();
      if (window.scrollY === g.wroteY) return;
      g.wroteY = NaN;
      stop();
      settle();
    };

    // One trackpad flick can deliver hundreds of decaying events. Only a
    // pause, reversal or a fresh acceleration can begin another step.
    let lastAt = -Infinity;
    let lastDelta = 0;
    let committedAt: number | null = null;
    let burst = 0;
    let burstAt = 0;
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.shiftKey || !e.deltaY || Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return;
      const dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? window.innerHeight : 1);
      const now = performance.now();
      const renewed = committedAt !== null && now - committedAt > 250 &&
        Math.abs(dy) >= 18 && Math.abs(dy) > 2 * Math.abs(lastDelta);
      const fresh = now - lastAt > 160 || dy * lastDelta < 0 || renewed;
      lastAt = now;
      lastDelta = dy;
      if (fresh) committedAt = null;
      if (committedAt !== null) {
        e.preventDefault();
        return;
      }
      if (fresh || now - burstAt > 80) {
        burst = 0;
        burstAt = now;
      }
      burst += dy;
      if (Math.abs(burst) < 36) {
        // Let fine movements scrub the actual document, including the scrollbar.
        interrupt();
        settle();
        return;
      }
      e.preventDefault();
      committedAt = now;
      goTo(adjacent(g.frame ? g.target : position(), dy), "glide");
    };

    // Leave horizontal swipes to the native preview scroller. A vertical
    // drag follows the finger until a flick commits to one neighbouring act.
    let touch: { x: number; y: number; at: number; start: number; vertical: boolean; done: boolean } | null = null;
    const onTouchStart = (e: TouchEvent) => {
      touch = null;
      if (e.touches.length !== 1 || (window.visualViewport?.scale ?? 1) !== 1) return;
      const { clientX: x, clientY: y } = e.touches[0];
      touch = { x, y, at: e.timeStamp, start: position(), vertical: false, done: false };
      clearTimeout(rest);
    };
    const onTouchMove = (e: TouchEvent) => {
      if (!touch || e.touches.length !== 1) return;
      const dy = touch.y - e.touches[0].clientY;
      if (!touch.vertical) {
        if (Math.abs(dy) <= Math.abs(e.touches[0].clientX - touch.x)) {
          touch = null;
          return;
        }
        touch.vertical = true;
        held = true;
        interrupt();
      }
      if (e.cancelable) e.preventDefault();
      if (touch.done) return;
      const distance = Math.abs(dy);
      if (distance >= 28 && distance / Math.max(1, e.timeStamp - touch.at) >= 0.32) {
        touch.done = true;
        goTo(adjacent(touch.start, dy), "glide");
      } else {
        window.scrollTo({ top: touch.start * range() + dy, behavior: "instant" });
      }
    };
    const onRelease = () => {
      touch = null;
      held = false;
      settle();
    };
    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      held = true;
      interrupt();
    };
    const onPointerUp = (e: PointerEvent) => {
      if (e.pointerType !== "touch") onRelease();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented) return;
      if (e.key === " " && e.target instanceof HTMLButtonElement) return;
      let target;
      switch (e.key) {
        case "Home": target = 0; break;
        case "End": target = 1; break;
        case "PageDown": case "ArrowDown": target = adjacent(position(), 1); break;
        case "PageUp": case "ArrowUp": target = adjacent(position(), -1); break;
        case " ": target = adjacent(position(), e.shiftKey ? -1 : 1); break;
        default: return;
      }
      e.preventDefault();
      goTo(target, "jump");
    };

    const controller = new AbortController();
    const { signal } = controller;
    window.addEventListener("resize", onResize, { signal });
    window.addEventListener("scroll", onScroll, { signal });
    window.addEventListener("wheel", onWheel, { signal, passive: false });
    window.addEventListener("touchstart", onTouchStart, { signal, passive: true });
    window.addEventListener("touchmove", onTouchMove, { signal, passive: false });
    window.addEventListener("touchend", onRelease, { signal });
    window.addEventListener("touchcancel", onRelease, { signal });
    window.addEventListener("pointerdown", onPointerDown, { signal });
    window.addEventListener("pointerup", onPointerUp, { signal });
    window.addEventListener("pointercancel", onPointerUp, { signal });
    window.addEventListener("keydown", onKey, { signal });
    return () => {
      controller.abort();
      interrupt();
    };
  }, [enabled, goTo, range, stop]);

  return goTo;
}
