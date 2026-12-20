import { once } from "node:events";
import fs from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize, sep } from "node:path";

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".webp": "image/webp", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".pdf": "application/pdf", ".ico": "image/x-icon", ".txt": "text/plain" };

function sendNotFound(res, out) {
  let page;
  try {
    page = fs.readFileSync(join(out, "404.html"));
  } catch {
    return res.writeHead(404, { "content-type": "text/plain" }).end("Not Found");
  }
  res.writeHead(404, { "content-type": "text/html" }).end(page);
}

export async function serve(out, refs) {
  const server = createServer((req, res) => {
    let path;
    try {
      path = decodeURIComponent(new URL(req.url, "http://x").pathname);
    } catch {
      return res.writeHead(400).end();
    }
    const [base, rel] = refs && path.startsWith("/__ref/") ? [refs, path.slice(7)] : [out, path];
    let file = normalize(join(base, rel));
    if (!file.startsWith(base + sep)) return res.writeHead(403).end();
    let body;
    try {
      if (fs.statSync(file).isDirectory()) file = join(file, "index.html");
      body = fs.readFileSync(file);
    } catch (error) {
      if (error.code === "ENOENT" || error.code === "ENOTDIR") return sendNotFound(res, out);
      return res.writeHead(500, { "content-type": "text/plain" }).end("Internal Server Error");
    }
    res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream" }).end(body);
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return server;
}
