import assert from "node:assert/strict";
import fs from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { stageConsole } from "../scripts/deploy-console.mjs";

function fixture(t) {
  const root = fs.mkdtempSync(join(tmpdir(), "console-stage-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const stage = join(root, "build/site-console");
  function write(file, data = "") {
    const path = join(root, file);
    fs.mkdirSync(dirname(path), { recursive: true });
    fs.writeFileSync(path, data);
  }
  fs.cpSync(new URL("../workers/site-console/public", import.meta.url), join(root, "workers/site-console/public"), { recursive: true });
  write("build/site-console/previous", "good");
  write("out/admin/index.html", "/_next/static/chunks/app.js");
  write("out/admin/__next.admin/__PAGE__.txt", "chunks/style.css");
  write("out/admin/unrelated.html");
  write("out/_next/static/chunks/app.js", "chunks/app.js");
  write("out/_next/static/chunks/style.css", "media/font.woff2");
  for (const asset of ["brand/face.webp", "favicon.ico", "icon.png", "apple-icon.png"]) write("out/" + asset);
  return { root, stage, write };
}

test("stages nested export records and only their assets with the console origin rules", t => {
  const { root, stage, write } = fixture(t);
  write("out/_next/static/media/font.woff2", "font");
  assert.equal(stageConsole(root), 3);
  const read = file => fs.readFileSync(join(stage, file), "utf8");
  assert.equal(read("_next/static/media/font.woff2"), "font");
  assert.equal(fs.existsSync(join(stage, "admin/unrelated.html")), false);
  assert.equal(fs.existsSync(join(stage, "previous")), false);
  assert.equal(read("_redirects").trim(), "/ https://kaushrajesh.com/ 302");
  assert.match(read("_headers"), /X-Content-Type-Options: nosniff/);
  assert.match(read("_headers"), /Cross-Origin-Opener-Policy: same-origin/);
  assert.match(read("_headers"), /frame-ancestors 'none'/);
  assert.match(read("_headers"), /\/_next\/static\/\*\s+Cache-Control: public, max-age=31536000, immutable/);
  assert.match(read("_headers"), /\/brand\/\*\s+Cache-Control: public, max-age=86400, stale-while-revalidate=604800/);
  assert.match(read("_headers"), /\/admin\/\*\s+Cache-Control: no-cache/);
});

test("a missing dependency or failed rename leaves the previous stage intact", t => {
  const { root, stage, write } = fixture(t);
  assert.throws(() => stageConsole(root), { code: "ENOENT" });
  const previous = () => fs.readFileSync(join(stage, "previous"), "utf8");
  assert.equal(previous(), "good");
  write("out/_next/static/media/font.woff2");
  const rename = fs.renameSync;
  t.mock.method(fs, "renameSync", (from, to) => {
    if (from.endsWith("next")) throw new Error("publish failed");
    rename(from, to);
  });
  assert.throws(() => stageConsole(root), /publish failed/);
  assert.equal(previous(), "good");
  assert.deepEqual(fs.readdirSync(join(root, "build")), ["site-console"]);
});

test("a linked asset directory cannot bring unrelated files into the console", t => {
  const { root, stage, write } = fixture(t);
  write("elsewhere/font.woff2", "unrelated");
  fs.symlinkSync(join(root, "elsewhere"), join(root, "out/_next/static/media"), "junction");
  assert.throws(() => stageConsole(root), /Invalid asset/);
  assert.equal(fs.readFileSync(join(stage, "previous"), "utf8"), "good");
});

test("a linked build directory cannot replace a stage outside the project", t => {
  const { root, write } = fixture(t);
  write("out/_next/static/media/font.woff2");
  fs.renameSync(join(root, "build"), join(root, "other"));
  fs.symlinkSync(join(root, "other"), join(root, "build"), "junction");
  assert.throws(() => stageConsole(root), /Invalid build directory/);
  assert.equal(fs.readFileSync(join(root, "other/site-console/previous"), "utf8"), "good");
});

test("stages nested and URL-encoded Next chunks referenced by the admin export", t => {
  const { root, stage, write } = fixture(t);
  write("out/admin/index.html", '<script src="/_next/static/chunks/app/%5Bentry%5D/page.js"></script>');
  write("out/_next/static/chunks/app/[entry]/page.js", "loaded");
  write("out/_next/static/media/font.woff2");
  stageConsole(root);
  assert.equal(fs.readFileSync(join(stage, "_next/static/chunks/app/[entry]/page.js"), "utf8"), "loaded");
});
