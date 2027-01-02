import games from "../../../src/content/games.json" with { type: "json" };
import { articles } from "../../../src/content/article-copy.mjs";
import { summaryLimit } from "../../../src/content/article-limits.mjs";
import { validLinks } from "../../../src/content/article-links.mjs";
import { routeDefaults } from "../../../src/content/locks.mjs";
import { contentType, error, readBytes, uploads } from "./media.mjs";

const slugs = Object.keys(articles);
const defaults = Object.fromEntries(["world", "projects", "about", "links", ...slugs.map(slug => "project:" + slug)]
  .map(route => [route, routeDefaults(route)]));

const object = value => value !== null && typeof value === "object" && !Array.isArray(value);
const dated = record => record.updatedAt == null || typeof record.updatedAt === "string" && !Number.isNaN(Date.parse(record.updatedAt));

/** A record saved before a setting existed takes that setting's default. */
export function locks(record) {
  const routes = { ...defaults };
  if (record != null) {
    if (!object(record.routes) || !dated(record)) throw new Error("Invalid saved locks.");
    // Keep projects from a newer build, including their place in each list.
    for (const [name, saved] of Object.entries(record.routes)) {
      const fallback = routeDefaults(name);
      if (!/^(?:[a-z0-9-]+|project:[a-z0-9-]+)$/.test(name) || !object(saved)
        || Object.entries(saved).some(([key, value]) => !Object.hasOwn(fallback, key) || typeof value !== typeof fallback[key])
        || saved.note?.length > 160) throw new Error("Invalid saved lock.");
      routes[name] = { ...fallback, ...saved };
    }
    if (record.order !== undefined && !validOrder(record.order, routes)) throw new Error("Invalid saved order.");
  }
  return { updatedAt: record?.updatedAt ?? null, routes, order: { home: [], work: [], ...record?.order } };
}

const keys = ["locks", "games", "playlists", ...slugs.map(slug => "articles/" + slug)];
export const contentKey = /^(games|playlists|articles\/[a-z0-9-]+)$/;

export async function saveContent(request, key, kv, storage) {
  if (contentType(request) !== "application/json") return error(415, "Expected JSON.");
  const body = await readBytes(request, 256 * 1024);
  if (!body) return error(413, "Content exceeds 256 KiB.");
  const value = await new Response(body).json().catch(() => undefined);
  if (!valid(key, value)) return error(400, "Invalid " + key + " content.");
  const versions = await storage.get("versions") ?? {};
  const updatedAt = new Date().toISOString();
  const version = crypto.randomUUID();
  const origin = new URL(request.url).origin;
  const previous = key === "games"
    ? await storage.get("uploads") ?? uploads((await kv.get(key, { type: "json" }))?.value ?? [], origin)
    : null;
  // Record the expected version first. An interrupted write must never authorize a delete.
  await storage.put("versions", { ...versions, [key]: version });
  await kv.put(key, JSON.stringify({ updatedAt, value, version }));
  if (key === "games") {
    const next = uploads(value, origin);
    const removed = [...previous].filter(file => !next.has(file));
    if (removed.length) {
      const due = Date.now() + 300_000;
      await storage.put("prune:" + due + ":" + version, removed);
      if ((await storage.getAlarm()) == null) await storage.setAlarm(due);
    }
    await storage.put("uploads", next);
  }
  return Response.json({ updatedAt });
}

// Run inside the same coordinator as saves. A stale KV snapshot cannot authorize deletion.
export async function references(kv, storage) {
  const versions = await storage.get("versions") ?? {};
  const articlesInKV = await kv.list({ prefix: "articles/", limit: 90 });
  if (!articlesInKV.list_complete) return;
  const all = new Set([...keys, ...Object.keys(versions), ...articlesInKV.keys.map(item => item.name)]);
  if (all.size > 100) return;
  const records = await kv.get([...all], { type: "json" });
  if (records.size !== all.size || articlesInKV.keys.some(item => !records.get(item.name))) return;
  for (const [key, version] of Object.entries(versions)) {
    if (records.get(key)?.version !== version) return;
  }
  const text = JSON.stringify([games, articles, await storage.get("locks"), ...records.values()])
    .replace(/%([\da-f]{2})/gi, (_, code) => String.fromCharCode(parseInt(code, 16)));
  return key => text.includes(key) || text.includes("/" + key.slice("media/".length));
}

