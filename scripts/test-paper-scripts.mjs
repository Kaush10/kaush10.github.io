import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import {
  createProjectScaffold,
  parseNewProjectArgs,
  runNewProjectCli,
} from "./new-project.mjs";
import {
  buildSceneUrl,
  pullHeroScene,
  validateHeroScene,
  writeFileAtomic,
} from "./pull-hero-scene.mjs";

const tempDirs = [];

function makeTempDir(prefix) {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    rmSync(dir, { recursive: true, force: true });
  }
});

describe("new-project.mjs", () => {
  it("validates slugs and derives titles correctly", () => {
    assert.deepEqual(parseNewProjectArgs(["demo-app"]), {
      slug: "demo-app",
      name: "Demo App",
    });
    assert.deepEqual(parseNewProjectArgs(["_draft-v2"]), {
      slug: "_draft-v2",
      name: "Draft V2",
    });
    assert.deepEqual(parseNewProjectArgs(["demo-app", "Custom Title"]), {
      slug: "demo-app",
      name: "Custom Title",
    });

    const invalidInputs = [
      [],
      [""],
      ["UpperCase"],
      ["../escape"],
      ["nested/slug"],
      ["nested\\slug"],
      ["-leading"],
      ["trailing-"],
      ["double--hyphen"],
      ["has space"],
      ["valid-slug", "   "],
      ["valid-slug", "Title", "extra-arg"],
    ];

    for (const args of invalidInputs) {
      assert.throws(() => parseNewProjectArgs(args), (error) => error?.code === "EUSAGE");
    }
  });

  it("scaffolds a draft project inside an isolated temp directory", () => {
    const root = makeTempDir("new-project-scaffold-");
    const logs = [];
    const errors = [];

    const code = runNewProjectCli(["paper-kit", "Paper Kit"], {
      projectsDir: root,
      log: (msg) => logs.push(msg),
      errorLog: (msg) => errors.push(msg),
    });

    assert.equal(code, 0);
    assert.equal(errors.length, 0);
    assert.equal(logs.length, 1);
    assert.match(logs[0], /Created src\/content\/projects\/paper-kit\/index\.ts/);
    assert.match(logs[0], /public\/prints\/paper-kit\.webp/);
    assert.match(logs[0], /public\/stages\//);
    assert.match(logs[0], /full, prepared screenshot/);

    const indexPath = join(root, "paper-kit", "index.ts");
    assert.equal(existsSync(indexPath), true);
    const source = readFileSync(indexPath, "utf8");
    assert.match(source, /title: "Paper Kit"/);
    assert.match(source, /draft: true/);
    assert.match(source, /satisfies Project;/);
  });

  it("rejects collisions without modifying existing project files", () => {
    const root = makeTempDir("new-project-collision-");
    const existingDir = join(root, "existing-work");
    const sentinelFile = join(existingDir, "index.ts");
    mkdirSync(existingDir);
    writeFileSync(sentinelFile, "// keep intact\n", "utf8");

    const errors = [];
    const code = runNewProjectCli(["existing-work"], {
      projectsDir: root,
      log: () => {},
      errorLog: (msg) => errors.push(msg),
    });

    assert.equal(code, 1);
    assert.deepEqual(errors, ["Project folder already exists: existing-work"]);
    assert.equal(readFileSync(sentinelFile, "utf8"), "// keep intact\n");
  });

  it("cleans up the newly created folder if writing index.ts fails", () => {
    const root = makeTempDir("new-project-rollback-");

    assert.throws(
      () =>
        createProjectScaffold({
          slug: "orphan-test",
          title: "Orphan Test",
          projectsDir: root,
          fsOps: {
            writeFileSync: () => {
              throw new Error("simulated disk full");
            },
          },
        }),
      /simulated disk full/,
    );

    assert.equal(existsSync(join(root, "orphan-test")), false);
    assert.deepEqual(readdirSync(root), []);
  });

  it("preserves a competing file when exclusive creation fails", () => {
    const root = makeTempDir("new-project-race-");
    assert.throws(() => createProjectScaffold({
      slug: "concurrent", projectsDir: root,
      fsOps: { writeFileSync(path, source, options) {
        writeFileSync(path, "other writer");
        writeFileSync(path, source, options);
      } },
    }), { code: "EEXIST" });
    assert.equal(readFileSync(join(root, "concurrent", "index.ts"), "utf8"), "other writer");
  });

  it("keeps CLI exit code 1 and usage message on invalid args", () => {
    const scriptPath = resolve(fileURLToPath(new URL("./new-project.mjs", import.meta.url)));
    assert.throws(
      () =>
        execFileSync(process.execPath, [scriptPath, "Bad_Slug"], {
          windowsHide: true,
          stdio: "pipe",
          encoding: "utf8",
        }),
      (error) => {
        assert.equal(error.status, 1);
        assert.match(error.stderr, /Usage: npm run project:new/);
        return true;
      },
    );
  });
});

describe("pull-hero-scene.mjs", () => {
  it("builds a cache-busted embed URL", () => {
    assert.equal(
      buildSceneUrl("SCENE123", 1700000000000),
      "https://storage.googleapis.com/unicornstudio-production/embeds/SCENE123?v=1700000000000",
    );
  });

  it("validates hero scene payload and rejects watermarked or invalid schemas", () => {
    const valid = { options: { name: "Hero", freePlan: false }, layers: [{ id: "bg" }] };
    assert.equal(validateHeroScene(valid), valid);

    assert.throws(
      () => validateHeroScene({ options: { freePlan: true }, layers: [{ id: "bg" }] }),
      /free plan.*watermark/i,
    );

    for (const invalid of [null, undefined, "str", 42, [], {}, { layers: [] }, { layers: "bad" }]) {
      assert.throws(() => validateHeroScene(invalid), /Invalid scene payload/i);
    }
  });

  it("writes atomically and leaves no temp files or corruption on failure", async () => {
    const dir = makeTempDir("pull-scene-atomic-");
    const target = join(dir, "hero-scene.json");
    writeFileSync(target, '{"version":"old"}', "utf8");

    await writeFileAtomic(target, '{"version":"new"}');
    assert.equal(readFileSync(target, "utf8"), '{"version":"new"}');
    assert.deepEqual(readdirSync(dir), ["hero-scene.json"]);

    await assert.rejects(
      () =>
        writeFileAtomic(target, '{"version":"broken"}', {
          writeFile: async (tmpPath, data, enc) => {
            writeFileSync(tmpPath, data.slice(0, 4), enc);
            throw new Error("simulated partial write failure");
          },
        }),
      /simulated partial write failure/,
    );

    assert.equal(readFileSync(target, "utf8"), '{"version":"new"}');
    assert.deepEqual(readdirSync(dir), ["hero-scene.json"]);

    await assert.rejects(
      () =>
        writeFileAtomic(target, '{"version":"broken"}', {
          rename: async () => {
            throw new Error("simulated rename failure");
          },
        }),
      /simulated rename failure/,
    );

    assert.equal(readFileSync(target, "utf8"), '{"version":"new"}');
    assert.deepEqual(readdirSync(dir), ["hero-scene.json"]);
  });

  it("rejects timeouts, non-200 statuses, invalid JSON, watermarks, and bad schemas without touching target", async () => {
    const dir = makeTempDir("pull-scene-errors-");
    const target = join(dir, "hero-scene.json");
    const original = JSON.stringify({ options: { freePlan: false }, layers: [{ id: "original" }] });
    writeFileSync(target, original, "utf8");

    // Timeout
    let receivedSignal = null;
    await assert.rejects(
      () =>
        pullHeroScene({
          outputPath: target,
          timeoutMs: 25,
          fetchImpl: (_url, init) => {
            receivedSignal = init?.signal ?? null;
            return new Promise((_resolve, reject) => {
              const hold = setTimeout(() => reject(new Error("mock fetch did not abort")), 5_000);
              init?.signal?.addEventListener(
                "abort",
                () => {
                  clearTimeout(hold);
                  reject(init.signal.reason);
                },
                { once: true },
              );
            });
          },
          log: () => {},
        }),
      /Timed out fetching the scene after 25ms/,
    );
    assert.ok(receivedSignal instanceof AbortSignal);
    assert.equal(readFileSync(target, "utf8"), original);

    // Non-200 HTTP status
    await assert.rejects(
      () =>
        pullHeroScene({
          outputPath: target,
          fetchImpl: async () => ({
            ok: false,
            status: 503,
            headers: new Headers(),
            json: async () => ({}),
          }),
          log: () => {},
        }),
      /Couldn't fetch the scene: 503/,
    );
    assert.equal(readFileSync(target, "utf8"), original);

    // Invalid JSON
    await assert.rejects(
      () =>
        pullHeroScene({
          outputPath: target,
          fetchImpl: async () => ({
            ok: true,
            status: 200,
            headers: new Headers(),
            json: async () => {
              throw new SyntaxError("Unexpected token");
            },
          }),
          log: () => {},
        }),
      /Couldn't parse scene JSON/,
    );
    assert.equal(readFileSync(target, "utf8"), original);

    // Watermark rejection
    await assert.rejects(
      () =>
        pullHeroScene({
          outputPath: target,
          fetchImpl: async () => ({
            ok: true,
            status: 200,
            headers: new Headers(),
            json: async () => ({ options: { freePlan: true }, layers: [{ id: "1" }] }),
          }),
          log: () => {},
        }),
      /free plan.*watermark/i,
    );
    assert.equal(readFileSync(target, "utf8"), original);

    // Invalid schema rejection
    await assert.rejects(
      () =>
        pullHeroScene({
          outputPath: target,
          fetchImpl: async () => ({
            ok: true,
            status: 200,
            headers: new Headers(),
            json: async () => ({ options: { freePlan: false }, layers: [] }),
          }),
          log: () => {},
        }),
      /non-empty layers array/i,
    );
    assert.equal(readFileSync(target, "utf8"), original);
    assert.deepEqual(readdirSync(dir), ["hero-scene.json"]);
  });

  it("saves a valid scene atomically and logs metadata", async () => {
    const dir = makeTempDir("pull-scene-ok-");
    const target = join(dir, "hero-scene.json");
    const scene = { options: { name: "Space for Mind", freePlan: false }, layers: [{ id: "layer-1" }] };
    const logs = [];

    const result = await pullHeroScene({
      outputPath: target,
      now: 123456,
      fetchImpl: async (url, init) => {
        assert.match(url, /\?v=123456$/);
        assert.ok(init?.signal instanceof AbortSignal);
        return {
          ok: true,
          status: 200,
          headers: new Headers({ "last-modified": "Sat, 19 Dec 2026 00:00:00 GMT" }),
          json: async () => scene,
        };
      },
      log: (msg) => logs.push(msg),
    });

    assert.deepEqual(JSON.parse(readFileSync(target, "utf8")), scene);
    assert.deepEqual(readdirSync(dir), ["hero-scene.json"]);
    assert.deepEqual(logs, ["Saved Space for Mind (last published Sat, 19 Dec 2026 00:00:00 GMT)."]);
    assert.equal(result.outputPath, resolve(target));
  });
});
