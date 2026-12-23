import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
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