export async function content(kv, registry) {
  const records = await kv.get(registry ? keys.slice(1) : keys, { type: "json" });
  const saved = registry ?? locks(records.get("locks"));
  const times = [saved.updatedAt];
  for (const [key, record] of records) {
    if (record == null || key === "locks") continue;
    if (!dated(record) || !valid(key, record.value)) throw new Error("Invalid saved content.");
    if (record.updatedAt) times.push(record.updatedAt);
  }
  const library = records.get("games")?.value;
  return {
    updatedAt: times.filter(Boolean).sort().at(-1) ?? null,
    locks: saved,
    games: library ?? games.map(game => ({ coverUrl: null, audioSrc: null, ...game })),
    articles: Object.fromEntries(slugs.flatMap(slug => {
      const key = "articles/" + slug;
      const record = records.get(key);
      if (record == null || record.value === null) return [];
      return [[slug, record.value]];
    })),
    playlistsConfig: records.get("playlists")?.value ?? { pinned: [], hidden: [], order: [] },
  };
}

const text = (value, limit) => typeof value === "string" && value.trim().length > 0 && value.length <= limit;
const unique = values => new Set(values).size === values.length;
const only = (value, fields) => object(value) && Object.keys(value).every(key => fields.includes(key));

/** The lists of projects on the front page and in Work. One that a list leaves out follows in the site's own order, so an empty list is that order. */
export const validOrder = (order, routes) => only(order, ["home", "work"]) && Object.values(order).every(list =>
  Array.isArray(list) && unique(list) && list.every(slug => typeof slug === "string" && Object.hasOwn(routes, "project:" + slug)));

function mediaUrl(value) {
  if (value == null) return true;
  if (!text(value, 2048) || !(value.startsWith("/") || URL.canParse(value))) return false;
  if (!URL.canParse(value, "https://kaushrajesh.com")) return false;
  const url = new URL(value, "https://kaushrajesh.com");
  return url.protocol === "https:" || url.hostname === "localhost" && url.protocol === "http:";
}

function library(value) {
  if (!Array.isArray(value) || value.length > 200) return false;
  const fields = ["id", "title", "platform", "status", "note", "ink", "mark", "featuredRank", "coverUrl", "audioSrc", "order"];
  return value.every((g, index) => only(g, fields) && text(g.id, 80) && /^[a-z0-9-]+$/.test(g.id)
    && text(g.title, 120) && text(g.platform, 40) && text(g.status, 60) && text(g.note, 500)
    && text(g.mark, 3) && text(g.ink, 7) && /^#[a-f0-9]{6}$/i.test(g.ink) && g.order === index
    && [null, 1, 2, 3].includes(g.featuredRank) && mediaUrl(g.coverUrl) && mediaUrl(g.audioSrc))
    && unique(value.map(g => g.id)) && unique(value.map(g => g.mark))
    && value.map(g => g.featuredRank).filter(Boolean).sort().join() === "1,2,3";
}

function rack(value) {
  const fields = ["pinned", "hidden", "order"];
  return only(value, fields) && fields.every(key => {
    const ids = value[key];
    return Array.isArray(ids) && unique(ids) && ids.every(id => text(id, 64) && /^[a-zA-Z0-9]+$/.test(id));
  }) && !value.pinned.some(id => value.hidden.includes(id));
}

function section(value, base) {
  const frame = "caption" in base;
  return only(value, frame ? ["heading", "caption", "paragraphs"] : ["heading", "paragraphs"])
    && (text(value.heading, 300) || (base.heading === "" && value.heading === ""))
    && (!frame || text(value.caption, 1000))
    && Array.isArray(value.paragraphs) && value.paragraphs.length > 0 && value.paragraphs.every(p => text(p, 5000));
}

export function valid(key, value) {
  if (key === "games") return library(value);
  if (key === "playlists") return rack(value);
  const slug = key.slice("articles/".length);
  const base = slugs.includes(slug) && articles[slug];
  return base && (value === null || (only(value, Object.keys(base))
    && text(value.title, 200) && text(value.summary, summaryLimit) && text(value.lead, 5000)
    // Articles saved before links could be edited have none, and keep the repository's.
    && (value.links === undefined || validLinks(value.links))
    // One saved before the site had all of its frames keeps the repository's for the rest.
    && Array.isArray(value.frames) && value.frames.length <= base.frames.length
    && value.frames.every((frame, i) => section(frame, base.frames[i]))
    && (!base.closing || section(value.closing, base.closing))));
}
