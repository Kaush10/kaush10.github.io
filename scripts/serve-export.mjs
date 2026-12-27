import { once } from "node:events";
import fs from "node:fs";
import { createServer } from "node:http";
import { extname, isAbsolute, join, relative, sep } from "node:path";

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".webp": "image/webp", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".pdf": "application/pdf", ".ico": "image/x-icon", ".txt": "text/plain", ".mp4": "video/mp4", ".mp3": "audio/mpeg", ".wasm": "application/wasm", ".glb": "model/gltf-binary", ".webmanifest": "application/manifest+json" };

function inside(base, file) {
  const path = relative(base, file);
  return path !== ".." && !path.startsWith(".." + sep) && !isAbsolute(path);
}

function sendNotFound(res, out) {
  let page;
  try {
    const file = fs.realpathSync(join(out, "404.html"));
    if (!inside(out, file)) return res.writeHead(403).end();
    page = fs.readFileSync(file);
  } catch {
    return res.writeHead(404, { "content-type": "text/plain" }).end("Not Found");
  }
  res.writeHead(404, { "content-type": "text/html" }).end(page);
}

export async function serve(out, refs) {
  out = fs.realpathSync(out);
  const server = createServer((req, res) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    if (req.method !== "GET" && req.method !== "HEAD") return res.writeHead(405, { Allow: "GET, HEAD" }).end();
    let path;
    try {
      path = decodeURIComponent(req.url.split(/[?#]/, 1)[0]);
    } catch {
      return res.writeHead(400).end();
    }
    if (!path.startsWith("/") || path.startsWith("//") || /[\0\\:]/.test(path)) return res.writeHead(400).end();
    if (path.split("/").includes("..")) return res.writeHead(403).end();
    let body, file;
    try {
      const reference = refs && path.startsWith("/__ref/");
      const base = reference ? fs.realpathSync(refs) : out;
      file = fs.realpathSync(join(base, reference ? path.slice(7) : path));
      if (!inside(base, file)) return res.writeHead(403).end();
      if (fs.statSync(file).isDirectory()) {
        file = fs.realpathSync(join(file, "index.html"));
        if (!inside(base, file)) return res.writeHead(403).end();
      }
      body = fs.readFileSync(file);
    } catch (error) {
      if (error.code === "ENOENT" || error.code === "ENOTDIR") return sendNotFound(res, out);
      return res.writeHead(500, { "content-type": "text/plain" }).end("Internal Server Error");
    }
    res.writeHead(200, { "content-length": body.length, "content-type": TYPES[extname(file)] ?? "application/octet-stream" }).end(body);
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return server;
}
