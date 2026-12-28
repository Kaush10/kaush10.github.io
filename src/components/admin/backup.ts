import { articles } from "@/content/article-copy.mjs";
import { lockPath, type ListOrder, type Lock } from "@/lib/site-auth";
import { parseWorldContent, type Game, type Rack, type WorldContent } from "@/lib/world-data";
import { valid, validOrder } from "../../../workers/site-admin/src/content.mjs";
import { analyzeArticle, sameArticle, withArticle, withLinks } from "./article-diff";
import { placesOf, routeTitle, standing } from "./format";
import type { ArticleCopy, FullArticle } from "./github-publish";
import type { Session } from "./Studio";

const defaults: Record<string, FullArticle> = articles;
type Routes = Record<string, Lock>;

/** What a snapshot brings back. */
export type Backup = { exportedAt: string; routes: Routes; order: Partial<ListOrder>; articles: Record<string, ArticleCopy>; games: Game[]; rack: Rack };

export const fileLimit = 2 * 1024 * 1024;
// The Worker's own limits for one lock note and one content write.
const noteLimit = 160;

function checkSize(value: unknown, label: string) {
  if (new Blob([JSON.stringify(value)]).size > 256 * 1024) throw new Error(`${label} is larger than 256 KiB.`);
}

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
  const { missing, overLimit } = analyzeArticle(withLinks(copy, base), base);
  if (missing || [...copy.frames, copy.closing].some(section => section?.paragraphs.length === 0)) throw new Error(`A required field is empty in ${where}.`);
  if (overLimit) throw new Error(`${overLimit.label} is longer than ${overLimit.limit} characters in ${where}.`);
  checkSize(copy, `The ${base.title} article`);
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

  only(file.locks, ["updatedAt", "routes", "order"], "its lock record");
  if (file.locks.updatedAt !== null && !timestamp(file.locks.updatedAt)) throw new Error("The lock record has an invalid date.");
  // Snapshots from before the lists could be ordered leave the order alone.
  const { routes, order = {} } = file.locks;
  record(routes, "the list of pages");
  if (!validOrder(order, known)) throw new Error("The Landing or Work order in this file is damaged, or names a project that the site doesn’t have.");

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
  checkSize(content.games, "The game library");
  checkSize(content.playlistsConfig, "The rack");
  for (const [slug, copy] of Object.entries(content.articles)) checkArticle(slug, copy);

  return {
    exportedAt: file.exportedAt,
    routes: Object.fromEntries(Object.entries(routes).map(([route, lock]) => [route, parseLock(route, lock, known)])),
    order: order as Partial<ListOrder>,
    articles: content.articles, games: content.games, rack: content.playlistsConfig,
  };
}

export const sections = { pages: "Pages", articles: "Articles", games: "World Games", rack: "CD Rack" } as const;
export type Section = keyof typeof sections;
export type FieldChange = { label: string; live: string; next: string };
export type Row = { title: string; path?: string; verdict: string; settings: FieldChange[]; texts: FieldChange[] };
/**
 * One write to the Worker, and the rows that show it. The games are saved together, and so is the rack.
 * Other than for a lock or an order, the `id` is the record that `data` is saved under.
 */
export type Change = { id: string; section: Section; title: string; rows: Row[] }
  & ({ route: string; lock: Partial<Lock> } | { order: Partial<ListOrder> } | { data: unknown; apply(content: WorldContent): WorldContent });
export type Plan = { changes: Change[]; same: { pages: number; articles: number; games: number; rack: boolean }; absent: number };

export const counted = (count: number, one: string) => `${count} ${one}${count === 1 ? "" : "s"}`;
const onOff = (value?: boolean) => value ? "On" : "Off";

