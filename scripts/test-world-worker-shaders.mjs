import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire, register } from "node:module";
import { resolve } from "node:path";
import { describe, it } from "node:test";
import { pathToFileURL } from "node:url";

const repoRoot = resolve(import.meta.dirname, "..");
const require = createRequire(import.meta.url);
const tsEntryUrl = pathToFileURL(require.resolve("typescript")).href;

const loaderSource = `
import { existsSync, readFileSync } from "node:fs";
import { extname, resolve as resolvePath } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from ${JSON.stringify(tsEntryUrl)};

const repoRoot = ${JSON.stringify(repoRoot)};

function resolveCandidate(basePath) {
  const candidates = [
    basePath,
    basePath + ".ts",
    basePath + ".tsx",
    basePath + ".mjs",
    basePath + ".js",
    basePath + ".json",
    resolvePath(basePath, "index.ts"),
    resolvePath(basePath, "index.tsx"),
    resolvePath(basePath, "index.js"),
  ];
  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

export async function resolve(specifier, context, nextResolve) {
  if (specifier.startsWith("@/")) {
    const target = resolveCandidate(resolvePath(repoRoot, "src", specifier.slice(2)));
    if (target) {
      return { url: pathToFileURL(target).href, shortCircuit: true };
    }
  }
  if ((specifier.startsWith("./") || specifier.startsWith("../")) && context.parentURL?.startsWith("file:")) {
    const parentDir = resolvePath(fileURLToPath(context.parentURL), "..");
    const target = resolveCandidate(resolvePath(parentDir, specifier));
    if (target && (target.endsWith(".ts") || target.endsWith(".tsx") || target.endsWith(".json"))) {
      return { url: pathToFileURL(target).href, shortCircuit: true };
    }
  }
  return nextResolve(specifier, context);
}

export async function load(url, context, nextLoad) {
  if (url.startsWith("file:")) {
    const filePath = fileURLToPath(url);
    const ext = extname(filePath);
    if (ext === ".ts" || ext === ".tsx") {
      const source = readFileSync(filePath, "utf8");
      const { outputText } = ts.transpileModule(source, {
        fileName: filePath,
        compilerOptions: {
          module: ts.ModuleKind.ESNext,
          target: ts.ScriptTarget.ES2022,
          jsx: ts.JsxEmit.ReactJSX,
        },
      });
      return { format: "module", source: outputText, shortCircuit: true };
    }
    if (ext === ".json") {
      const source = readFileSync(filePath, "utf8");
      return { format: "module", source: "export default " + source + ";", shortCircuit: true };
    }
  }
  return nextLoad(url, context);
}
`;

register(
  `data:text/javascript;base64,${Buffer.from(loaderSource).toString("base64")}`,
  pathToFileURL(resolve(repoRoot, "package.json")),
);

const { pigmentFragment, pondShader } = await import("../src/components/world/shaders.ts");
const { parseTrackPayload, sleeve } = await import("../src/components/world/music.ts");
const { default: worker, resetTokenCache } = await import("../workers/spotify-now-playing/src/index.js");
const { check, computeFps, resolveStaticPath } = await import("./verify-world.mjs");

describe("world GLSL shader NaN/Inf guards", () => {
  it("guards zero-length normals and turntable center normalize(v) in pigmentFragment", () => {
    assert.equal(/\bnormalize\s*\(\s*n\s*\)/.test(pigmentFragment), false);
    assert.equal(/\bnormalize\s*\(\s*v\s*\)/.test(pigmentFragment), false);
    assert.match(pigmentFragment, /float\s+nLen\s*=\s*length\(n\)\s*;/);
    assert.match(pigmentFragment, /nLen\s*>\s*1e-5\s*\?\s*n\s*\/\s*nLen\s*:\s*vec3\(0\.0,\s*1\.0,\s*0\.0\)/);
    assert.match(pigmentFragment, /vec2\s+vDir\s*=\s*v\s*\/\s*max\(r,\s*1e-4\)\s*;/);
    assert.match(pigmentFragment, /dot\(vDir,\s*vec2\(\.85,\s*\.527\)\)/);
  });

  it("guards reflection.w denominator and clamps pond reflection UVs", () => {
    const frag = pondShader.fragmentShader;
    assert.equal(/reflection\.xy\s*\/\s*reflection\.w\b/.test(frag), false);
    assert.match(frag, /reflection\.w\s*<\s*0\.0\s*\?\s*min\(reflection\.w,\s*-1e-4\)\s*:\s*max\(reflection\.w,\s*1e-4\)/);
    assert.match(frag, /clamp\(reflection\.xy\s*\/\s*safeW\s*\+\s*vec2\(\.002,\s*\.009\)\s*\*\s*wave,\s*vec2\(0\.0\),\s*vec2\(1\.0\)\)/);
  });

  it("produces finite values for degenerate normal, turntable center, and zero reflection.w", () => {
    // Mirror the exact guarded shader arithmetic on boundary inputs
    const evalNormal = (nx, ny, nz) => {
      const nLen = Math.hypot(nx, ny, nz);
      return nLen > 1e-5 ? [nx / nLen, ny / nLen, nz / nLen] : [0, 1, 0];
    };
    const evalTurntableShine = (vx, vy) => {
      const r = Math.hypot(vx, vy);
      const denom = Math.max(r, 1e-4);
      const dx = vx / denom;
      const dy = vy / denom;
      return Math.pow(Math.abs(dx * 0.85 + dy * 0.527), 12);
    };
    const evalPondUv = (rx, ry, rw, wave) => {
      const safeW = rw < 0 ? Math.min(rw, -1e-4) : Math.max(rw, 1e-4);
      const clamp01 = (x) => Math.min(1, Math.max(0, x));
      return [clamp01(rx / safeW + 0.002 * wave), clamp01(ry / safeW + 0.009 * wave)];
    };

    assert.deepEqual(evalNormal(0, 0, 0), [0, 1, 0]);
    const shineCenter = evalTurntableShine(0, 0);
    assert.equal(Number.isFinite(shineCenter), true);
    assert.equal(shineCenter, 0);

    for (const w of [0, -0, 1e-9, -1e-9, 1, -1]) {
      const [u, v] = evalPondUv(0.5, 0.5, w, 2.5);
      assert.equal(Number.isFinite(u) && u >= 0 && u <= 1, true);
      assert.equal(Number.isFinite(v) && v >= 0 && v <= 1, true);
    }
  });
});

