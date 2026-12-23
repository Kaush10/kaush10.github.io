/** The first is what a new visitor sees. */
export const MOODS = ["afterHours", "twilight", "studioLamp"] as const;
export type Mood = (typeof MOODS)[number];

export const moodLabel: Record<Mood, string> = { afterHours: "After hours", twilight: "Twilight", studioLamp: "Studio lamp" };

const KEY = "world-mood";

/** Anything that is not a mood is After hours. */
export const parseMood = (saved: string | null): Mood => MOODS.find((mood) => mood === saved) ?? MOODS[0];

// A browser that blocks storage throws on reading `localStorage` itself, and a full one on writing.
export function recallMood(): Mood {
  try {
    return parseMood(localStorage.getItem(KEY));
  } catch {
    return MOODS[0];
  }
}

export function rememberMood(mood: Mood) {
  try {
    localStorage.setItem(KEY, mood);
  } catch {}
}
