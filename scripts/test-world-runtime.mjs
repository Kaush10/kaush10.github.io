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

const {
  PollError,
  createTimeoutSignal,
  parseRetryAfterMs,
  parseTrackPayload,
  sleeve,
} = await import("../src/components/world/music.ts");

const {
  disposeMaterial,
  mount,
  pointerToNdc,
  sanitizeDefineName,
} = await import("../src/components/world/scene.ts");

function sleep(ms) {
  return new Promise((done) => setTimeout(done, ms));
}

describe("world music helpers", () => {
  it("avoids AbortSignal.any and AbortSignal.timeout in music.ts", () => {
    const source = readFileSync(resolve(repoRoot, "src/components/world/music.ts"), "utf8");
    assert.equal(source.includes("AbortSignal.any"), false);
    assert.equal(source.includes("AbortSignal.timeout"), false);
  });

  it("times out without AbortSignal.any or AbortSignal.timeout while leaving parent unaborted", async () => {
    const anyDesc = Object.getOwnPropertyDescriptor(AbortSignal, "any");
    const timeoutDesc = Object.getOwnPropertyDescriptor(AbortSignal, "timeout");
    Object.defineProperty(AbortSignal, "any", { value: undefined, configurable: true, writable: true });
    Object.defineProperty(AbortSignal, "timeout", { value: undefined, configurable: true, writable: true });

    try {
      const parent = new AbortController();
      const { signal, cleanup } = createTimeoutSignal(parent.signal, 25);
      assert.equal(signal.aborted, false);
      await sleep(60);
      assert.equal(signal.aborted, true);
      assert.equal(parent.signal.aborted, false);
      assert.ok(signal.reason instanceof Error);
      cleanup();
    } finally {
      if (anyDesc) Object.defineProperty(AbortSignal, "any", anyDesc);
      if (timeoutDesc) Object.defineProperty(AbortSignal, "timeout", timeoutDesc);
    }
  });

  it("propagates parent abort immediately and handles already-aborted parent", () => {
    const parent = new AbortController();
    const { signal, cleanup } = createTimeoutSignal(parent.signal, 10_000);
    assert.equal(signal.aborted, false);
    parent.abort("unmounted");
    assert.equal(signal.aborted, true);
    assert.equal(signal.reason, "unmounted");
    cleanup();

    const preAborted = new AbortController();
    preAborted.abort("already-stopped");
    const immediate = createTimeoutSignal(preAborted.signal, 10_000);
    assert.equal(immediate.signal.aborted, true);
    assert.equal(immediate.signal.reason, "already-stopped");
    immediate.cleanup();
  });

  it("cancels timeout and detaches parent listener on cleanup", async () => {
    const parent = new AbortController();
    const { signal, cleanup } = createTimeoutSignal(parent.signal, 25);
    cleanup();
    cleanup();
    await sleep(55);
    assert.equal(signal.aborted, false);
    parent.abort("late-parent-abort");
    assert.equal(signal.aborted, false);
  });

  it("parses Retry-After numeric seconds and HTTP-dates with bounds", () => {
    const now = Date.UTC(2026, 5, 1, 12, 0, 0);
    assert.equal(parseRetryAfterMs(null, now), null);
    assert.equal(parseRetryAfterMs("", now), null);
    assert.equal(parseRetryAfterMs("   ", now), null);
    assert.equal(parseRetryAfterMs("-5", now), null);
    assert.equal(parseRetryAfterMs("invalid-date", now), null);

    assert.equal(parseRetryAfterMs("0", now), 1_000);
    assert.equal(parseRetryAfterMs("0.2", now), 1_000);
    assert.equal(parseRetryAfterMs("12", now), 12_000);
    assert.equal(parseRetryAfterMs("12.3", now), 12_300);
    assert.equal(parseRetryAfterMs("900", now), 300_000);

    const future45s = new Date(now + 45_000).toUTCString();
    assert.equal(parseRetryAfterMs(future45s, now), 45_000);

    const past = new Date(now - 10_000).toUTCString();
    assert.equal(parseRetryAfterMs(past, now), 1_000);

    const farFuture = new Date(now + 900_000).toUTCString();
    assert.equal(parseRetryAfterMs(farFuture, now), 300_000);
  });

  it("parses valid tracks including empty album and idle payloads", () => {
    assert.equal(parseTrackPayload({ source: "idle", isPlaying: false }), null);

    const live = parseTrackPayload({
      isPlaying: true,
      title: "Midnight Walk",
      artist: "Lamp",
      album: "For Lovers",
      trackUrl: "https://open.spotify.com/track/abc123",
      albumArtUrl: "https://i.scdn.co/image/cover123",
    });
    assert.deepEqual(live, {
      status: "Live",
      title: "Midnight Walk",
      artist: "Lamp",
      album: "For Lovers",
      url: "https://open.spotify.com/track/abc123",
      art: "https://i.scdn.co/image/cover123",
    });

    const emptyAlbum = parseTrackPayload({
      isPlaying: false,
      title: "Single Release",
      artist: "Courtyard Artist",
      album: "",
      trackUrl: "https://open.spotify.com/track/single1",
      albumArtUrl: "https://evil.example/art.jpg",
    });
    assert.deepEqual(emptyAlbum, {
      status: "Last played",
      title: "Single Release",
      artist: "Courtyard Artist",
      album: "",
      url: "https://open.spotify.com/track/single1",
      art: sleeve,
    });
  });

  it("rejects malformed payloads and untrusted track URLs", () => {
    const invalidPayloads = [
      null,
      undefined,
      "not-an-object",
      {},
      {
        isPlaying: "yes",
        title: "Track",
        artist: "Artist",
        album: "",
        trackUrl: "https://open.spotify.com/track/1",
      },
      {
        isPlaying: true,
        title: "",
        artist: "Artist",
        album: "",
        trackUrl: "https://open.spotify.com/track/1",
      },
      {
        isPlaying: true,
        title: "   ",
        artist: "Artist",
        album: "",
        trackUrl: "https://open.spotify.com/track/1",
      },
      {
        isPlaying: true,
        title: "Track",
        artist: "",
        album: "",
        trackUrl: "https://open.spotify.com/track/1",
      },
      {
        isPlaying: true,
        title: "Track",
        artist: "Artist",
        album: null,
        trackUrl: "https://open.spotify.com/track/1",
      },
      {
        isPlaying: true,
        title: "Track",
        artist: "Artist",
        album: "",
        trackUrl: "http://open.spotify.com/track/1",
      },
      {
        isPlaying: true,
        title: "Track",
        artist: "Artist",
        album: "",
        trackUrl: "https://open.spotify.com.evil.example/track/1",
      },
      {
        isPlaying: true,
        title: "Track",
        artist: "Artist",
        album: "",
        trackUrl: "https://open.spotify.com@evil.example/track/1",
      },
      {
        isPlaying: true,
        title: "Track",
        artist: "Artist",
        album: "",
        trackUrl: "javascript:alert(1)",
      },
    ];

    for (const payload of invalidPayloads) {
      assert.throws(() => parseTrackPayload(payload), PollError);
    }

    const untrustedArt = parseTrackPayload({
      isPlaying: true,
      title: "Track",
      artist: "Artist",
      album: "",
      trackUrl: "https://open.spotify.com/track/1",
      albumArtUrl: "https://i.scdn.co.evil.example/image/1",
    });
    assert.equal(untrustedArt?.art, sleeve);
  });
});

