"use client";

import { useInView } from "motion/react";
import { useRef, type ReactNode } from "react";

// One frame runs the whole page, so it reads as one bordered sheet: two rails
// from the hero's header rule to the closing rule, and a header rule with
// something at its centre for each section. A small square marks every crossing,
// as on the stages at /work/. It draws itself in order: a rule out from its
// centre, then the squares and labels at its ends, and in the hero the rails
// down from there. The motion is all CSS (see "Page frame" in room.css).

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
 * (usually a FrameNode). It draws outward from the centre the first time it's seen.
 * `index` and `label`, if given, are set small under each end, like a page header.
 */
export function FrameRule({
  index,
  label,
  position = "top",
  children,
}: {
  index?: string;
  label?: string;
  /** `top`: a header, 7.1% down the section. `bottom`: the closing rule, `--frame-end` up from its end. */
  position?: "top" | "bottom";
  children?: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const drawn = useInView(ref, { once: true });
  const place = position === "top" ? "top-[var(--frame-top)]" : "bottom-[var(--frame-end)]";

  return (
    <div
      ref={ref}
      data-drawn={drawn || undefined}
      className={`frame-rule pointer-events-none absolute inset-x-[var(--frame-x)] ${place} h-px`}
    >
      <span aria-hidden className="frame-line" />
      <i aria-hidden className="frame-cross -left-0.5" />
      <i aria-hidden className="frame-cross -right-0.5" />
      {index && (
        <div aria-hidden className="frame-label left-3">
          {index}
        </div>
      )}
      {label && (
        <div aria-hidden className="frame-label right-3">
          {label}
        </div>
      )}
      {children && (
        <div aria-hidden className="frame-centre">
          {children}
        </div>
      )}
    </div>
  );
}

/** The square at the centre of a rule: `frame-lamp` comes up with the scene, `spot-lamp` with the bio, and `frame-hollow` is unlit. */
export function FrameNode({ className, children }: { className: string; children?: ReactNode }) {
  return <span className={`frame-node ${className}`}>{children}</span>;
}
