"use client";

import { useInView } from "motion/react";
import { useRef, type ReactNode } from "react";

// One frame runs the whole page, so it reads as one bordered sheet: two rails
// from the hero's header rule to the closing rule, and a header rule with
// something at its centre for each section. It draws itself in order: a rule
// out from its centre, then its labels, and in the hero the rails down from
// the rule's ends. The motion is all CSS (see "Page frame" in room.css).

/** The frame's side rails. The hero's length traces downward on entry, and the rest is already there below it. */
export function FrameRails() {
  return (
    <div aria-hidden className="frame-rails">
      <span className="left-[var(--frame-x)]" />
      <span className="right-[var(--frame-x)]" />
    </div>
  );
}

/**
 * A section's header rule, spanning rail to rail with something at its centre
 * (usually a dot). It draws outward from the centre the first time it's seen.
 * `index` and `label` are set small under each end, like a page header.
 */
export function FrameRule({
  index,
  label,
  position = "top",
  children,
}: {
  index: string;
  label: string;
  /** `top`: a header, 7.1% down the section. `bottom`: the closing rule, 7.1% up from its end. */
  position?: "top" | "bottom";
  children?: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const drawn = useInView(ref, { once: true });
  const place = position === "top" ? "top-[var(--frame-top)]" : "bottom-[var(--frame-top)]";

  return (
    <div
      ref={ref}
      data-drawn={drawn || undefined}
      className={`frame-rule pointer-events-none absolute inset-x-[var(--frame-x)] ${place} h-px`}
    >
      <span aria-hidden className="frame-line" />
      <div aria-hidden className="frame-label left-3">
        {index}
      </div>
      <div aria-hidden className="frame-label right-3">
        {label}
      </div>
      {children && (
        <div aria-hidden className="frame-centre">
          {children}
        </div>
      )}
    </div>
  );
}

/** A dot for the centre of a rule. `lamp` is the hero's, which comes up with the scene; `ring` is unlit. */
export function FrameDot({ variant }: { variant: "lamp" | "ring" }) {
  return (
    <span
      className={`block rounded-full ${
        {
          lamp: "frame-lamp",
          ring: "size-[calc(var(--frame-dot)*0.42)] border border-white/25 bg-black",
        }[variant]
      }`}
    />
  );
}