function compareLock(route: string, live: Lock, saved: Lock): Change | undefined {
  const lock: Partial<Lock> = Object.fromEntries(Object.entries(saved).filter(([key, value]) => live[key as keyof Lock] !== value));
  if (!Object.keys(lock).length) return;
  const next = { ...live, ...lock };
  const [before, after] = [live, next].map(state => standing(route, state).text);
  const settings = ([["locked", "Lock"], ...placesOf(route), ["unwritten", "Unwritten"]] as [Exclude<keyof Lock, "note">, string][])
    .filter(([key]) => key in lock).map(([key, label]) => ({ label, live: onOff(live[key]), next: onOff(next[key]) }));
  const title = routeTitle(route);
  return { id: route, section: "pages", title, route, lock, rows: [{
    title, path: lockPath(route), settings,
    verdict: before === after ? "Settings" : `${before} → ${after}`,
    texts: lock.note === undefined ? [] : [{ label: "Lock note", live: live.note, next: next.note }],
  }] };
}

function compareArticle(slug: string, live?: ArticleCopy, saved?: ArticleCopy): Change | undefined {
  const base = defaults[slug];
  const before = live && withLinks(live, base);
  const next = saved ? withLinks(saved, base) : base;
  const copy = saved && !sameArticle(next, base) ? saved : null;
  if (copy ? before && sameArticle(before, next) : !live) return;
  // The site ignores an override that no longer has the article's sections.
  const shown = before?.frames.length === base.frames.length ? before : base;
  const texts = [
    ...analyzeArticle(next, shown).edited.map(({ label, repo = "", value }) => ({ label, live: repo, next: value })),
    // Paragraphs that only the live text has.
    ...analyzeArticle(shown, next).edited.filter(field => field.repo === undefined).map(({ label, value }) => ({ label, live: value, next: "" })),
  ];
  const title = base.title + " article";
  return {
    id: "articles/" + slug, section: "articles", title, data: copy,
    apply: content => ({ ...content, articles: withArticle(content.articles, slug, copy) }),
    rows: [{ title, path: lockPath("project:" + slug), settings: [], texts, verdict: copy ? counted(texts.length, "field") : "Reset to repository" }],
  };
}

const facts = [["featuredRank", "Featured"], ["platform", "Platform"], ["status", "Status"], ["mark", "Mark"], ["ink", "Ink"]] as const;
const prose = [["title", "Title"], ["note", "Note"], ["coverUrl", "Cover art"], ["audioSrc", "Hover audio"]] as const;

/** An added game shows what comes with it, and a removed one what is lost. */
function compareGame(live?: Game, saved?: Game): Row | undefined {
  const both = live && saved;
  const { id, title } = (saved ?? live)!;
  const shown = (key: keyof Game, game?: Game) => {
    const value = game?.[key] ?? "";
    return key === "featuredRank" && value ? "#" + value : String(value);
  };
  const differing = (fields: readonly (readonly [keyof Game, string])[], none: string) => fields
    .map(([key, label]) => ({ label, live: shown(key, live) || none, next: shown(key, saved) || none }))
    .filter(field => field.live !== field.next);
  const settings = differing(facts, both ? "None" : "");
  const texts = differing(prose, "").filter(({ label }) => both || label !== "Title");
  if (both && !settings.length && !texts.length) return;
  return { title, path: id, settings, texts, verdict: !live ? "Added" : !saved ? "Removed" : counted(settings.length + texts.length, "field") };
}

const orderRow = (live: string, next: string): Row => ({ title: "Order", verdict: "Reordered", settings: [], texts: [{ label: "First to last", live, next }] });

function compareOrder(list: keyof ListOrder, live: string[], saved = live): Change | undefined {
  if (live.join() === saved.join()) return;
  const listed = (slugs: string[]) => slugs.map(slug => routeTitle("project:" + slug)).join(" · ") || "Default order";
  const title = list === "home" ? "Landing order" : "Work order";
  return { id: "order/" + list, section: "pages", title, order: { [list]: saved }, rows: [{ ...orderRow(listed(live), listed(saved)), title }] };
}

