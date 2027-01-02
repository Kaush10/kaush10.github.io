import { articles } from "../../../src/content/article-copy.mjs";
import { summaryLimit } from "../../../src/content/article-limits.mjs";
import { validLinks } from "../../../src/content/article-links.mjs";
import { routeDefaults } from "../../../src/content/locks.mjs";

export const slugs = Object.keys(articles);
const defaults = Object.fromEntries(["world", "projects", "about", "links", ...slugs.map(slug => "project:" + slug)]
  .map(route => [route, routeDefaults(route)]));

const object = value => value !== null && typeof value === "object" && !Array.isArray(value);
export const dated = record => record.updatedAt == null || typeof record.updatedAt === "string" && !Number.isNaN(Date.parse(record.updatedAt));

export function locks(record) {
  const routes = { ...defaults };
  if (record != null) {
    if (!object(record.routes) || !dated(record)) throw new Error("Invalid saved locks.");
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

export const contentKey = /^(games|playlists|articles\/[a-z0-9-]+)$/;

const text = (value, limit) => typeof value === "string" && value.trim().length > 0 && value.length <= limit;
const unique = values => new Set(values).size === values.length;
const only = (value, fields) => object(value) && Object.keys(value).every(key => fields.includes(key));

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
    && (value.links === undefined || validLinks(value.links))
    && Array.isArray(value.frames) && value.frames.length <= base.frames.length
    && value.frames.every((frame, i) => section(frame, base.frames[i]))
    && (!base.closing || section(value.closing, base.closing))));
}
