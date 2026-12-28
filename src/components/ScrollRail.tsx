import { type MotionValue, motion, useSpring, useTransform, useVelocity } from "motion/react";
import type { ComponentProps } from "react";

/** Scroll speed, in rail lengths per second, that stretches the pill from a square on its tick to twice its height. */
const FULL_SPEED = 1.1;

type Stop = { label: string; /** Shown beside the stop when it is pointed at. */ name?: string };

/**
 * The way through a room: a hairline in the right margin, a stop per part of
 * it, evenly spaced, and a pill that rides the scroll. A tap on a stop goes
 * there. Dragging along it is up to the room (it sets `data-scrubbing`).
 */
export function ScrollRail({ stops, progress, reduceMotion, onSeek, className = "", ...props }: ComponentProps<typeof motion.nav> & {
  stops: readonly Stop[];
  /** 0..1 along the rail. */
  progress: MotionValue<number>;
  reduceMotion: boolean;
  onSeek: (stop: number) => void;
}) {
  const y = useTransform(progress, (p) => `${p * 100}%`);
  const velocity = useVelocity(progress);
  const speed = useSpring(useTransform(velocity, Math.abs), { stiffness: 320, damping: 40, mass: 0.5 });
  // The pill is cut out of its 7x14 box: a square 7x7 at rest, a bar 3x14 at speed.
  // Both are an odd number wide, so the 1px line runs down their exact middle.
  const clipPath = useTransform(speed, (v) => {
    const stretch = reduceMotion ? 0 : 1 - (1 - Math.min(1, Math.abs(v) / FULL_SPEED)) ** 2;
    return `inset(${(1 - stretch) * 3.5}px ${stretch * 2}px round 1px)`;
  });

  const gaps = stops.length - 1;
  const at = (stop: number) => ({ top: `${(stop / gaps) * 100}%` });

  return (
    <motion.nav {...props} data-scroll-rail className={`scroll-rail ${className}`}>
      {/* Whole pixels between stops: a tick is drawn on one, and the pill, which can be between two, would rest beside it. */}
      <div className="rail-track" style={{ height: `round(down, 100% - 1px, ${gaps}px)` }}>
        <span aria-hidden className="rail-lines">
          {stops.map(({ label }, i) => <span key={label} style={at(i)} />)}
        </span>
        {stops.map(({ label, name }, i) => (
          <button key={label} type="button" aria-label={label} onClick={() => onSeek(i)} style={at(i)}>
            {name && <span aria-hidden>{name}</span>}
          </button>
        ))}
        <motion.span aria-hidden style={{ y }} className="rail-pill">
          <motion.span data-rail-thumb style={{ clipPath }} />
        </motion.span>
      </div>
    </motion.nav>
  );
}
