"use client";

import { useMotionValue, useMotionValueEvent, useScroll, useTransform } from "motion/react";
import { useReducedMotion } from "@/components/useReducedMotion";
import { type PointerEvent, useLayoutEffect, useRef } from "react";
import { ScrollRail } from "@/components/ScrollRail";

/** The parts of the page, numbered as its own rules number them. Each starts where `id` does; the last is the page's end. */
const STOPS = [
  { name: "00 About", label: "About" },
  { name: "01 Bio", label: "Bio", id: "about" },
  { name: "02 Archive", label: "Archive", id: "archive-page" },
  { name: "03 Resume", label: "Resume" },
];

/** A pointer that has moved this many px is dragging the pill, not tapping a stop. */
const SLOP = 5;
/** Taken hold of this near the pill, in px, the pill keeps its place under the finger. */
const PILL_REACH = 22;
/** The rail stays up this long after the page last moved. */
const REST_MS = 800;

/** Where `value` falls along `from`, carried over to the same place along `to`. Both rise. */
function carry(value: number, from: readonly number[], to: readonly number[]) {
  const next = from.findIndex((edge, i) => i > 0 && (value < edge || i === from.length - 1));
  const [a, b] = [from[next - 1], from[next]];
  return to[next - 1] + Math.min(1, Math.max(0, (value - a) / (b - a))) * (to[next] - to[next - 1]);
}

const PLACES = STOPS.map((_, i) => i / (STOPS.length - 1));

/**
 * `/about/`'s rail: the horizon's, in the same margin. The parts of the page
 * are far from equal in length, so the pill's pace changes at each stop, and
 * it is always on a stop's tick when that part begins. The page scrolls
 * freely, so a drag leaves it wherever it is let go. It shows only while the
 * page is moving or the rail is in use (`.room-rail` in room.css).
 */
export function RoomRail() {
  const reduceMotion = useReducedMotion();
  const { scrollY } = useScroll();
  /** Where each part starts, in px of scroll. Measured only when the page changes size. */
  const starts = useMotionValue(PLACES);
  const progress = useTransform(() => carry(scrollY.get(), starts.get(), PLACES));
  const grip = useRef<{ id: number; y: number; top: number; height: number; offset: number; dragging: boolean } | null>(null);
  const dragged = useRef(false);
  const rail = useRef<HTMLElement>(null);
  const rest = useRef<ReturnType<typeof setTimeout>>(undefined);

  useMotionValueEvent(scrollY, "change", () => {
    rail.current?.toggleAttribute("data-scrolling", true);
    clearTimeout(rest.current);
    rest.current = setTimeout(() => rail.current?.toggleAttribute("data-scrolling", false), REST_MS);
  });

  // Its clean-up has to come before the page is next measured, or on the way out it would look for parts that are gone.
  useLayoutEffect(() => {
    const root = document.documentElement;
    const measure = () => {
      const end = root.scrollHeight - window.innerHeight;
      starts.set(STOPS.map(({ id }, i) => {
        const part = id && document.getElementById(id)!;
        const top = part ? part.getBoundingClientRect().top + window.scrollY - parseFloat(getComputedStyle(part).scrollMarginTop) : i && end;
        return Math.min(top, end);
      }));
    };
    const observer = new ResizeObserver(measure);
    observer.observe(document.body);
    window.addEventListener("resize", measure);
    return () => {
      clearTimeout(rest.current);
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [starts]);

  const press = (e: PointerEvent<HTMLElement>) => {
    dragged.current = false;
    if (!e.isPrimary || e.button > 0) return;
    const { top, height } = e.currentTarget.getBoundingClientRect();
    const toPill = top + progress.get() * height - e.clientY;
    grip.current = { id: e.pointerId, y: e.clientY, top, height, offset: Math.abs(toPill) < PILL_REACH ? toPill : 0, dragging: false };
  };
  const move = (e: PointerEvent<HTMLElement>) => {
    const held = grip.current;
    if (held?.id !== e.pointerId) return;
    if (!held.dragging) {
      if (Math.abs(e.clientY - held.y) < SLOP) return;
      held.dragging = dragged.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      e.currentTarget.toggleAttribute("data-scrubbing", true);
    }
    const place = Math.min(1, Math.max(0, (e.clientY + held.offset - held.top) / held.height));
    window.scrollTo({ top: carry(place, PLACES, starts.get()), behavior: "instant" });
  };
  const lift = (e: PointerEvent<HTMLElement>) => {
    if (grip.current?.id !== e.pointerId) return;
    grip.current = null;
    e.currentTarget.toggleAttribute("data-scrubbing", false);
  };

  return (
    <ScrollRail
      ref={rail}
      aria-label="Page"
      showCue={false}
      stops={STOPS}
      progress={progress}
      reduceMotion={reduceMotion}
      className="room-rail"
      onSeek={(stop) => window.scrollTo({ top: starts.get()[stop], behavior: reduceMotion ? "instant" : "smooth" })}
      onPointerDown={press}
      onPointerMove={move}
      onPointerUp={lift}
      onPointerCancel={lift}
      onLostPointerCapture={e => { if (e.target === e.currentTarget) lift(e); }}
      onPointerLeave={e => { if (!grip.current?.dragging) lift(e); }}
      // The click that can follow a drag must not also seek. One from the keyboard has no detail.
      onClickCapture={(e) => { if (dragged.current && e.detail) e.stopPropagation(); }}
    />
  );
}
