import games from "../../../src/content/games.json" with { type: "json" };
import { articles } from "../../../src/content/article-copy.mjs";
import { routeDefaults } from "../../../src/content/locks.mjs";

const slugs = Object.keys(articles);
const defaults = Object.fromEntries(["world", "projects", "about", "links", ...slugs.map(slug => "project:" + slug)]
  .map(route => [route, routeDefaults(route)]));

/** A record saved before a setting existed takes that setting's default. */
export function locks(record) {
  const routes = Object.fromEntries(Object.entries(defaults).map(([route, fallback]) =>
    [route, { ...fallback, ...record?.routes[route] }]));
  return { updatedAt: record?.updatedAt ?? null, routes };
}

const keys = ["locks", "games", "playlists", ...slugs.map(slug => "articles/" + slug)];

export async function content(kv) {
  const records = await kv.get(keys, { type: "json" });
  const times = [...records.values()].filter(Boolean).map(record => record.updatedAt);
  return {
    updatedAt: times.sort().at(-1) ?? null,
    locks: locks(records.get("locks")),
    games: (records.get("games")?.value ?? games).map(game => ({ coverUrl: null, audioSrc: null, ...game })),
    articles: Object.fromEntries(slugs.flatMap(slug => {
      const copy = records.get("articles/" + slug)?.value;
      return copy ? [[slug, copy]] : [];
    })),
    playlistsConfig: records.get("playlists")?.value ?? { pinned: [], hidden: [], order: [] },
  };
}

const text = (value, limit) => typeof value === "string" && value.trim().length > 0 && value.length <= limit;
const unique = values => new Set(values).size === values.length;
const only = (value, fields) => value && typeof value === "object" && Object.keys(value).every(key => fields.includes(key));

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
    && text(value.title, 200) && text(value.summary, 1500) && text(value.lead, 5000)
    && Array.isArray(value.frames) && value.frames.length === base.frames.length
    && value.frames.every((frame, i) => section(frame, base.frames[i]))
    && (!base.closing || section(value.closing, base.closing))));
}
