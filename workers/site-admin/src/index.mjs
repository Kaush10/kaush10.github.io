export { SiteAccess } from "./access.mjs";
import { content, valid } from "./content.mjs";
import { error, media, partial, readBytes, writeMedia } from "./media.mjs";

const origins = list => list.split(",").map(item => item.trim()).filter(item => item.startsWith("https://"));
const mediaKey = /^media\/[a-zA-Z0-9][a-zA-Z0-9._-]{0,119}$/;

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
  const kv = env.SITE_CONTENT;
  const method = request.method;
  const auth = await access(env, new Request(new URL("/admin/session", request.url), { headers: {
    Origin: request.headers.get("Origin"), Cookie: request.headers.get("Cookie") ?? "",
  } }));
  if (!auth.ok) return auth;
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

function access(env, request) {
  return env.SITE_ACCESS.getByName("kaush").fetch(request);
}

const worker = {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const adminRoute = url.pathname.startsWith("/admin/");
    const privateRoute = adminRoute || url.pathname.startsWith("/auth/");
    const key = url.pathname.slice(adminRoute ? 7 : 1);
    const origin = request.headers.get("Origin");
    const headers = new Headers({ Vary: "Origin", "Cache-Control": "no-store" });
    const adminOrigins = origins(env.ADMIN_ORIGINS ?? "https://admin.kaushrajesh.com");
    const local = env.ALLOW_LOCALHOST === "true" && origin === "http://localhost:3000";
    const adminOrigin = local || adminOrigins.includes(origin);
    const adminOnly = privateRoute && url.pathname !== "/auth/session";
    const publicOrigins = origins(env.ALLOWED_ORIGINS ?? "https://kaushrajesh.com");
    if ((privateRoute || origin !== null) && !adminOrigin && (adminOnly || !publicOrigins.includes(origin))) {
      return new Response(null, { status: 403, headers });
    }
    if (privateRoute) {
      headers.set("Access-Control-Allow-Credentials", "true");
      headers.set("Access-Control-Expose-Headers", "Retry-After");
    }
    if (origin) headers.set("Access-Control-Allow-Origin", origin);
    if (request.method === "OPTIONS") {
      headers.set("Access-Control-Allow-Methods", privateRoute ? "GET, PUT, DELETE, POST, PATCH" : "GET");
      headers.set("Access-Control-Allow-Headers", "Content-Type, Range");
      return new Response(null, { status: 204, headers });
    }
    try {
      const accessRoute = url.pathname === "/locks" || url.pathname.startsWith("/auth/")
        || adminRoute && /^(session$|logout$|locks$|passkeys|sessions\/)/.test(key);
      const response = accessRoute ? await access(env, request)
        : adminRoute ? await admin(request, env, key) : await read(request, env.SITE_CONTENT, key, ctx);
      if (privateRoute && response.ok && ["PUT", "DELETE"].includes(request.method) && globalThis.caches) {
        const path = mediaKey.test(key) ? key : "content";
        ctx.waitUntil(caches.default.delete(url.origin + "/" + path).catch(() => {}));
      }
      if (url.pathname === "/locks" && response.ok && origin && !adminOrigin) {
        if (!adminOrigins.length) return new Response(null, { status: 503, headers });
        return Response.json({ ...await response.json(), adminOrigin: adminOrigins[0] }, { headers });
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
