export { SiteAccess } from "./access.mjs";
import { content, contentKey } from "./content.mjs";
import { error, media, mediaKey, partial, writeMedia } from "./media.mjs";

const origins = list => list.split(",").map(item => item.trim()).filter(item => item.startsWith("https://"));

async function publish(token) {
  if (!token) return Response.json({ configured: false });
  const result = await fetch("https://api.github.com/repos/Kaush10/kaush10.github.io/actions/workflows/deploy.yml/dispatches", {
    method: "POST",
    signal: AbortSignal.timeout(8000),
    redirect: "error",
    headers: {
      Authorization: "Bearer " + token,
      "User-Agent": "kaush-site",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ ref: "main" }),
  });
  await result.body?.cancel().catch(() => {});
  return result.ok ? Response.json({ configured: true }) : error(502, "GitHub declined the publish request.");
}

async function readContent(request, env) {
  const response = await access(env, new Request(new URL("/locks", request.url)));
  if (!response.ok) return response;
  const { routes, updatedAt, order } = await response.json();
  return Response.json(await content(env.SITE_CONTENT, { routes, updatedAt, order }));
}

async function admin(request, env, key) {
  const kv = env.SITE_CONTENT;
  const method = request.method;
  const auth = await access(env, new Request(new URL("/admin/session", request.url), { headers: {
    Origin: request.headers.get("Origin"), Cookie: request.headers.get("Cookie") ?? "",
  } }));
  if (!auth.ok) return auth;
  if (method === "GET" && key === "content") return readContent(request, env);
  if (method === "POST" && key === "publish") return publish(env.GITHUB_PUBLISH_TOKEN);
  if (method === "PUT" && mediaKey.test(key)) return writeMedia(request, kv, key);
  return method === "PUT" ? error(404, "Unknown resource.") : error(405, "Method not allowed.");
}

// A put already in flight may finish after its entry was invalidated.
let mediaRevision = 0;

async function read(request, env, key, ctx) {
  if (request.method !== "GET") return error(405, "Method not allowed.");
  // Sent with no-store, as the locks are. A cached copy would hide an edit made in the Console.
  if (key === "content") return readContent(request, env);
  if (!mediaKey.test(key)) return error(404, "Unknown resource.");
  const cache = globalThis.caches?.default;
  const url = new URL(request.url);
  url.search = "";
  let response = await cache?.match(url.href).catch(() => null);
  if (!response) {
    const revision = mediaRevision;
    response = await media(env.SITE_CONTENT, key);
    if (!response.ok) return response;
    if (cache && revision === mediaRevision) ctx.waitUntil(cache.put(url.href, response.clone()).then(() => {
      if (revision !== mediaRevision) return cache.delete(url.href);
    }).catch(() => {}));
  }
  return partial(response, request);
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
      headers.set("Access-Control-Allow-Headers", "Content-Type, Range, If-Range, If-None-Match");
      return new Response(null, { status: 204, headers });
    }
    try {
      const accessRoute = url.pathname === "/locks" && request.method === "GET" || url.pathname.startsWith("/auth/")
        || adminRoute && (/^(session$|logout$|locks$|passkeys|sessions\/)/.test(key)
          || request.method === "PUT" && contentKey.test(key)
          || request.method === "DELETE" && mediaKey.test(key));
      const response = accessRoute ? await access(env, request)
        : adminRoute ? await admin(request, env, key) : await read(request, env, key, ctx);
      if (mediaKey.test(key) && response.ok && ["PUT", "DELETE"].includes(request.method) && globalThis.caches) {
        const address = url.origin + "/" + key;
        mediaRevision++;
        ctx.waitUntil(caches.default.delete(address).catch(() => {}));
      }
      if (url.pathname === "/locks" && response.ok && origin && !adminOrigin) {
        if (!adminOrigins.length) return new Response(null, { status: 503, headers });
        return Response.json({ ...await response.json(), adminOrigin: adminOrigins[0] }, { headers });
      }
      response.headers.forEach((value, name) => headers.set(name, value));
      if (!privateRoute) headers.set("Access-Control-Expose-Headers", "Content-Range, Accept-Ranges, ETag");
      return new Response(response.body, { status: response.status, headers });
    } catch {
      return Response.json({ error: "Service unavailable." }, { status: 503, headers });
    }
  },
};

export default worker;
