import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { test } from "node:test";
import { sampleFetch } from "../public/company-demo/sample-api.js";
import { createSampleData, releaseBoard, updateSampleData } from "../public/company-demo/sample-data.js";

const root = join(import.meta.dirname, "../public/company-demo");

test("the complete Corp snapshot contains only reviewed asset types and public references", () => {
  const forbidden = {
    email: /[\w.+-]+@[\w.-]+\.[a-z]{2,}/i,
    localPath: /(?:^|["'=\s(])(?:[a-z]:[\\/]+|\/(?:Users|home|mnt)\/|~[\\/])|\.t3[\\/]/im,
    internalLink: /linear\.app|[\w-]+\.tail[\da-f]+\.ts\.net/i,
    credential: /(?:github_pat_|gh[pousr]_|sk-(?:proj-)?|AKIA)[\w-]{16,}|-----BEGIN [\w ]*PRIVATE KEY-----|Bearer\s+[\w.-]{16,}/i,
    literalSecret: /(?:api[_-]?key|secret|token|password)["']?\s*[:=]\s*["'][\w.-]{12,}["']/i,
  };
  let count = 0;
  for (const entry of readdirSync(root, { recursive: true, withFileTypes: true })) {
    if (entry.isDirectory()) continue;
    assert(entry.isFile(), entry.name);
    const data = readFileSync(join(entry.parentPath, entry.name));
    count++;
    if (entry.name === "icon-192.png") {
      assert.equal(createHash("sha256").update(data).digest("hex"), "017613e238df5adab70071ba85927fd8ab5531c8718ff9b61610a0037a8d0b20");
      continue;
    }
    const drawing = relative(root, entry.parentPath).replaceAll("\\", "/") === "recorded/shots";
    assert.match(entry.name, drawing ? /\.svg$/ : /\.(js|css|html)$/);
    const source = new TextDecoder("utf-8", { fatal: true }).decode(data);
    for (const [name, pattern] of Object.entries(forbidden)) {
      assert(!pattern.test(source), name + " in " + entry.name);
    }
    if (drawing) assert.doesNotMatch(source, /<script|<foreignObject|\son\w+=|(?:href|src)="(?!#)|<!--/i, entry.name);
  }
  console.log("Reviewed asset checks:", count);
  assert.match(readFileSync(join(root, "index.html"), "utf8"), /connect-src 'none'; form-action 'none'/);
});

test("Corp uses the fictional roster and ticket queue throughout a release", async () => {
  const data = createSampleData();
  const request = sampleFetch(() => data, undefined, undefined, "https://demo.invalid");
  await assert.rejects(request("https://other.invalid/api/company/ships"), /Network requests are disabled/);
  const response = await request("/api/company/ships/waits");
  assert.equal((await response.json()).waits.known, true);
  assert.equal(data.people.length, 12);
  assert.equal(data.people[2].name, "Jules Reed");
  assert(data.tickets.length > data.people.length);
  for (const ticket of data.tickets) {
    assert(["Field Notes", "Northline", "Reading Room"].includes(ticket.project));
    assert(data.people.includes(ticket.owner));
    assert.equal(ticket.source.name, "You");
  }
  const steps = new Set();
  for (let elapsed = 0; elapsed < 300_000; elapsed += 2000) {
    updateSampleData(data, data.start + elapsed);
    const { running, waits } = releaseBoard(data);
    assert.equal(waits.rows.length, running ? 1 : 0);
    assert.equal(waits.clear, !running && !waits.waiting);
    if (!running) continue;
    steps.add(running.step);
    assert.equal(waits.rows[0].ticket, running.tickets[0]);
    assert.equal(waits.rows[0].job, running.step);
  }
  assert.deepEqual([...steps].sort(), ["build", "going live", "tests"]);
});

test("snapshot sync writes a fresh export and rejects linked destinations before replacing it", t => {
  const project = fs.mkdtempSync(join(import.meta.dirname, "sync-test-"));
  t.after(() => fs.rmSync(project, { recursive: true, force: true }));
  function write(path, text = "") {
    const file = join(project, path);
    fs.mkdirSync(dirname(file), { recursive: true });
    fs.writeFileSync(file, text);
  }
  for (const file of ["sync-company-demo.mjs", "public-demo.mjs"]) write("scripts/" + file, readFileSync(join(import.meta.dirname, file)));
  for (const file of ["design/kaushos.css", "design/phone.css", "design/orb.js", "design/hairline-ds.js",
    "public/app.css", "public/app-loading.css", "public/company-how.css", "public/company-model-controls.js",
    "public/company-compaction.js", "public/apps/company/icon-192.png"]) write("source/" + file);
  write("public/company-demo/app.js");
  const sync = () => spawnSync(process.execPath, ["scripts/sync-company-demo.mjs", "source"], { cwd: project, windowsHide: true, encoding: "utf8" });
  const initial = sync();
  assert.equal(initial.status, 0, initial.stderr);
  fs.renameSync(join(project, "public/company-demo/vendor/static"), join(project, "outside"));
  write("public/company-demo/vendor/ds/kaushos.css", "previous");
  write("outside/app.css", "untouched");
  fs.symlinkSync(join(project, "outside"), join(project, "public/company-demo/vendor/static"), "junction");
  const run = sync();
  assert.equal(readFileSync(join(project, "outside/app.css"), "utf8"), "untouched");
  assert.equal(readFileSync(join(project, "public/company-demo/vendor/ds/kaushos.css"), "utf8"), "previous");
  assert.match(run.stderr, /^Error: Linked asset in the demo snapshot\r?$/m);
  assert.notEqual(run.status, 0);
});
