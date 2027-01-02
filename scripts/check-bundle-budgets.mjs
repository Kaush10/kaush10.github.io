import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

const KIB = 1024;

export const BUDGETS = {
  adminAsyncChunkMaxGzBytes: 30 * KIB,
  adminForbiddenPatterns: ["crypto-browserify", "browserify-sign", "createCipheriv"],
  globalInitialForbiddenPatterns: ["WebGLRenderer"],
  routes: {
    "/": {
      maxCssGzBytes: 12 * KIB,
      maxAppJsGzBytes: 70.5 * KIB,
      forbiddenInitialPatterns: ["stage-showcase", "World content unavailable."],
    },
    "/about/": {
      maxCssGzBytes: 16 * KIB,
      maxAppJsGzBytes: 68 * KIB,
      forbiddenInitialPatterns: ["World content unavailable."],
    },
    "/work/": {
      maxCssGzBytes: 12 * KIB,
      maxAppJsGzBytes: 17.5 * KIB,
      forbiddenInitialPatterns: ["World content unavailable."],
    },
    "/work/vinskal/": {
      maxCssGzBytes: 12.5 * KIB,
      maxAppJsGzBytes: 14 * KIB,
      forbiddenInitialPatterns: ["inspector-sheet", "World content unavailable."],
    },
    "/work/corp/": {
      maxCssGzBytes: 12.5 * KIB,
      maxAppJsGzBytes: 14 * KIB,
      forbiddenInitialPatterns: ["inspector-sheet", "World content unavailable."],
    },
    "/work/corp/demo/": {
      maxCssGzBytes: 12.5 * KIB,
      maxAppJsGzBytes: 11.5 * KIB,
      forbiddenInitialPatterns: ["World content unavailable."],
    },
    "/work/ridu-station/": {
      maxCssGzBytes: 14 * KIB,
      maxAppJsGzBytes: 14 * KIB,
      forbiddenInitialPatterns: ["inspector-sheet", "World content unavailable."],
    },
    "/links/": {
      maxCssGzBytes: 8 * KIB,
      maxAppJsGzBytes: 9.5 * KIB,
      forbiddenInitialPatterns: ["World content unavailable."],
    },
    "/world/": {
      maxCssGzBytes: 8.5 * KIB,
      maxAppJsGzBytes: 18 * KIB,
      forbiddenInitialPatterns: ["decodeAudioData", "parseTrackPayload", "World content unavailable."],
    },
    "/admin/": {
      maxCssGzBytes: 13 * KIB,
      maxAppJsGzBytes: 12 * KIB,
    },
  },
};

export function gzipSize(buffer) {
  return gzipSync(buffer, { level: 9 }).length;
}

export function extractRouteAssets(html) {
  const js = new Set();
  for (const match of html.matchAll(/<script\b([^>]*)>/g)) {
    const attrs = match[1];
    if (/\bnoModule\b/i.test(attrs)) continue;
    const src = attrs.match(/\bsrc="(\/_next\/static\/[^"]+\.js)"/)?.[1];
    if (src) js.add(src);
  }
  const css = new Set();
  for (const match of html.matchAll(/<link\b([^>]*)>/g)) {
    const attrs = match[1];
    if (!/\brel="stylesheet"/i.test(attrs)) continue;
    const href = attrs.match(/\bhref="(\/_next\/static\/[^"]+\.css)"/)?.[1];
    if (href) css.add(href);
  }
  return { js: [...js], css: [...css] };
}

function routeHtmlPath(outDir, route) {
  if (route === "/") return join(outDir, "index.html");
  return join(outDir, route.replace(/^\/+|\/+$/g, ""), "index.html");
}

