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
  test("extractRouteAssets captures modern JS, stylesheets, and preloaded woff2 fonts", () => {
    const html = [
      '<link rel="preload" href="/_next/static/media/sans.woff2" as="font" crossorigin="" type="font/woff2">',
      '<link as="font" href="/_next/static/media/serif.woff2" rel="preload">',
      '<link rel="preload" href="/_next/static/chunks/pre.css" as="style">',
      '<link rel="preload" href="/brand/face.webp" as="image">',
      '<link rel="stylesheet" href="/_next/static/chunks/app.css">',
      '<script src="/_next/static/chunks/framework.js" async=""></script>',
      '<script src="/_next/static/chunks/legacy.js" noModule=""></script>',
      '<script src="/_next/static/chunks/page.js"></script>',
    ].join("");
    assert.deepEqual(extractRouteAssets(html), {
      js: ["/_next/static/chunks/framework.js", "/_next/static/chunks/page.js"],
      css: ["/_next/static/chunks/app.css"],
      fonts: ["/_next/static/media/sans.woff2", "/_next/static/media/serif.woff2"],
    });
  });

  test("evaluateBudgets flags HTML, CSS, font, initial-transfer, JS, CSS-leak, and admin-chunk regressions", () => {
    const bloated = {
      frameworkGzBytes: 130 * 1024,
      routes: {
        "/": {
          htmlGzBytes: 8 * 1024,
          cssGzBytes: 11 * 1024,
          appJsGzBytes: 60 * 1024,
          fontPreloadBytes: 95 * 1024,
          initialTransferGzBytes: 310 * 1024,
          initialTexts: [{ path: "/_next/static/chunks/home.js", text: "stage-showcase" }],
          cssTexts: [{ path: "/_next/static/chunks/home.css", text: ".stage-showcase{z-index:0}" }],
        },
        "/world/": {
          htmlGzBytes: 5 * 1024,
          cssGzBytes: 6 * 1024,
          appJsGzBytes: 22 * 1024,
          fontPreloadBytes: 74 * 1024,
          initialTransferGzBytes: 240 * 1024,
          initialTexts: [{ path: "/_next/static/chunks/world.js", text: "WebGLRenderer" }],
          cssTexts: [{ path: "/_next/static/chunks/world.css", text: ".songs{margin:0}" }],
        },
      },
      adminAsyncChunks: [
        { path: "/_next/static/chunks/console.js", gzBytes: 35 * 1024, text: "crypto-browserify" },
      ],
    };
    const customBudgets = {
      adminAsyncChunkMaxGzBytes: BUDGETS.adminAsyncChunkMaxGzBytes,
      maxFontPreloadBytes: BUDGETS.maxFontPreloadBytes,
      adminForbiddenPatterns: BUDGETS.adminForbiddenPatterns,
      globalInitialForbiddenPatterns: BUDGETS.globalInitialForbiddenPatterns,
      routes: {
        "/": BUDGETS.routes["/"],
        "/world/": BUDGETS.routes["/world/"],
      },
    };
    const res = evaluateBudgets(bloated, customBudgets);
    assert.equal(res.ok, false);
    assert.ok(res.failures.some((m) => m.includes("/ HTML")));
    assert.ok(res.failures.some((m) => m.includes("/ CSS")));
    assert.ok(res.failures.some((m) => m.includes("/ preloaded fonts")));
    assert.ok(res.failures.some((m) => m.includes("/ initial transfer")));
    assert.ok(res.failures.some((m) => m.includes('forbidden symbol "stage-showcase"')));
    assert.ok(res.failures.some((m) => m.includes('forbidden CSS selector ".stage-showcase"')));
    assert.ok(res.failures.some((m) => m.includes("/world/ app JS")));
    assert.ok(res.failures.some((m) => m.includes('forbidden symbol "WebGLRenderer"')));
    assert.ok(res.failures.some((m) => m.includes('forbidden CSS selector ".songs"')));
    assert.ok(res.failures.some((m) => m.includes("/admin/ async chunk") && m.includes("exceeds 30.00 KiB")));
    assert.ok(res.failures.some((m) => m.includes('forbidden polyfill "crypto-browserify"')));
  });

  test("measureSiteBudgets computes HTML, CSS, font, and initial-transfer bytes and traces admin async chunks", (t) => {
    const dir = mkdtempSync(join(tmpdir(), "bundle-budgets-"));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    assert.throws(() => measureSiteBudgets(join(dir, "missing")), /Export directory not found/);

    const write = (rel, body) => {
      const full = join(dir, rel);
      mkdirSync(dirname(full), { recursive: true });
      writeFileSync(full, body);
    };
    write(
      "index.html",
      '<link rel="preload" href="/_next/static/media/f.woff2" as="font"><link rel="stylesheet" href="/_next/static/chunks/a.css"><script src="/_next/static/chunks/fw.js"></script><script src="/_next/static/chunks/home.js"></script>',
    );
    write(
      "admin/index.html",
      '<link rel="preload" href="/_next/static/media/f.woff2" as="font"><link rel="stylesheet" href="/_next/static/chunks/a.css"><script src="/_next/static/chunks/fw.js"></script><script src="/_next/static/chunks/admin.js"></script>',
    );
    write("_next/static/media/f.woff2", Buffer.alloc(1024));
    write("_next/static/chunks/a.css", "body{margin:0}");
    write("_next/static/chunks/fw.js", "window.__fw=1;");
    write("_next/static/chunks/home.js", "window.__home=1;");
    write("_next/static/chunks/admin.js", 'import("static/chunks/console.js");');
    write("_next/static/chunks/console.js", "export const ok = true;");

    const subset = {
      adminAsyncChunkMaxGzBytes: 30 * 1024,
      maxFontPreloadBytes: 2 * 1024,
      adminForbiddenPatterns: BUDGETS.adminForbiddenPatterns,
      globalInitialForbiddenPatterns: BUDGETS.globalInitialForbiddenPatterns,
      routes: {
        "/": {
          maxHtmlGzBytes: 2 * 1024,
          maxCssGzBytes: 12 * 1024,
          maxAppJsGzBytes: 10 * 1024,
          maxInitialTransferGzBytes: 10 * 1024,
        },
        "/admin/": {
          maxHtmlGzBytes: 2 * 1024,
          maxCssGzBytes: 12 * 1024,
          maxAppJsGzBytes: 10 * 1024,
          maxInitialTransferGzBytes: 10 * 1024,
        },
      },
    };
    const report = measureSiteBudgets(dir, subset);
    assert.equal(report.routes["/"].fontPreloadBytes, 1024);
    assert.equal(
      report.routes["/"].initialTransferGzBytes,
      report.routes["/"].htmlGzBytes +
        report.routes["/"].cssGzBytes +
        report.routes["/"].modernJsGzBytes +
        report.routes["/"].fontPreloadBytes,
    );
    assert.equal(report.adminAsyncChunks.length, 1);
    assert.equal(report.adminAsyncChunks[0].path, "/_next/static/chunks/console.js");
    assert.equal(evaluateBudgets(report, subset).ok, true);
  });

  test("current production static export satisfies all route HTML, CSS, JS, font, initial-transfer, and admin budgets", () => {
    const report = measureSiteBudgets(outDir);
    const result = evaluateBudgets(report);
    assert.deepEqual(result.failures, [], `Bundle budget regressions:\n${result.failures.join("\n")}`);
    assert.ok(report.adminAsyncChunks.length >= 1, "expected traced /admin/ async chunks");
  });
});
