import { type MotionValue, motion, useSpring, useTransform, useVelocity } from "motion/react";
import type { ComponentProps } from "react";

/** Scroll speed, in rail lengths per second, that stretches the pill from a square on its tick to twice its height. */
const FULL_SPEED = 1.1;

type Stop = { label: string; /** Shown beside the stop when it is pointed at. */ name?: string };

/**
 * The way through a room: a hairline in the right margin, a stop per part of
 * it, evenly spaced, and a pill that rides the scroll. A tap on a stop goes
 * there. Dragging along it is up to the room (it sets `data-scrubbing`). At
 * the very top a cue hangs below it, unless the room turns it off.
 */
export function ScrollRail({ stops, progress, reduceMotion, onSeek, showCue = true, className = "", ...props }: ComponentProps<typeof motion.nav> & {
  stops: readonly Stop[];
  /** 0..1 along the rail. */
  progress: MotionValue<number>;
  reduceMotion: boolean;
  onSeek: (stop: number) => void;
  showCue?: boolean;
}) {
  const y = useTransform(progress, (p) => `${p * 100}%`);
  const cue = useTransform(progress, [0, 0.05], [0.6, 0]);
  const velocity = useVelocity(progress);
  const speed = useSpring(useTransform(velocity, Math.abs), { stiffness: 320, damping: 40, mass: 0.5 });
  // The pill is cut out of its 7x14 box: a square 7x7 at rest, a bar 4x14 at speed.
  const clipPath = useTransform(speed, (v) => {
    const stretch = reduceMotion ? 0 : 1 - (1 - Math.min(1, Math.abs(v) / FULL_SPEED)) ** 2;
    return `inset(${(1 - stretch) * 3.5}px ${stretch * 1.5}px round 1px)`;
  });

  return (
    <motion.nav {...props} data-scroll-rail className={`scroll-rail ${className}`}>
      {stops.map(({ label, name }, i) => (
        <button key={label} type="button" aria-label={label} onClick={() => onSeek(i)} style={{ top: `${(i / (stops.length - 1)) * 100}%` }}>
          {name && <span aria-hidden>{name}</span>}
        </button>
      ))}
      <motion.span aria-hidden style={{ y }} className="rail-pill">
        <motion.span data-rail-thumb style={{ clipPath }} />
      </motion.span>
      {showCue && (
        <motion.span aria-hidden style={{ opacity: cue }} className="scroll-cue">
          scroll
        </motion.span>
      )}
    </motion.nav>
  );
}