describe("verify-world.mjs static server, FPS, and cleanup guards", () => {
  it("resolves valid static paths inside outDir and appends index.html for trailing slashes", () => {
    const outDir = resolve(repoRoot, "out");
    assert.equal(resolveStaticPath(outDir, "/"), resolve(outDir, "index.html"));
    assert.equal(resolveStaticPath(outDir, "/world/"), resolve(outDir, "world", "index.html"));
    assert.equal(resolveStaticPath(outDir, "/world/courtyard.glb?v=2#top"), resolve(outDir, "world", "courtyard.glb"));
    assert.equal(resolveStaticPath(outDir, "/world/my%20asset.svg"), resolve(outDir, "world", "my asset.svg"));
    assert.equal(resolveStaticPath(outDir, "/world/../index.html"), resolve(outDir, "index.html"));
  });

  it("rejects traversal, malformed percent escapes, backslashes, NUL bytes, and cross-origin URLs", () => {
    const outDir = resolve(repoRoot, "out");
    const malicious = [
      "",
      null,
      undefined,
      "relative/path.js",
      "//evil.example/world/",
      "https://evil.example/world/",
      "/../package.json",
      "/world/../../package.json",
      "/world/%2e%2e/%2e%2e/package.json",
      "/..%2f..%2fpackage.json",
      "/../out-secret/file.txt",
      "/world/..",
      "/world/%5c..%5c..%5cpackage.json",
      "/..\\package.json",
      "/%E0%A4%A",
      "/%ZZ",
      "/world/%00secret.txt",
      "/D:/secret.txt",
    ];
    for (const badUrl of malicious) {
      assert.equal(resolveStaticPath(outDir, badUrl), null, `expected null for ${String(badUrl)}`);
    }
    assert.equal(resolveStaticPath("", "/world/"), null);
  });

  it("guards computeFps against zero, negative, and non-finite inputs", () => {
    assert.equal(computeFps(90, 1500), 60);
    assert.equal(computeFps(45, 1500), 30);
    assert.equal(computeFps(10, 0), 0);
    assert.equal(computeFps(10, -100), 0);
    assert.equal(computeFps(0, 1500), 0);
    assert.equal(computeFps(-5, 1500), 0);
    assert.equal(computeFps(10, Number.NaN), 0);
    assert.equal(computeFps(Number.POSITIVE_INFINITY, 1500), 0);
  });

  it("always closes the Playwright page in finally when check fails", async () => {
    let closed = 0;
    const mockPage = {
      on() {},
      async goto() {
        throw new Error("simulated navigation failure");
      },
      async close() {
        closed += 1;
      },
    };
    const mockBrowser = {
      async newPage() {
        return mockPage;
      },
    };

    await assert.rejects(
      () =>
        check(mockBrowser, { width: 1440, height: 900 }, "desktop", false, {
          url: "http://127.0.0.1:1/world/",
          shots: resolve(repoRoot, ".verify-shots"),
          errors: [],
        }),
      /simulated navigation failure/,
    );
    assert.equal(closed, 1);
  });

  it("restores document.hidden inside try/finally and guards CLI entrypoint", () => {
    const source = readFileSync(resolve(repoRoot, "scripts/verify-world.mjs"), "utf8");
    assert.match(source, /previousDescriptor\s*=\s*Object\.getOwnPropertyDescriptor\(document,\s*"hidden"\)/);
    assert.match(source, /Object\.defineProperty\(document,\s*"hidden",\s*\{\s*configurable:\s*true,\s*get:\s*\(\)\s*=>\s*true\s*\}\);\s*try\s*\{/);
    assert.match(source, /if\s*\(isMainModule\(import\.meta\.url\)\)/);
  });
});

describe("worker-to-music.ts contract compatibility", () => {
  it("parses worker output for empty-album singles and untrusted album art cleanly in music.ts", async (t) => {
    resetTokenCache();
    const env = { SPOTIFY_CLIENT_ID: "id", SPOTIFY_CLIENT_SECRET: "secret", SPOTIFY_REFRESH_TOKEN: "refresh" };
    const replies = [
      Response.json({ access_token: "tok", expires_in: 3600 }),
      Response.json({
        is_playing: true,
        progress_ms: 4200,
        item: {
          type: "track",
          name: "Night Pond",
          artists: [{ name: "Courtyard" }],
          duration_ms: 180000,
          album: { name: "", images: [{ url: "http://insecure.example/art.jpg" }] },
          external_urls: { spotify: "https://open.spotify.com/track/nightpond" },
        },
      }),
    ];
    t.mock.method(globalThis, "fetch", async () => replies.shift());

    const response = await worker.fetch(
      new Request("https://worker.example/", { headers: { Origin: "https://kaushrajesh.com" } }),
      env,
    );
    assert.equal(response.status, 200);
    const payload = await response.json();
    const parsed = parseTrackPayload(payload);
    assert.deepEqual(parsed, {
      status: "Live",
      title: "Night Pond",
      artist: "Courtyard",
      album: "",
      url: "https://open.spotify.com/track/nightpond",
      art: sleeve,
    });
  });
});