function readAsset(outDir, relPath, cache) {
  const clean = relPath.replace(/^\/+/, "");
  if (cache.has(clean)) return cache.get(clean);
  const full = join(outDir, clean);
  if (!existsSync(full)) {
    throw new Error(`Missing built asset: ${clean}`);
  }
  const buf = readFileSync(full);
  const entry = {
    path: "/" + clean,
    rawBytes: buf.length,
    gzBytes: gzipSize(buf),
    text: buf.toString("utf8"),
  };
  cache.set(clean, entry);
  return entry;
}

export function collectReachableAsyncJs(outDir, entryPaths, initialSet, cache) {
  const visited = new Set(entryPaths);
  const queue = [...entryPaths];
  const asyncChunks = [];
  while (queue.length > 0) {
    const current = queue.shift();
    const asset = readAsset(outDir, current, cache);
    for (const match of asset.text.matchAll(/static\/chunks\/([a-zA-Z0-9._-]+\.js)/g)) {
      const next = "/_next/static/chunks/" + match[1];
      if (visited.has(next)) continue;
      visited.add(next);
      const nextFile = join(outDir, next.slice(1));
      if (!existsSync(nextFile)) continue;
      const chunk = readAsset(outDir, next, cache);
      if (!initialSet.has(next)) asyncChunks.push(chunk);
      queue.push(next);
    }
  }
  return asyncChunks;
}

export function measureSiteBudgets(outDir, budgets = BUDGETS) {
  const root = resolve(outDir);
  if (!existsSync(root)) {
    throw new Error(`Export directory not found: ${root}`);
  }
  const routeList = Object.keys(budgets.routes);
  const cache = new Map();
  const parsed = new Map();
  for (const route of routeList) {
    const htmlFile = routeHtmlPath(root, route);
    if (!existsSync(htmlFile)) {
      throw new Error(`Missing route HTML for ${route}: ${htmlFile}`);
    }
    parsed.set(route, extractRouteAssets(readFileSync(htmlFile, "utf8")));
  }

  const firstRouteJs = parsed.get(routeList[0]).js;
  const frameworkSet = new Set(
    firstRouteJs.filter((src) => routeList.every((route) => parsed.get(route).js.includes(src))),
  );
  const frameworkAssets = [...frameworkSet].map((src) => readAsset(root, src, cache));
  const frameworkGzBytes = frameworkAssets.reduce((sum, a) => sum + a.gzBytes, 0);

  const routes = {};
  for (const route of routeList) {
    const { js, css } = parsed.get(route);
    const jsAssets = js.map((src) => readAsset(root, src, cache));
    const appJsAssets = jsAssets.filter((a) => !frameworkSet.has(a.path));
    const cssAssets = css.map((href) => readAsset(root, href, cache));
    routes[route] = {
      cssGzBytes: cssAssets.reduce((sum, a) => sum + a.gzBytes, 0),
      cssRawBytes: cssAssets.reduce((sum, a) => sum + a.rawBytes, 0),
      modernJsGzBytes: jsAssets.reduce((sum, a) => sum + a.gzBytes, 0),
      appJsGzBytes: appJsAssets.reduce((sum, a) => sum + a.gzBytes, 0),
      appJsRawBytes: appJsAssets.reduce((sum, a) => sum + a.rawBytes, 0),
      jsChunks: jsAssets.map(({ path, gzBytes, rawBytes }) => ({ path, gzBytes, rawBytes })),
      cssChunks: cssAssets.map(({ path, gzBytes, rawBytes }) => ({ path, gzBytes, rawBytes })),
      initialTexts: appJsAssets.map(({ path, text }) => ({ path, text })),
    };
  }

  const adminEntry = parsed.get("/admin/")?.js ?? [];
  const adminInitialSet = new Set(adminEntry);
  const adminAsyncAssets = collectReachableAsyncJs(root, adminEntry, adminInitialSet, cache);

  return {
    frameworkGzBytes,
    routes,
    adminAsyncChunks: adminAsyncAssets.map(({ path, gzBytes, rawBytes, text }) => ({
      path,
      gzBytes,
      rawBytes,
      text,
    })),
  };
}

