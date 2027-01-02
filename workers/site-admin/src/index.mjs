export { SiteAccess } from "./access.mjs";
import { content, contentKey, itemKeys } from "./content.mjs";
import { error, matchesEtag, media, mediaKey, partial, strongEtag, writeMedia } from "./media.mjs";

const origins = list => list.split(",").flatMap(item => {
  const raw = item.trim();
  if (!raw.startsWith("https://") || !URL.canParse(raw)) return [];
  const url = new URL(raw);
  return url.pathname === "/" && !url.search && !url.hash ? [url.origin] : [];
});

function schedule(ctx, task) {
  const settled = Promise.resolve(task).catch(() => {});
  if (typeof ctx?.waitUntil === "function") ctx.waitUntil(settled);
  else return settled;
}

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
  const kvRead = env.SITE_CONTENT.get(itemKeys, { type: "json" });
  kvRead.catch(() => {});
  const response = await access(env, new Request(new URL("/locks", request.url)));
  if (!response.ok) return response;
  const [{ routes, updatedAt, order }, records] = await Promise.all([response.json(), kvRead]);
  return Response.json(await content(env.SITE_CONTENT, { routes, updatedAt, order }, records));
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
  if (request.method !== "GET" && request.method !== "HEAD") return error(405, "Method not allowed.", { Allow: "GET, HEAD" });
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
    if (cache && revision === mediaRevision) {
      const fill = schedule(ctx, cache.put(url.href, response.clone()).then(() => {
        if (revision !== mediaRevision) return cache.delete(url.href);
      }));
      if (fill) await fill;
    }
  }
  return partial(response, request);
}

function conditionalJson(request, bodyText, headers) {
  const etag = strongEtag(bodyText);
  headers.set("Content-Type", "application/json");
  headers.set("ETag", etag);
  headers.set("Access-Control-Expose-Headers", "Content-Range, Accept-Ranges, ETag");
  if (matchesEtag(request.headers.get("If-None-Match"), etag)) {
    return new Response(null, { status: 304, headers });
  }
  if (request.method === "HEAD") {
    headers.set("Content-Length", String(new TextEncoder().encode(bodyText).byteLength));
    return new Response(null, { status: 200, headers });
  }
  return new Response(bodyText, { status: 200, headers });
}

function access(env, request) {
  return env.SITE_ACCESS.getByName("kaush").fetch(request);
}

const worker = {
  async fetch(request, env, ctx) {
    const origin = request.headers.get("Origin");
    const headers = new Headers({
      Vary: "Origin",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
    });
    let url;
    try {
      url = new URL(request.url);
    } catch {
      return new Response(null, { status: 400, headers });
    }
    const adminRoute = url.pathname.startsWith("/admin/");
    const privateRoute = adminRoute || url.pathname.startsWith("/auth/");
    const key = url.pathname.slice(adminRoute ? 7 : 1);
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
      headers.set("Access-Control-Allow-Methods", privateRoute ? "GET, PUT, DELETE, POST, PATCH" : "GET, HEAD");
      headers.set("Access-Control-Allow-Headers", "Content-Type, Range, If-Range, If-None-Match");
      headers.set("Access-Control-Max-Age", "86400");
      return new Response(null, { status: 204, headers });
    }
    try {
      const publicLocks = url.pathname === "/locks" && (request.method === "GET" || request.method === "HEAD");
      const accessRoute = publicLocks || url.pathname.startsWith("/auth/")
        || adminRoute && (/^(session$|logout$|locks$|passkeys|sessions\/)/.test(key)
          || request.method === "PUT" && contentKey.test(key)
          || request.method === "DELETE" && mediaKey.test(key));
      const accessRequest = publicLocks && request.method === "HEAD"
        ? new Request(request.url, { method: "GET", headers: request.headers })
        : request;
      const response = accessRoute ? await access(env, accessRequest)
        : adminRoute ? await admin(request, env, key) : await read(request, env, key, ctx);
      const cache = globalThis.caches?.default;
      if (mediaKey.test(key) && response.ok && (request.method === "PUT" || request.method === "DELETE") && cache) {
        const address = url.origin + "/" + key;
        mediaRevision++;
        await cache.delete(address).catch(() => {});
      }
      if (publicLocks && response.ok) {
        if (origin && !adminOrigin) {
          if (!adminOrigins.length) return new Response(null, { status: 503, headers });
          return conditionalJson(request, JSON.stringify({ ...await response.json(), adminOrigin: adminOrigins[0] }), headers);
        }
        return conditionalJson(request, await response.text(), headers);
      }
      if (url.pathname === "/content" && response.ok) {
        return conditionalJson(request, await response.text(), headers);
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
