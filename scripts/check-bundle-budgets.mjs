import { existsSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

const KIB = 1024;

export const BUDGETS = {
  adminAsyncChunkMaxGzBytes: 30 * KIB,
  maxFontPreloadBytes: 80 * KIB,
  adminForbiddenPatterns: ["crypto-browserify", "browserify-sign", "createCipheriv"],
  globalInitialForbiddenPatterns: ["WebGLRenderer"],
  routes: {
    "/": {
      maxHtmlGzBytes: 7 * KIB,
      maxCssGzBytes: 10 * KIB,
      maxAppJsGzBytes: 70.5 * KIB,
      maxInitialTransferGzBytes: 300 * KIB,
      forbiddenInitialPatterns: ["stage-showcase", "World content unavailable."],
      forbiddenCssPatterns: [".stage-showcase", ".inspector-sheet", ".ridu-player"],
    },
    "/about/": {
      maxHtmlGzBytes: 28 * KIB,
      maxCssGzBytes: 15.5 * KIB,
      maxAppJsGzBytes: 68 * KIB,
      maxInitialTransferGzBytes: 325 * KIB,
      forbiddenInitialPatterns: ["World content unavailable."],
      forbiddenCssPatterns: [".stage-showcase", ".inspector-sheet", ".ridu-player"],
    },
    "/work/": {
      maxHtmlGzBytes: 9.5 * KIB,
      maxCssGzBytes: 10.5 * KIB,
      maxAppJsGzBytes: 17.5 * KIB,
      maxInitialTransferGzBytes: 250 * KIB,
      forbiddenInitialPatterns: ["World content unavailable."],
      forbiddenCssPatterns: [".inspector-sheet", ".ridu-player", ".corp-viewport"],
    },
    "/work/vinskal/": {
      maxHtmlGzBytes: 7.5 * KIB,
      maxCssGzBytes: 9 * KIB,
      maxAppJsGzBytes: 14 * KIB,
      maxInitialTransferGzBytes: 244 * KIB,
      forbiddenInitialPatterns: ["inspector-sheet", "World content unavailable."],
      forbiddenCssPatterns: [".inspector-sheet", ".stage-showcase", ".corp-viewport", ".ridu-player", ".film-stage"],
    },
    "/work/corp/": {
      maxHtmlGzBytes: 8.5 * KIB,
      maxCssGzBytes: 11 * KIB,
      maxAppJsGzBytes: 14 * KIB,
      maxInitialTransferGzBytes: 248 * KIB,
      forbiddenInitialPatterns: ["inspector-sheet", "World content unavailable."],
      forbiddenCssPatterns: [".inspector-sheet", ".stage-showcase", ".ridu-player", ".film-stage"],
    },
    "/work/corp/demo/": {
      maxHtmlGzBytes: 4.5 * KIB,
      maxCssGzBytes: 8 * KIB,
      maxAppJsGzBytes: 11.5 * KIB,
      maxInitialTransferGzBytes: 238 * KIB,
      forbiddenInitialPatterns: ["World content unavailable."],
      forbiddenCssPatterns: [".article-header", ".inspector-sheet", ".stage-showcase", ".ridu-player"],
    },
    "/work/ridu-station/": {
      maxHtmlGzBytes: 7.5 * KIB,
      maxCssGzBytes: 11 * KIB,
      maxAppJsGzBytes: 14 * KIB,
      maxInitialTransferGzBytes: 248 * KIB,
      forbiddenInitialPatterns: ["inspector-sheet", "World content unavailable."],
      forbiddenCssPatterns: [".inspector-sheet", ".stage-showcase", ".corp-viewport", ".film-stage"],
    },
    "/work/wirt-dash/": {
      maxHtmlGzBytes: 7.5 * KIB,
      maxCssGzBytes: 9.5 * KIB,
      maxAppJsGzBytes: 14 * KIB,
      maxInitialTransferGzBytes: 246 * KIB,
      forbiddenInitialPatterns: ["inspector-sheet", "World content unavailable."],
      forbiddenCssPatterns: [".inspector-sheet", ".stage-showcase", ".corp-viewport", ".ridu-player"],
    },
    "/links/": {
      maxHtmlGzBytes: 8 * KIB,
      maxCssGzBytes: 7.5 * KIB,
      maxAppJsGzBytes: 9.5 * KIB,
      maxInitialTransferGzBytes: 240 * KIB,
      forbiddenInitialPatterns: ["World content unavailable."],
      forbiddenCssPatterns: [".stage-showcase", ".inspector-sheet", ".ridu-player"],
    },
    "/world/": {
      maxHtmlGzBytes: 8 * KIB,
      maxCssGzBytes: 7 * KIB,
      maxAppJsGzBytes: 18 * KIB,
      maxInitialTransferGzBytes: 246 * KIB,
      forbiddenInitialPatterns: ["decodeAudioData", "parseTrackPayload", "World content unavailable."],
      forbiddenCssPatterns: [".songs", ".shelves", ".stage-showcase", ".ridu-player"],
    },
    "/admin/": {
      maxHtmlGzBytes: 4.5 * KIB,
      maxCssGzBytes: 12.5 * KIB,
      maxAppJsGzBytes: 12 * KIB,
      maxInitialTransferGzBytes: 242 * KIB,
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
  const fonts = new Set();
  for (const match of html.matchAll(/<link\b([^>]*)>/g)) {
    const attrs = match[1];
    if (/\brel="stylesheet"/i.test(attrs)) {
      const href = attrs.match(/\bhref="(\/_next\/static\/[^"]+\.css)"/)?.[1];
      if (href) css.add(href);
    } else if (/\brel="preload"/i.test(attrs) && /\bas="font"/i.test(attrs)) {
      const href = attrs.match(/\bhref="(\/_next\/static\/[^"]+\.woff2)"/)?.[1];
      if (href) fonts.add(href);
    }
  }
  return { js: [...js], css: [...css], fonts: [...fonts] };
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

function readFontSize(outDir, relPath, cache) {
  const clean = relPath.replace(/^\/+/, "");
  if (cache.has(clean)) return cache.get(clean);
  const full = join(outDir, clean);
  if (!existsSync(full)) {
    throw new Error(`Missing built asset: ${clean}`);
  }
  const entry = { path: "/" + clean, rawBytes: statSync(full).size };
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
  const fontCache = new Map();
  const parsed = new Map();
  for (const route of routeList) {
    const htmlFile = routeHtmlPath(root, route);
    if (!existsSync(htmlFile)) {
      throw new Error(`Missing route HTML for ${route}: ${htmlFile}`);
    }
    const htmlBuf = readFileSync(htmlFile);
    parsed.set(route, {
      htmlRawBytes: htmlBuf.length,
      htmlGzBytes: gzipSize(htmlBuf),
      ...extractRouteAssets(htmlBuf.toString("utf8")),
    });
  }

  const firstRouteJs = parsed.get(routeList[0]).js;
  const frameworkSet = new Set(
    firstRouteJs.filter((src) => routeList.every((route) => parsed.get(route).js.includes(src))),
  );
  const frameworkAssets = [...frameworkSet].map((src) => readAsset(root, src, cache));
  const frameworkGzBytes = frameworkAssets.reduce((sum, a) => sum + a.gzBytes, 0);

  const routes = {};
  for (const route of routeList) {
    const { htmlRawBytes, htmlGzBytes, js, css, fonts } = parsed.get(route);
    const jsAssets = js.map((src) => readAsset(root, src, cache));
    const appJsAssets = jsAssets.filter((a) => !frameworkSet.has(a.path));
    const cssAssets = css.map((href) => readAsset(root, href, cache));
    const fontAssets = fonts.map((href) => readFontSize(root, href, fontCache));
    const cssGzBytes = cssAssets.reduce((sum, a) => sum + a.gzBytes, 0);
    const modernJsGzBytes = jsAssets.reduce((sum, a) => sum + a.gzBytes, 0);
    const fontPreloadBytes = fontAssets.reduce((sum, a) => sum + a.rawBytes, 0);
    routes[route] = {
      htmlRawBytes,
      htmlGzBytes,
      cssGzBytes,
      cssRawBytes: cssAssets.reduce((sum, a) => sum + a.rawBytes, 0),
      modernJsGzBytes,
      appJsGzBytes: appJsAssets.reduce((sum, a) => sum + a.gzBytes, 0),
      appJsRawBytes: appJsAssets.reduce((sum, a) => sum + a.rawBytes, 0),
      fontPreloadBytes,
      initialTransferGzBytes: htmlGzBytes + cssGzBytes + modernJsGzBytes + fontPreloadBytes,
      jsChunks: jsAssets.map(({ path, gzBytes, rawBytes }) => ({ path, gzBytes, rawBytes })),
      cssChunks: cssAssets.map(({ path, gzBytes, rawBytes }) => ({ path, gzBytes, rawBytes })),
      fontPreloads: fontAssets,
      initialTexts: appJsAssets.map(({ path, text }) => ({ path, text })),
      cssTexts: cssAssets.map(({ path, text }) => ({ path, text })),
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
    if (limit.maxHtmlGzBytes !== undefined && measured.htmlGzBytes > limit.maxHtmlGzBytes) {
      failures.push(
        `${route} HTML ${(measured.htmlGzBytes / KIB).toFixed(2)} KiB gz exceeds ${(limit.maxHtmlGzBytes / KIB).toFixed(2)} KiB limit`,
      );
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
    if (budgets.maxFontPreloadBytes !== undefined && measured.fontPreloadBytes > budgets.maxFontPreloadBytes) {
      failures.push(
        `${route} preloaded fonts ${(measured.fontPreloadBytes / KIB).toFixed(2)} KiB exceeds ${(budgets.maxFontPreloadBytes / KIB).toFixed(2)} KiB limit`,
      );
    }
    if (limit.maxInitialTransferGzBytes !== undefined && measured.initialTransferGzBytes > limit.maxInitialTransferGzBytes) {
      failures.push(
        `${route} initial transfer ${(measured.initialTransferGzBytes / KIB).toFixed(2)} KiB exceeds ${(limit.maxInitialTransferGzBytes / KIB).toFixed(2)} KiB limit`,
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
    for (const selector of limit.forbiddenCssPatterns ?? []) {
      const hit = (measured.cssTexts ?? []).find(({ text }) => text.includes(selector));
      if (hit) {
        failures.push(`${route} stylesheet ${hit.path} contains forbidden CSS selector "${selector}"`);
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
    const htmlPart = `HTML=${(m.htmlGzBytes / KIB).toFixed(2).padStart(5)}/${(limit.maxHtmlGzBytes / KIB).toFixed(1)}`;
    const cssPart = `CSS=${(m.cssGzBytes / KIB).toFixed(2).padStart(5)}/${(limit.maxCssGzBytes / KIB).toFixed(1)}`;
    const jsPart = `AppJS=${(m.appJsGzBytes / KIB).toFixed(2).padStart(5)}/${(limit.maxAppJsGzBytes / KIB).toFixed(1)}`;
    const fontPart = `Fonts=${(m.fontPreloadBytes / KIB).toFixed(2).padStart(5)}/${(budgets.maxFontPreloadBytes / KIB).toFixed(1)}`;
    const totalPart = `Init=${(m.initialTransferGzBytes / KIB).toFixed(2).padStart(6)}/${(limit.maxInitialTransferGzBytes / KIB).toFixed(1)} KiB`;
    lines.push(`${route.padEnd(20)} ${htmlPart}  ${cssPart}  ${jsPart}  ${fontPart}  ${totalPart}`);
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