export function evaluateBudgets(report, budgets = BUDGETS) {
  const failures = [];
  for (const [route, limit] of Object.entries(budgets.routes)) {
    const measured = report.routes[route];
    if (!measured) {
      failures.push(`${route}: missing from measurement report`);
      continue;
    }
    if (measured.cssGzBytes > limit.maxCssGzBytes) {
      failures.push(
        `${route} CSS ${(measured.cssGzBytes / KIB).toFixed(2)} KiB gz exceeds ${(limit.maxCssGzBytes / KIB).toFixed(2)} KiB limit`,
      );
    }
    if (measured.appJsGzBytes > limit.maxAppJsGzBytes) {
      failures.push(
        `${route} app JS ${(measured.appJsGzBytes / KIB).toFixed(2)} KiB gz exceeds ${(limit.maxAppJsGzBytes / KIB).toFixed(2)} KiB limit`,
      );
    }
    const patterns = [
      ...(budgets.globalInitialForbiddenPatterns ?? []),
      ...(limit.forbiddenInitialPatterns ?? []),
    ];
    for (const pattern of patterns) {
      const hit = measured.initialTexts.find(({ text }) => text.includes(pattern));
      if (hit) {
        failures.push(`${route} initial chunk ${hit.path} contains forbidden symbol "${pattern}"`);
      }
    }
  }

  for (const chunk of report.adminAsyncChunks) {
    if (chunk.gzBytes > budgets.adminAsyncChunkMaxGzBytes) {
      failures.push(
        `/admin/ async chunk ${chunk.path} ${(chunk.gzBytes / KIB).toFixed(2)} KiB gz exceeds ${(budgets.adminAsyncChunkMaxGzBytes / KIB).toFixed(2)} KiB limit`,
      );
    }
    for (const pattern of budgets.adminForbiddenPatterns ?? []) {
      if (chunk.text.includes(pattern)) {
        failures.push(`/admin/ async chunk ${chunk.path} contains forbidden polyfill "${pattern}"`);
      }
    }
  }

  return { ok: failures.length === 0, failures };
}

export function formatBudgetReport(report, budgets = BUDGETS) {
  const lines = [`Shared framework JS: ${(report.frameworkGzBytes / KIB).toFixed(2)} KiB gz`];
  for (const [route, limit] of Object.entries(budgets.routes)) {
    const m = report.routes[route];
    lines.push(
      `${route.padEnd(20)} AppJS=${(m.appJsGzBytes / KIB).toFixed(2).padStart(5)}/${(limit.maxAppJsGzBytes / KIB).toFixed(1)} KiB gz  CSS=${(m.cssGzBytes / KIB).toFixed(2).padStart(5)}/${(limit.maxCssGzBytes / KIB).toFixed(1)} KiB gz`,
    );
  }
  const maxAdminAsync = report.adminAsyncChunks.reduce((max, c) => Math.max(max, c.gzBytes), 0);
  lines.push(
    `/admin/ max async chunk: ${(maxAdminAsync / KIB).toFixed(2)}/${(budgets.adminAsyncChunkMaxGzBytes / KIB).toFixed(1)} KiB gz (${report.adminAsyncChunks.length} chunks)`,
  );
  return lines.join("\n");
}

function isMain(metaUrl) {
  if (!process.argv[1]) return false;
  return resolve(process.argv[1]) === fileURLToPath(metaUrl);
}

if (isMain(import.meta.url)) {
  const outDir = process.argv[2] ? resolve(process.argv[2]) : resolve(import.meta.dirname, "../out");
  const report = measureSiteBudgets(outDir);
  const result = evaluateBudgets(report);
  console.log(formatBudgetReport(report));
  if (!result.ok) {
    console.error("\nBundle budget violations:");
    for (const failure of result.failures) console.error(`  - ${failure}`);
    process.exit(1);
  }
}
