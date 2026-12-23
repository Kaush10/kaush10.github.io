/** What each tier spends, as a share of the best. Pixels cost the most, so they go first. */
export const TIERS = [
  { pixels: 1, mirror: true },
  { pixels: 0.82, mirror: true },
  { pixels: 0.67, mirror: true },
  { pixels: 0.5, mirror: false },
] as const;

export type Quality = {
  /** Index into `TIERS`. */
  tier: number;
  /** The best tier still worth a try. */
  best: number;
  /** The last step went up, so a slow stretch now proves that this tier does not fit. */
  trying: boolean;
  /** Frames since the last slow stretch or step. */
  calm: number;
  /** Seconds that the latest frames took, at most `WINDOW` of them. A step empties it. */
  times: readonly number[];
};

export const BEST: Quality = { tier: 0, best: 0, trying: false, calm: 0, times: [] };

const WINDOW = 45;
const SLOW_SECONDS = 0.021;
const STEP_DOWN_SHARE = 0.6;
const STEP_UP_SHARE = 0.1;
/** A slow stretch lasts this long. Counted in frames alone, it would take the slowest machine the longest. */
const STRETCH = { frames: 8, seconds: 0.9 };
const CALM_FRAMES = 360;

/**
 * The quality after one more frame. A mostly slow window steps down, a long calm stretch steps up.
 * Vsync hides how much time is spare, so a step up is a guess. A guess that fails is never made again,
 * which is what keeps the tiers from swinging back and forth.
 */
export function nextQuality(quality: Quality, seconds: number): Quality {
  const { tier, best, trying } = quality;
  const times = [...quality.times.slice(1 - WINDOW), seconds];
  const slow = times.filter((time) => time > SLOW_SECONDS);
  const slowShare = slow.length / times.length;
  const sustained = slow.length >= STRETCH.frames && slow.reduce((sum, time) => sum + time, 0) > STRETCH.seconds;
  if (sustained && slowShare > STEP_DOWN_SHARE && tier < TIERS.length - 1) {
    return { tier: tier + 1, best: trying ? tier + 1 : best, trying: false, calm: 0, times: [] };
  }
  const calm = slowShare > STEP_UP_SHARE ? 0 : quality.calm + 1;
  if (calm >= CALM_FRAMES && tier > best) return { tier: tier - 1, best, trying: true, calm: 0, times: [] };
  return { ...quality, calm, times };
}

/** Canvas pixels per CSS pixel. Never softer than the page around it, and never raised on a zoomed-out one. */
export const pixelRatio = (tier: number, ceiling: number) =>
  Math.max(Math.min(1, ceiling), ceiling * TIERS[tier].pixels);
