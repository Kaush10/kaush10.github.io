import { articles } from "@/content/article-copy.mjs";
import { lockPath, type Lock } from "@/lib/site-auth";
import { parseWorldContent, type WorldContent } from "@/lib/world-data";
import { valid } from "../../../workers/site-admin/src/content.mjs";
import { analyzeArticle, sameArticle } from "./article-diff";
import { placesOf, routeTitle, standing } from "./format";
import type { ArticleCopy } from "./github-publish";
import type { Session } from "./Studio";

const defaults: Record<string, ArticleCopy> = articles;
type Routes = Record<string, Lock>;

/** What a snapshot brings back. Its games and rack are checked like the rest, and stay in the file. */
export type Backup = { exportedAt: string; routes: Routes; articles: Record<string, ArticleCopy> };

export const fileLimit = 2 * 1024 * 1024;
// The Worker's own limits for one lock note and one article. The article's field limits are in article-diff.
const noteLimit = 160;
const articleLimit = 256 * 1024;

const timestamp = (value: unknown): value is string => typeof value === "string" && !Number.isNaN(Date.parse(value));

function record(value: unknown, where: string): asserts value is Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(`This isn’t a console snapshot: ${where} is missing or damaged.`);
}

function only(value: unknown, allowed: string[], where: string): asserts value is Record<string, unknown> {
  record(value, where);
  const extra = Object.keys(value).find(key => !allowed.includes(key));
  if (extra !== undefined) throw new Error(`Unexpected “${extra}” in ${where}. A snapshot never has it.`);
}

function parseLock(route: string, value: unknown, known: Routes): Lock {
  if (!Object.hasOwn(known, route)) throw new Error(`The site has no page “${route}”.`);
  const live: Record<string, unknown> = known[route];
  const where = `the lock of ${routeTitle(route)}`;
  only(value, Object.keys(live), where);
  const wrong = ["locked", "note", ...Object.keys(value)].find(key => typeof value[key] !== typeof live[key]);
  if (wrong) throw new Error(`“${wrong}” is missing or damaged in ${where}.`);
  const lock = value as Lock;
  const note = lock.note.trim();
  if (note.length > noteLimit) throw new Error(`The lock note of ${routeTitle(route)} is longer than ${noteLimit} characters.`);
  return { ...lock, note };
}

/** Its types are already checked. What is left is what the Worker would refuse. */
function checkArticle(slug: string, copy: ArticleCopy) {
  if (!Object.hasOwn(defaults, slug)) throw new Error(`The site has no article “${slug}”.`);
  const base = defaults[slug];
  const where = `the ${base.title} article`;
  only(copy, Object.keys(base), where);
  if (copy.frames.length !== base.frames.length || !copy.closing !== !base.closing) throw new Error(`The sections of ${where} don’t match the site’s.`);
  for (const frame of copy.frames) only(frame, ["heading", "caption", "paragraphs"], where);
  if (copy.closing) only(copy.closing, ["heading", "paragraphs"], where);
  const { missing, overLimit } = analyzeArticle(copy, base);
  if (missing || [...copy.frames, copy.closing].some(section => section?.paragraphs.length === 0)) throw new Error(`A required field is empty in ${where}.`);
  if (overLimit) throw new Error(`${overLimit.label} is longer than ${overLimit.limit} characters in ${where}.`);
  if (new Blob([JSON.stringify(copy)]).size > articleLimit) throw new Error(`${where[0].toUpperCase() + where.slice(1)} is larger than 256 KiB.`);
}

