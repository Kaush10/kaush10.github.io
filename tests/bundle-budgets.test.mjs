import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { describe, test } from "node:test";
import {
  BUDGETS,
  evaluateBudgets,
  extractRouteAssets,
  measureSiteBudgets,
} from "../scripts/check-bundle-budgets.mjs";

const outDir = resolve(import.meta.dirname, "../out");

describe("bundle-size budget gate", () => {
  test("extractRouteAssets ignores noModule polyfills and non-stylesheet links", () => {
    const html = [
      '<link rel="preload" href="/_next/static/chunks/pre.css" as="style">',
      '<link rel="stylesheet" href="/_next/static/chunks/app.css">',
      '<script src="/_next/static/chunks/framework.js" async=""></script>',
      '<script src="/_next/static/chunks/legacy.js" noModule=""></script>',
      '<script src="/_next/static/chunks/page.js"></script>',
    ].join("");
    assert.deepEqual(extractRouteAssets(html), {
      js: ["/_next/static/chunks/framework.js", "/_next/static/chunks/page.js"],
      css: ["/_next/static/chunks/app.css"],
    });
  });

  test("evaluateBudgets flags CSS bloat, route JS bloat, admin polyfills, and Three.js leaks", () => {
    const bloated = {
      frameworkGzBytes: 130 * 1024,
      routes: {
        "/": {
          cssGzBytes: 13 * 1024,
          appJsGzBytes: 60 * 1024,
          initialTexts: [{ path: "/_next/static/chunks/home.js", text: "stage-showcase" }],
        },
        "/world/": {
          cssGzBytes: 7 * 1024,
          appJsGzBytes: 22 * 1024,
          initialTexts: [{ path: "/_next/static/chunks/world.js", text: "WebGLRenderer" }],
        },
      },
      adminAsyncChunks: [
        { path: "/_next/static/chunks/console.js", gzBytes: 35 * 1024, text: "crypto-browserify" },
      ],
    };
    const customBudgets = {
      adminAsyncChunkMaxGzBytes: BUDGETS.adminAsyncChunkMaxGzBytes,
      adminForbiddenPatterns: BUDGETS.adminForbiddenPatterns,
      globalInitialForbiddenPatterns: BUDGETS.globalInitialForbiddenPatterns,
      routes: {
        "/": BUDGETS.routes["/"],
        "/world/": BUDGETS.routes["/world/"],
      },
    };
    const res = evaluateBudgets(bloated, customBudgets);
    assert.equal(res.ok, false);
    assert.ok(res.failures.some((m) => m.includes("/ CSS")));
    assert.ok(res.failures.some((m) => m.includes('forbidden symbol "stage-showcase"')));
    assert.ok(res.failures.some((m) => m.includes("/world/ app JS")));
    assert.ok(res.failures.some((m) => m.includes('forbidden symbol "WebGLRenderer"')));
    assert.ok(res.failures.some((m) => m.includes("/admin/ async chunk") && m.includes("exceeds 30.00 KiB")));
    assert.ok(res.failures.some((m) => m.includes('forbidden polyfill "crypto-browserify"')));
  });

  test("measureSiteBudgets validates missing export directory and traces admin async chunks", (t) => {
    const dir = mkdtempSync(join(tmpdir(), "bundle-budgets-"));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    assert.throws(() => measureSiteBudgets(join(dir, "missing")), /Export directory not found/);

    const write = (rel, body) => {
      const full = join(dir, rel);
      mkdirSync(dirname(full), { recursive: true });
      writeFileSync(full, body);
    };
    write("index.html", '<link rel="stylesheet" href="/_next/static/chunks/a.css"><script src="/_next/static/chunks/fw.js"></script><script src="/_next/static/chunks/home.js"></script>');
    write("admin/index.html", '<link rel="stylesheet" href="/_next/static/chunks/a.css"><script src="/_next/static/chunks/fw.js"></script><script src="/_next/static/chunks/admin.js"></script>');
    write("_next/static/chunks/a.css", "body{margin:0}");
    write("_next/static/chunks/fw.js", "window.__fw=1;");
    write("_next/static/chunks/home.js", "window.__home=1;");
    write("_next/static/chunks/admin.js", 'import("static/chunks/console.js");');
    write("_next/static/chunks/console.js", "export const ok = true;");

    const subset = {
      adminAsyncChunkMaxGzBytes: 30 * 1024,
      adminForbiddenPatterns: BUDGETS.adminForbiddenPatterns,
      globalInitialForbiddenPatterns: BUDGETS.globalInitialForbiddenPatterns,
      routes: {
        "/": { maxCssGzBytes: 12 * 1024, maxAppJsGzBytes: 10 * 1024 },
        "/admin/": { maxCssGzBytes: 12 * 1024, maxAppJsGzBytes: 10 * 1024 },
      },
    };
    const report = measureSiteBudgets(dir, subset);
    assert.equal(report.adminAsyncChunks.length, 1);
    assert.equal(report.adminAsyncChunks[0].path, "/_next/static/chunks/console.js");
    assert.equal(evaluateBudgets(report, subset).ok, true);
  });

  test("current production static export satisfies all route CSS, JS, and admin chunk budgets", () => {
    const report = measureSiteBudgets(outDir);
    const result = evaluateBudgets(report);
    assert.deepEqual(result.failures, [], `Bundle budget regressions:\n${result.failures.join("\n")}`);
    assert.ok(report.adminAsyncChunks.length >= 1, "expected traced /admin/ async chunks");
  });
});
