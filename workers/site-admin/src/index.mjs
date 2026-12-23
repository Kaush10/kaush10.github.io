import { createHash, timingSafeEqual } from "node:crypto";
import { content, valid } from "./content.mjs";
import { error, media, partial, readBytes, writeMedia } from "./media.mjs";

const origins = new Set(["https://kaushrajesh.com", "http://localhost:3000"]);
const mediaKey = /^media\/[a-zA-Z0-9][a-zA-Z0-9._-]{0,119}$/;
const digest = value => createHash("sha256").update(value).digest();

async function publish(token) {
  if (!token) return Response.json({ configured: false });
  const result = await fetch("https://api.github.com/repos/Kaush10/kaush10.github.io/actions/workflows/deploy.yml/dispatches", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + token,
      "User-Agent": "kaush-site",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ ref: "main" }),
  });
  return result.ok ? Response.json({ configured: true }) : error(502, "GitHub declined the publish request.");
}

async function admin(request, env, key) {
  const { SITE_CONTENT: kv, ADMIN_SECRET: secret } = env;
  if (!secret) return error(503, "Admin access is not configured.");
  if (!timingSafeEqual(digest(request.headers.get("Authorization") ?? ""), digest("Bearer " + secret))) {
    return error(401, "Invalid admin token.");
  }
  const method = request.method;
  if (method === "GET" && key === "session") return Response.json({ authenticated: true });
  if (method === "GET" && key === "content") return Response.json(await content(kv));
  if (method === "POST" && key === "publish") return publish(env.GITHUB_PUBLISH_TOKEN);
  if ((method === "PUT" || method === "DELETE") && mediaKey.test(key)) return writeMedia(request, kv, key);
  if (method !== "PUT") return error(405, "Method not allowed.");
  if (!/^(games|playlists|articles\/[a-z0-9-]+)$/.test(key)) return error(404, "Unknown resource.");
  if (request.headers.get("Content-Type")?.split(";")[0] !== "application/json") return error(415, "Expected JSON.");
  const body = await readBytes(request, 256 * 1024);
  if (!body) return error(413, "Content exceeds 256 KiB.");
  const value = await new Response(body).json().catch(() => undefined);
  if (!valid(key, value)) return error(400, "Invalid " + key + " content.");
  const updatedAt = new Date().toISOString();
  await kv.put(key, JSON.stringify({ updatedAt, value }));
  return Response.json({ updatedAt });
}

async function read(request, kv, key, ctx) {
  if (request.method !== "GET") return error(405, "Method not allowed.");
  if (key !== "content" && !mediaKey.test(key)) return error(404, "Unknown resource.");
  const cache = globalThis.caches?.default;
  const url = new URL(request.url);
  url.search = "";
  let response = await cache?.match(url.href).catch(() => null);
  if (!response) {
    response = key === "content"
      ? Response.json(await content(kv), { headers: { "Cache-Control": "public, max-age=30" } })
      : await media(kv, key);
    if (!response.ok) return response;
    if (cache) ctx.waitUntil(cache.put(url.href, response.clone()).catch(() => {}));
  }
  const range = request.headers.get("Range");
  return range && key !== "content" ? partial(response, range) : response;
}

const worker = {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const privateRoute = url.pathname.startsWith("/admin/");
    const key = url.pathname.slice(privateRoute ? 7 : 1);
    const origin = request.headers.get("Origin");
    const headers = new Headers({ Vary: "Origin", "Cache-Control": "no-store" });
    if ((privateRoute || origin !== null) && !origins.has(origin)) return new Response(null, { status: 403, headers });
    if (origin) headers.set("Access-Control-Allow-Origin", origin);
    if (request.method === "OPTIONS") {
      headers.set("Access-Control-Allow-Methods", privateRoute ? "GET, PUT, DELETE, POST" : "GET");
      headers.set("Access-Control-Allow-Headers", "Authorization, Content-Type, Range");
      return new Response(null, { status: 204, headers });
    }
    try {
      const response = privateRoute ? await admin(request, env, key) : await read(request, env.SITE_CONTENT, key, ctx);
      if (privateRoute && response.ok && ["PUT", "DELETE"].includes(request.method) && globalThis.caches) {
        const path = mediaKey.test(key) ? key : "content";
        ctx.waitUntil(caches.default.delete(url.origin + "/" + path).catch(() => {}));
      }
      response.headers.forEach((value, name) => headers.set(name, value));
      if (!privateRoute) headers.set("Access-Control-Expose-Headers", "Content-Range, Accept-Ranges");
      return new Response(response.body, { status: response.status, headers });
    } catch {
      return Response.json({ error: "Service unavailable." }, { status: 503, headers });
    }
  },
};

export default worker;