/** Only shared names need an id to tell the two sides of a move apart. */
function labels(entries: Iterable<[string, string]>) {
  const ids = new Map<string, string>();
  const shared = new Set<string>();
  for (const [id, name] of entries) {
    if (ids.has(name) && ids.get(name) !== id) shared.add(name);
    ids.set(name, id);
  }
  return (id: string, name: string) => shared.has(name) ? `${name} (${id})` : name;
}

function compareGames(live: Game[], saved: Game[]): Row[] {
  const [before, after] = [live, saved].map(games => new Map(games.map(game => [game.id, game])));
  const rows = [...new Set([...after.keys(), ...before.keys()])].map(id => compareGame(before.get(id), after.get(id))).filter(row => row !== undefined);
  // Games that only come or go don't reorder the rest, as long as the new ones come last.
  const kept = [...live.filter(({ id }) => after.has(id)), ...saved.filter(({ id }) => !before.has(id))];
  if (saved.some(({ id }, i) => id !== kept[i].id)) {
    const label = labels([...live, ...saved].map(({ id, title }) => [id, title]));
    const listed = (games: Game[]) => games.map(({ id, title }) => label(id, title)).join(" · ");
    rows.push(orderRow(listed(live), listed(saved)));
  }
  return rows;
}

function compareRack(live: Rack, saved: Rack, names: Map<string, string>): Row[] {
  const label = labels(names);
  const name = (id: string) => label(id, names.get(id) ?? id);
  const shelf = (rack: Rack, id: string) => rack.pinned.includes(id) ? "Pinned" : rack.hidden.includes(id) ? "Hidden" : "Visible";
  const settings = [...new Set([live, saved].flatMap(({ pinned, hidden }) => [...pinned.toSorted(), ...hidden.toSorted()]))]
    .map(id => ({ label: name(id), live: shelf(live, id), next: shelf(saved, id) })).filter(({ live, next }) => live !== next);
  const listed = ({ order }: Rack) => order.map(name).join(" · ") || "As Spotify lists them";
  return [
    ...settings.length ? [{ title: "Shelves", verdict: counted(settings.length, "playlist"), settings, texts: [] }] : [],
    ...live.order.join() === saved.order.join() ? [] : [orderRow(listed(live), listed(saved))],
  ];
}

/**
 * What restoring would change. An article that the snapshot doesn't have had no override then, so it goes back to the repository's text.
 * The rack only holds ids, so `names` are what its playlists are called.
 */
export function compare({ routes, order, articles, games, rack }: Backup, { content, locks }: Pick<Session, "content" | "locks">, names: Map<string, string>): Plan {
  const pages = Object.entries(routes).map(([route, lock]) => compareLock(route, locks.routes[route], lock));
  const lists = (["home", "work"] as const).map(list => compareOrder(list, locks.order[list], order[list]));
  const copies = Object.keys(defaults).map(slug => compareArticle(slug, content.articles[slug], articles[slug]));
  const same = (changes: (Change | undefined)[]) => changes.filter(change => !change).length;
  const gameRows = compareGames(content.games, games);
  const rackRows = compareRack(content.playlistsConfig, rack, names);
  const changed = new Set(gameRows.map(({ path }) => path));
  const records: Change[] = [
    { id: "games", section: "games", title: sections.games, rows: gameRows, data: games, apply: content => ({ ...content, games }) },
    { id: "playlists", section: "rack", title: sections.rack, rows: rackRows, data: rack, apply: content => ({ ...content, playlistsConfig: rack }) },
  ];
  return {
    changes: [...[...pages, ...lists, ...copies].filter(change => change !== undefined), ...records.filter(({ rows }) => rows.length)],
    same: { pages: same(pages), articles: same(copies), games: games.filter(({ id }) => !changed.has(id)).length, rack: !rackRows.length },
    absent: Object.keys(locks.routes).filter(route => !Object.hasOwn(routes, route)).length,
  };
}
