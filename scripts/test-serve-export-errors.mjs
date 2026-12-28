import assert from "node:assert/strict";
import fs from "node:fs";
import { Server } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { serve } from "./serve-export.mjs";

async function fixture(t) {
  const root = fs.mkdtempSync(join(tmpdir(), "serve-export-"));
  const out = join(root, "out");
  const refs = join(root, "refs");
  let server;
  t.after(async () => {
    if (server) await server[Symbol.asyncDispose]();
    fs.rmSync(root, { recursive: true, force: true });
  });
  fs.mkdirSync(out);
  fs.mkdirSync(refs);
  fs.writeFileSync(join(out, "index.html"), "<p>Home</p>");
  fs.writeFileSync(join(out, "style.css"), "body {}");
  fs.writeFileSync(join(refs, "sample.txt"), "reference");
  server = await serve(out, refs);
  const { port } = server.address();

  async function check(path, status, type, body) {
    const response = await fetch(`http://127.0.0.1:${port}${path}`);
    assert.equal(response.status, status, path);
    assert.equal(response.headers.get("content-type"), type, path);
    assert.equal(await response.text(), body, path);
  }

  async function checkHealthy() {
    await check("/", 200, "text/html", "<p>Home</p>");
    await check("/style.css", 200, "text/css", "body {}");
    await check("/__ref/sample.txt", 200, "text/plain", "reference");
  }
  return { out, refs, port, check, checkHealthy };
}

test("missing routes use the exported 404 page or a bounded fallback", async (t) => {
  const { out, check, checkHealthy } = await fixture(t);
  const page = join(out, "404.html");
  await check("/missing/", 404, "text/plain", "Not Found");
  fs.writeFileSync(page, "<p>Missing</p>");
  await check("/missing/", 404, "text/html", "<p>Missing</p>");
  await check("/__ref/missing.png", 404, "text/html", "<p>Missing</p>");
  fs.unlinkSync(page);
  fs.mkdirSync(page);
  await check("/missing/", 404, "text/plain", "Not Found");
  await checkHealthy();
});

test("deletion and read errors after lookup never send a premature 200", async (t) => {
  const { out, check, checkHealthy } = await fixture(t);
  const file = join(out, "preview.html");
  fs.writeFileSync(file, "preview");
  const read = fs.readFileSync;
  t.mock.method(fs, "readFileSync", (path, ...args) => {
    if (path === file) fs.unlinkSync(file);
    return read(path, ...args);
  });
  await check("/preview.html", 404, "text/plain", "Not Found");
  assert.equal(fs.existsSync(file), false);
  fs.mkdirSync(file);
  fs.mkdirSync(join(file, "index.html"));
  await check("/preview.html/", 500, "text/plain", "Internal Server Error");
  await checkHealthy();
});

test("malformed URLs and encoded traversal cannot escape the preview roots", async (t) => {
  const { check, checkHealthy } = await fixture(t);
  await check("/%zz", 400, null, "");
  await check("/..%2frefs/sample.txt", 403, null, "");
  await check("/__ref/..%2fout/index.html", 403, null, "");
  await checkHealthy();
});

test("an occupied listener port rejects startup", async (t) => {
  const { out, port, checkHealthy } = await fixture(t);
  const listen = Server.prototype.listen;
  t.mock.method(Server.prototype, "listen", function () {
    return listen.call(this, port, "127.0.0.1");
  });
  await assert.rejects(serve(out), { code: "EADDRINUSE" });
  await checkHealthy();
});

test("links cannot serve files from outside either preview root", async t => {
  const { out, refs, check } = await fixture(t);
  fs.symlinkSync(refs, join(out, "external"), "junction");
  await check("/external/sample.txt", 403, null, "");
  fs.symlinkSync(out, join(refs, "external"), "junction");
  await check("/__ref/external/", 403, null, "");
});

test("malformed paths, methods and MIME sniffing are restricted", async t => {
  const { port, check } = await fixture(t);
  await check("/%00", 400, null, "");
  await check("//elsewhere/style.css", 400, null, "");
  const url = "http://127.0.0.1:" + port + "/style.css";
  const post = await fetch(url, { method: "POST" });
  assert.equal(post.status, 405);
  assert.equal(post.headers.get("allow"), "GET, HEAD");
  const head = await fetch(url, { method: "HEAD" });
  assert.equal(head.headers.get("x-content-type-options"), "nosniff");
  assert.equal(head.headers.get("content-length"), "7");
  assert.equal(await head.text(), "");
});

test("media seeks support bounded, suffix, open and unsatisfiable byte ranges", async t => {
  const { out, port } = await fixture(t);
  fs.writeFileSync(join(out, "one two.MP4"), "0123456789");
  const url = "http://127.0.0.1:" + port + "/one%20two.MP4?x";
  for (const [range, content, body] of [["2-4", "2-4", "234"], ["-2", "8-9", "89"], ["7-", "7-9", "789"], ["8-20", "8-9", "89"], ["10-", "*", ""]]) {
    const res = await fetch(url, { headers: { Range: "bytes=" + range } });
    assert.equal(res.status, body ? 206 : 416);
    assert.equal(res.headers.get("content-range"), "bytes " + content + "/10");
    assert.equal(res.headers.get("accept-ranges"), "bytes");
    assert.equal(res.headers.get("content-length"), String(body.length));
    assert.equal(await res.text(), body);
  }
  t.mock.method(fs, "readFileSync", () => { throw Error("HEAD read the movie"); });
  const head = await fetch(url, { method: "HEAD" });
  assert.equal(head.status, 200);
  assert.equal(head.headers.get("content-type"), "video/mp4");
  assert.equal(head.headers.get("content-length"), "10");
  assert.equal(await head.text(), "");
});

test("the admin harness serves directory indexes and rejects bad requests without throwing", async () => {
  const { serve, admin } = await import("./site-admin-harness.mjs");
  const handle = serve({ context: () => ({ browser: () => null }), route: (_, fn) => fn });
  const request = (path, method = "GET", headers = {}) => handle({
    request: () => ({ url: () => admin + path, method: () => method, headers: () => headers }),
    fulfill: response => response,
  });
  for (const [path, status] of [["/admin", 200], ["/%ZZ", 400], ["/..%2Fpackage.json", 403], ["/not-a-page", 404]]) {
    const response = await request(path);
    assert.equal(response.status, status, path);
    if (status === 200 || status === 404) assert.equal(response.headers["content-type"], "text/html");
  }
  const part = await request("/admin/", "GET", { range: "bytes=0-1" });
  assert.equal(part.status, 206);
  assert.equal(part.body.length, 2);
  assert.equal((await request("/admin/", "HEAD")).body.length, 0);
  assert.equal((await request("/admin/", "POST")).status, 405);
});