describe("world scene pure helpers", () => {
  it("converts client pointer coordinates with rect offsets and rejects non-positive bounds", () => {
    const rect = { left: 120, top: 80, width: 400, height: 200 };
    assert.deepEqual(pointerToNdc(120, 80, rect), { x: -1, y: 1 });
    assert.deepEqual(pointerToNdc(320, 180, rect), { x: 0, y: 0 });
    assert.deepEqual(pointerToNdc(520, 280, rect), { x: 1, y: -1 });
    assert.deepEqual(pointerToNdc(220, 130, rect), { x: -0.5, y: 0.5 });

    assert.equal(pointerToNdc(100, 100, { left: 0, top: 0, width: 0, height: 200 }), null);
    assert.equal(pointerToNdc(100, 100, { left: 0, top: 0, width: 400, height: 0 }), null);
    assert.equal(pointerToNdc(100, 100, { left: 0, top: 0, width: -10, height: 200 }), null);
    assert.equal(pointerToNdc(100, 100, { left: 0, top: 0, width: 400, height: -5 }), null);
  });

  it("sanitizes GLSL define names", () => {
    assert.equal(sanitizeDefineName("Studio"), "STUDIO");
    assert.equal(sanitizeDefineName("Turntable"), "TURNTABLE");
    assert.equal(sanitizeDefineName("Work Desk"), "WORK_DESK");
    assert.equal(sanitizeDefineName("lamp-01.mesh/left"), "LAMP_01_MESH_LEFT");
    assert.equal(sanitizeDefineName("01-prop"), "_01_PROP");
    assert.equal(sanitizeDefineName(""), "");
  });

  it("disposes single materials, material arrays, and nullish values safely", () => {
    let singleDisposed = 0;
    let mapDisposed = 0;
    disposeMaterial({
      map: { dispose: () => { mapDisposed += 1; } },
      dispose: () => { singleDisposed += 1; },
    });
    assert.equal(singleDisposed, 1);
    assert.equal(mapDisposed, 1);

    const collected = new Set();
    const sharedMap = { dispose: () => { mapDisposed += 1; } };
    let arrayDisposed = 0;
    disposeMaterial(
      [
        { map: sharedMap, dispose: () => { arrayDisposed += 1; } },
        { map: sharedMap, dispose: () => { arrayDisposed += 1; } },
        { dispose: () => { arrayDisposed += 1; } },
      ],
      (texture) => collected.add(texture),
    );
    assert.equal(arrayDisposed, 3);
    assert.equal(collected.size, 1);
    assert.equal(collected.has(sharedMap), true);
    assert.equal(mapDisposed, 1);

    assert.doesNotThrow(() => disposeMaterial(null));
    assert.doesNotThrow(() => disposeMaterial(undefined));
    assert.doesNotThrow(() => disposeMaterial([]));
  });

  it("rejects mount immediately when AbortSignal is already aborted", async () => {
    const controller = new AbortController();
    controller.abort(new Error("pre-aborted"));
    await assert.rejects(
      () => mount(null, null, () => {}, controller.signal),
      /pre-aborted/,
    );
  });
});
