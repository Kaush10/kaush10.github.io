/** In the order the evening brings them. */
export const MOODS = ["daylight", "golden", "night"] as const;
export type Mood = (typeof MOODS)[number];

export const moodLabel: Record<Mood, string> = { daylight: "Daylight", golden: "Golden hour", night: "Night" };

const KEY = "world-mood";

/** Anything that is not a mood is daylight. */
export const parseMood = (saved: string | null): Mood => MOODS.find((mood) => mood === saved) ?? "daylight";

// A browser that blocks storage throws on reading `localStorage` itself, and a full one on writing.
export function recallMood(): Mood {
  try {
    return parseMood(localStorage.getItem(KEY));
  } catch {
    return "daylight";
  }
}

export function rememberMood(mood: Mood) {
  try {
    localStorage.setItem(KEY, mood);
  } catch {}
}
