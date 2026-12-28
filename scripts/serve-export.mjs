import { once } from "node:events";
import fs from "node:fs";
import { createServer } from "node:http";
import { extname, isAbsolute, join, relative, sep } from "node:path";

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".avif": "image/avif", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".webp": "image/webp", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".pdf": "application/pdf", ".ico": "image/x-icon", ".txt": "text/plain", ".mp4": "video/mp4", ".mp3": "audio/mpeg", ".wasm": "application/wasm", ".glb": "model/gltf-binary", ".webmanifest": "application/manifest+json" };

function inside(base, file) {
  const path = relative(base, file);
  return path !== ".." && !path.startsWith(".." + sep) && !isAbsolute(path);
}

// Both the HTTP preview and Playwright routes use the same filesystem boundary.
export function staticResponse(out, url, method, range, refs) {
  const headers = { "x-content-type-options": "nosniff" };
  function send(status, body = Buffer.alloc(0), extra) {
    return { status, headers: { ...headers, "content-length": String(body.length), ...extra },
      body: method === "HEAD" ? Buffer.alloc(0) : body };
  }
  if (method !== "GET" && method !== "HEAD") return send(405, undefined, { allow: "GET, HEAD" });
  let path;
  try {
    path = decodeURIComponent(url.split(/[?#]/, 1)[0]);
  } catch {
    return send(400);
  }
  if (!path.startsWith("/") || path.startsWith("//") || /[\0\\:]/.test(path)) return send(400);
  if (path.split("/").includes("..")) return send(403);
  try {
    const reference = refs && path.startsWith("/__ref/");
    const base = reference ? fs.realpathSync(refs) : out;
    let file = fs.realpathSync(join(base, reference ? path.slice(7) : path));
    if (!inside(base, file)) return send(403);
    let stat = fs.statSync(file);
    if (stat.isDirectory()) {
      file = fs.realpathSync(join(file, "index.html"));
      if (!inside(base, file)) return send(403);
      stat = fs.statSync(file);
    }
    if (!stat.isFile()) return send(500, "Internal Server Error", { "content-type": "text/plain" });
    const { size } = stat;
    const media = { "accept-ranges": "bytes", "content-type": TYPES[extname(file).toLowerCase()] ?? "application/octet-stream" };
    if (method === "HEAD") return send(200, undefined, { ...media, "content-length": String(size) });

    // Browsers seek films with single byte ranges. Ignore unsupported multipart ranges.
    const match = /^bytes=(\d*)-(\d*)$/i.exec(range);
    if (!match || !(match[1] || match[2])) return send(200, fs.readFileSync(file), media);
    const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
    const end = match[1] && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1;
    if (start > end) return send(416, undefined, { ...media, "content-range": "bytes */" + size });
    const body = Buffer.alloc(end - start + 1);
    const fd = fs.openSync(file, "r");
    try {
      const bytes = fs.readSync(fd, body, 0, body.length, start);
      if (bytes !== body.length) throw Error("Incomplete range");
    } finally {
      fs.closeSync(fd);
    }
    return send(206, body, { ...media, "content-range": `bytes ${start}-${end}/${size}` });
  } catch (error) {
    if (error.code !== "ENOENT" && error.code !== "ENOTDIR") return send(500, "Internal Server Error", { "content-type": "text/plain" });
  }
  try {
    const file = fs.realpathSync(join(out, "404.html"));
    if (!inside(out, file)) return send(403);
    return send(404, fs.readFileSync(file), { "content-type": "text/html" });
  } catch {
    return send(404, "Not Found", { "content-type": "text/plain" });
  }
}

export async function serve(out, refs) {
  out = fs.realpathSync(out);
  const server = createServer((req, res) => {
    const { status, headers, body } = staticResponse(out, req.url, req.method, req.headers.range, refs);
    res.writeHead(status, headers).end(body);
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return server;
}
