import { type MotionValue, motion, useMotionValueEvent, useSpring, useTransform, useVelocity } from "motion/react";
import type { ComponentProps } from "react";

/** Scroll speed, in rail lengths per second, that stretches the pill from a square on its tick to twice its height. */
const FULL_SPEED = 1.1;
const PILL_REACH = 22;
const TICK_CENTER = 0.5;

type Stop = { label: string; /** Shown beside the stop when it is pointed at. */ name?: string };

export function grabRail(rail: HTMLElement, progress: number, y: number) {
  const track = rail.querySelector(".rail-track")!;
  const { top, height } = track.getBoundingClientRect();
  const distance = top + TICK_CENTER + progress * height - y;
  const offset = Math.abs(distance) < PILL_REACH ? distance : 0;
  return (clientY: number) => {
    const { top, height } = track.getBoundingClientRect();
    if (height) progress = (clientY + offset - top - TICK_CENTER) / height;
    return progress;
  };
}

function MovingThumb({ progress }: { progress: MotionValue<number> }) {
  const velocity = useVelocity(progress);
  const speed = useSpring(0, { stiffness: 320, damping: 40, mass: 0.5 });
  useMotionValueEvent(velocity, "change", v => speed.set(Math.abs(v)));
  const clipPath = useTransform(speed, (v) => {
    const stretch = 1 - (1 - Math.min(1, Math.abs(v) / FULL_SPEED)) ** 2;
    return `inset(${(1 - stretch) * 3.5}px ${stretch * 2}px round 1px)`;
  });
  return <motion.span data-rail-thumb style={{ clipPath }} />;
}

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
          {reduceMotion ? <span data-rail-thumb style={{ clipPath: "inset(3.5px 0px round 1px)" }} /> : <MovingThumb progress={progress} />}
        </motion.span>
      </div>
    </motion.nav>
  );
}
