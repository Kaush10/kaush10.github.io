import { createHash } from "node:crypto";

const types = new Set(["image/webp", "image/png", "image/jpeg", "audio/mpeg", "audio/ogg", "audio/webm", "audio/mp4"]);
const limit = 5 * 1024 * 1024;
export const contentType = request => request.headers.get("Content-Type")?.split(";")[0].trim().toLowerCase();
export const mediaKey = /^media\/[a-zA-Z0-9][a-zA-Z0-9._-]{0,119}$/;

export function strongEtag(body) {
  return '"' + createHash("sha256").update(body).digest("base64url").slice(0, 32) + '"';
}

export function matchesEtag(header, etag) {
  if (!header) return false;
  const tags = header.split(",").map(tag => tag.trim().replace(/^W\//, ""));
  return tags.includes("*") || (Boolean(etag) && tags.includes(etag));
}

// Only files issued by the game editor on this Worker are automatic candidates.
export function uploads(games, origin) {
  const keys = new Set();
  for (const { coverUrl, audioSrc } of games) {
    for (const src of [coverUrl, audioSrc]) {
      if (!src || !URL.canParse(src)) continue;
      const url = new URL(src);
      if (url.origin === origin && /^\/media\/[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(url.pathname)) {
        keys.add(url.pathname.slice(1));
      }
    }
  }
  return keys;
}

export function error(status, message, headers) {
  return Response.json({ error: message }, { status, headers });
}

export async function readBytes(request, max) {
  if (Number(request.headers.get("Content-Length")) > max) {
    void request.body?.cancel().catch(() => {});
    return null;
  }
  const chunks = [];
  let size = 0;
  if (request.body) {
    for await (const chunk of request.body) {
      size += chunk.length;
      if (size > max) return null;
      chunks.push(chunk);
    }
  }
  return new Blob(chunks);
}

export async function writeMedia(request, kv, key) {
  const url = new URL("/" + key, request.url).href;
  const type = contentType(request);
  if (!types.has(type)) return error(415, "Unsupported media format.");
  const bytes = await readBytes(request, limit);
  if (!bytes) return error(413, "Media must be at most 5 MiB.");
  if (!bytes.size) return error(400, "Empty file.");
  await kv.put(key, await bytes.arrayBuffer(), { metadata: { type, size: bytes.size, version: crypto.randomUUID() } });
  return Response.json({ url });
}

export async function media(kv, key) {
  const { value, metadata } = await kv.getWithMetadata(key, "stream");
  if (!value) return error(404, "Media not found.");
  if (!types.has(metadata?.type) || !Number.isSafeInteger(metadata.size) || metadata.size < 1 || metadata.size > limit) {
    void value.cancel().catch(() => {});
    return error(503, "Service unavailable.");
  }
  return new Response(value, { headers: {
    ...(metadata.version && { ETag: '"' + metadata.version + '"' }),
    "Content-Type": metadata.type, "Content-Length": String(metadata.size),
    "Accept-Ranges": "bytes", "Cache-Control": "public, max-age=300, stale-while-revalidate=60",
    "X-Content-Type-Options": "nosniff",
  } });
}

export async function partial(response, request) {
  const etag = response.headers.get("ETag");
  if (matchesEtag(request.headers.get("If-None-Match"), etag)) {
    void response.body?.cancel().catch(() => {});
    const headers = new Headers(response.headers);
    headers.delete("Content-Length");
    return new Response(null, { status: 304, headers });
  }
  if (request.method === "HEAD") {
    void response.body?.cancel().catch(() => {});
    return new Response(null, { status: response.status, headers: response.headers });
  }
  const range = request.headers.get("Range");
  const resume = request.headers.get("If-Range");
  if (!range || (resume && resume !== etag)) return response;
  const bytes = await response.arrayBuffer();
  const size = bytes.byteLength;
  const match = /^bytes=(\d*)-(\d*)$/i.exec(range);
  const start = match?.[1] ? Number(match[1]) : Math.max(0, size - Number(match?.[2]));
  const end = match?.[1] && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1;
  if (!match || start > end) {
    return new Response(null, { status: 416, headers: { "Content-Range": "bytes */" + size } });
  }
  const headers = new Headers(response.headers);
  headers.set("Content-Range", `bytes ${start}-${end}/${size}`);
  headers.set("Content-Length", String(end - start + 1));
  return new Response(bytes.slice(start, end + 1), { status: 206, headers });
}
