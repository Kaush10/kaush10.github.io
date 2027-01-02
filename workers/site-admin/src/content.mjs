import games from "../../../src/content/games.json" with { type: "json" };
import { articles } from "../../../src/content/article-copy.mjs";
import { contentType, error, readBytes, uploads } from "./media.mjs";
import { contentKey, dated, locks, slugs, valid, validOrder } from "./validation.mjs";

export { contentKey, locks, valid, validOrder };

const keys = ["locks", "games", "playlists", ...slugs.map(slug => "articles/" + slug)];
export const itemKeys = keys.slice(1);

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

export async function content(kv, registry, prefetched) {
  const records = prefetched ?? await kv.get(registry ? itemKeys : keys, { type: "json" });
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