/** Reads an exported file, or says what is wrong with it. `known` are the pages the site has. */
export function parseBackup(text: string, known: Routes): Backup {
  let file: unknown;
  try { file = JSON.parse(text); }
  catch { throw new Error("This file isn’t valid JSON."); }
  only(file, ["version", "exportedAt", "locks", "content"], "the file");
  // The first exports had no version, and are the same as version 1.
  if (file.version !== undefined && file.version !== 1) throw new Error("This snapshot has a version that this console can’t read.");
  if (!timestamp(file.exportedAt)) throw new Error("This isn’t a console snapshot: its export date is missing or damaged.");

  only(file.locks, ["updatedAt", "routes"], "its lock record");
  if (file.locks.updatedAt !== null && !timestamp(file.locks.updatedAt)) throw new Error("The lock record has an invalid date.");
  const { routes } = file.locks;
  record(routes, "the list of pages");

  only(file.content, ["updatedAt", "articles", "games", "rack"], "its content");
  if (file.content.updatedAt !== null && !timestamp(file.content.updatedAt)) throw new Error("The content has an invalid date.");
  let content: WorldContent;
  try { content = parseWorldContent({ ...file.content, playlistsConfig: file.content.rack } as unknown as WorldContent); }
  catch { throw new Error("The articles, games or rack in this file are damaged."); }
  for (const game of content.games)
    only(game, ["id", "title", "platform", "status", "note", "ink", "mark", "featuredRank", "coverUrl", "audioSrc", "order"], "a game");
  only(content.playlistsConfig, ["pinned", "hidden", "order"], "the rack");
  if (!valid("games", content.games)) throw new Error("The games in this file are damaged.");
  if (!valid("playlists", content.playlistsConfig)) throw new Error("The rack in this file is damaged.");
  for (const [slug, copy] of Object.entries(content.articles)) checkArticle(slug, copy);

  return {
    exportedAt: file.exportedAt,
    routes: Object.fromEntries(Object.entries(routes).map(([route, lock]) => [route, parseLock(route, lock, known)])),
    articles: content.articles,
  };
}

export type FieldChange = { label: string; live: string; next: string };
/** One thing to write, as its row shows it. An article with no `copy` goes back to the repository's text. */
export type Change = { id: string; title: string; path: string; verdict: string; settings: FieldChange[]; texts: FieldChange[] }
  & ({ route: string; lock: Partial<Lock> } | { slug: string; copy: ArticleCopy | null });
export type Plan = { changes: Change[]; same: { pages: number; articles: number }; absent: number };

const onOff = (value?: boolean) => value ? "On" : "Off";

function compareLock(route: string, live: Lock, saved: Lock): Change | undefined {
  const lock: Partial<Lock> = Object.fromEntries(Object.entries(saved).filter(([key, value]) => live[key as keyof Lock] !== value));
  if (!Object.keys(lock).length) return;
  const next = { ...live, ...lock };
  const [before, after] = [live, next].map(state => standing(route, state).text);
  const settings = ([["locked", "Lock"], ...placesOf(route), ["unwritten", "Unwritten"]] as [Exclude<keyof Lock, "note">, string][])
    .filter(([key]) => key in lock).map(([key, label]) => ({ label, live: onOff(live[key]), next: onOff(next[key]) }));
  return {
    id: route, title: routeTitle(route), path: lockPath(route), route, lock, settings,
    verdict: before === after ? "Settings" : `${before} → ${after}`,
    texts: lock.note === undefined ? [] : [{ label: "Lock note", live: live.note, next: next.note }],
  };
}

function compareArticle(slug: string, live?: ArticleCopy, saved?: ArticleCopy): Change | undefined {
  const base = defaults[slug];
  const copy = saved && !sameArticle(saved, base) ? saved : null;
  if (copy ? live && sameArticle(live, copy) : !live) return;
  // The site ignores an override that no longer has the article's sections.
  const shown = live?.frames.length === base.frames.length ? live : base;
  const next = copy ?? base;
  const texts = [
    ...analyzeArticle(next, shown).edited.map(({ label, repo = "", value }) => ({ label, live: repo, next: value })),
    // Paragraphs that only the live text has.
    ...analyzeArticle(shown, next).edited.filter(field => field.repo === undefined).map(({ label, value }) => ({ label, live: value, next: "" })),
  ];
  return {
    id: "articles/" + slug, title: base.title + " article", path: lockPath("project:" + slug), slug, copy, settings: [], texts,
    verdict: copy ? `${texts.length} ${texts.length === 1 ? "field" : "fields"}` : "Reset to repository",
  };
}

/** What restoring would change. An article that the snapshot doesn't have had no override then, so it goes back to the repository's text. */
export function compare(backup: Backup, { content, locks }: Pick<Session, "content" | "locks">): Plan {
  const pages = Object.entries(backup.routes).map(([route, lock]) => compareLock(route, locks.routes[route], lock));
  const copies = Object.keys(defaults).map(slug => compareArticle(slug, content.articles[slug], backup.articles[slug]));
  const same = (changes: (Change | undefined)[]) => changes.filter(change => !change).length;
  return {
    changes: [...pages, ...copies].filter(change => change !== undefined),
    same: { pages: same(pages), articles: same(copies) },
    absent: Object.keys(locks.routes).filter(route => !Object.hasOwn(backup.routes, route)).length,
  };
}
