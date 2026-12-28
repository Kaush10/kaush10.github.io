import { articles } from "@/content/article-copy.mjs";
import type { Tone } from "@/components/console/ui";
import { lockPath, type Lock, type Placement } from "@/lib/site-auth";

// One compact record per article, plus games, rack and room for locks and metadata.
export const recordLimit = 256 * 1024;
export const timestamp = (value: unknown): value is string => typeof value === "string" && !Number.isNaN(Date.parse(value));
export const fileLimit = (Object.keys(articles).length + 3) * recordLimit;

export function snapshotText(data: object) {
  const pretty = JSON.stringify(data, null, 2);
  return new Blob([pretty]).size <= fileLimit ? pretty : JSON.stringify(data);
}

const titles: Record<string, string> = {
  projects: "Work",
  ...Object.fromEntries(Object.entries(articles).map(([slug, copy]) => ["project:" + slug, copy.title])),
};

/** What a lock's route is called: an article's title, or the room's name. */
export const routeTitle = (route: string) => titles[route] ?? route[0].toUpperCase() + route.slice(1);
export const isProject = (route: string) => route.startsWith("project:");
/** A route in the Console's own links: `#pages/fuhdev`, `#articles/corp`. */
export const routeKey = (route: string) => route.replace("project:", "");

const projectPlaces: [Placement, string][] = [["showOnHome", "Landing"], ["showInProjects", "Work"]];
const roomPlaces: [Placement, string][] = [["showInNav", "Nav"]];
/** The lists a page can be in. */
export const placesOf = (route: string) => isProject(route) ? projectPlaces : roomPlaces;
/** In none of them. The page itself still opens. */
export const isHidden = (route: string, lock: Lock) => placesOf(route).every(([place]) => !lock[place]);

export const presets = {
  Public: { locked: false, showOnHome: true, showInProjects: true },
  Unlisted: { locked: false, showOnHome: false, showInProjects: false },
  Private: { locked: true, showOnHome: false, showInProjects: false },
};
export type Preset = keyof typeof presets;
export const fits = (lock: Lock, name: Preset) =>
  Object.entries(presets[name]).every(([setting, value]) => lock[setting as keyof Lock] === value);

/** What turning Unwritten on or off changes, and what the Console says once it has. */
export const writing = (route: string, unwritten: boolean) => ({
  change: { [route]: { unwritten } },
  message: `${routeTitle(route)} shows ${unwritten ? "only its pictures" : "its article"}.`,
});

export function standing(route: string, lock: Lock): { tone: Tone; text: string } {
  const hidden = isHidden(route, lock);
  if (lock.locked) return { tone: "amber", text: hidden ? "Private" : "Locked" };
  return hidden ? { tone: "off", text: "Unlisted" } : { tone: "green", text: "Public" };
}

/** What a page answers to when a list is narrowed: its name, its address and how it stands. */
export const matches = (route: string, lock: Lock, query: string) =>
  [routeTitle(route), lockPath(route), state(route, lock)].join(" ").toLowerCase().includes(query.trim().toLowerCase());

export const state = (route: string, lock: Lock) =>
  [standing(route, lock).text, lock.locked && "Locked", lock.unwritten && "Unwritten Pics only"].filter(Boolean).join(" ");

export const date = (value: string) => new Date(value).toLocaleDateString("en-US", { dateStyle: "medium" });
export const dateTime = (value: string) => new Date(value).toLocaleString("en-US", {
  month: "short", day: "numeric", hour: "numeric", minute: "2-digit",
});
