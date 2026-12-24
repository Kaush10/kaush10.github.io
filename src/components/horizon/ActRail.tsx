import { type MotionValue, motion, useSpring, useTransform, useVelocity } from "motion/react";
import type { Act } from "./act-engine";
import { INK, PAPER_INK, darknessAt } from "./horizon-pose";

const STOPS = ["Act 1: Kaush Rajesh", "Act 2: about and work", "Act 3: elsewhere and links"];

/** Scroll speed, in progress per second, that stretches the pill from a bar on its tick into a droplet. */
const FULL_SPEED = 1.1;

/**
 * The way through: a hairline in the right margin, a stop per act, and a pill
 * that rides the scroll. A tap on a stop goes there. Dragging anywhere along
 * it moves the acts themselves (act-scroll.ts listens for that). At the very
 * top a cue hangs below it.
 */
export function ActRail({ progress, presence, reduceMotion, onSeek }: {
  progress: MotionValue<number>;
  presence: MotionValue<number>;
  reduceMotion: boolean;
  onSeek: (act: Act) => void;
}) {
  const color = useTransform(
    useTransform(progress, (p) => darknessAt(p, [[0.48, 0.44], [0.48, 0.5], [0.48, 0.56]])),
    [0, 1],
    [INK, PAPER_INK],
  );
  const top = useTransform(progress, (p) => `${p * 100}%`);
  const cue = useTransform(progress, [0, 0.05], [0.6, 0]);
  const velocity = useVelocity(progress);
  const speed = useSpring(useTransform(velocity, Math.abs), { stiffness: 320, damping: 40, mass: 0.5 });
  const stretch = useTransform(speed, (v) => (reduceMotion ? 0 : 1 - (1 - Math.min(1, Math.abs(v) / FULL_SPEED)) ** 2));
  const width = useTransform(stretch, [0, 1], [12, 4.5]);
  const height = useTransform(stretch, [0, 1], [3, 13]);

  return (
    <motion.nav aria-label="Acts" data-scroll-rail style={{ color, opacity: presence }} className="act-rail">
      {STOPS.map((label, act) => (
        <button key={label} type="button" aria-label={label} onClick={() => onSeek(act as Act)} style={{ top: `${act * 50}%` }} />
      ))}
      <motion.span aria-hidden style={{ top }} className="act-pill">
        <motion.span data-rail-thumb style={{ width, height }} />
      </motion.span>
      <motion.span aria-hidden style={{ opacity: cue }} className="scroll-cue">
        scroll
      </motion.span>
    </motion.nav>
  );
}
