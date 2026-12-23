const types = new Set(["image/webp", "image/png", "image/jpeg", "audio/mpeg", "audio/ogg", "audio/webm", "audio/mp4"]);
const limit = 5 * 1024 * 1024;

export function error(status, message) {
  return Response.json({ error: message }, { status });
}

export async function readBytes(request, max) {
  if (Number(request.headers.get("Content-Length")) > max) return null;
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
  if (request.method === "DELETE") {
    await kv.delete(key);
  } else {
    const type = request.headers.get("Content-Type")?.split(";")[0].trim();
    if (!types.has(type)) return error(415, "Unsupported media format.");
    const bytes = await readBytes(request, limit);
    if (!bytes) return error(413, "Media must be at most 5 MiB.");
    if (!bytes.size) return error(400, "Empty file.");
    await kv.put(key, await bytes.arrayBuffer(), { metadata: { type, size: bytes.size } });
  }
  return Response.json({ url });
}

export async function media(kv, key) {
  const { value, metadata } = await kv.getWithMetadata(key, "stream");
  if (!value) return error(404, "Media not found.");
  return new Response(value, { headers: {
    "Content-Type": metadata.type, "Content-Length": String(metadata.size),
    "Accept-Ranges": "bytes", "Cache-Control": "public, max-age=300",
    "X-Content-Type-Options": "nosniff",
  } });
}

export async function partial(response, range) {
  const bytes = await response.arrayBuffer();
  const size = bytes.byteLength;
  const match = /^bytes=(\d*)-(\d*)$/.exec(range);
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
