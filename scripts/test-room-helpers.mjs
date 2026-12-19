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

const { createElement } = await import("react");
const { renderToStaticMarkup } = await import("react-dom/server");
const { lightAt } = await import("../src/components/room/timeline-motion.tsx");
const { frameRailOpacity } = await import("../src/components/room/PageFrame.tsx");
const { ThemeToggle } = await import("../src/components/room/ThemeToggle.tsx");
const { MorphLink, isExternalHref } = await import("../src/components/room/MorphLink.tsx");

describe("timeline-motion lightAt", () => {
  it("computes endpoints and midpoint with valid CSS rgb/glow strings", () => {
    const top = lightAt(0);
    assert.equal(top.color, "rgb(255 255 255)");
    assert.equal(
      top.glow,
      "0 0 18.0px 4.0px rgb(255 255 255 / calc(0.450 * var(--glow, 1)))",
    );

    const end = lightAt(1);
    assert.equal(end.color, "rgb(92 92 98)");
    assert.equal(
      end.glow,
      "0 0 6.0px 1.0px rgb(255 255 255 / calc(0.070 * var(--glow, 1)))",
    );

    const mid = lightAt(0.5);
    assert.equal(mid.color, "rgb(174 174 177)");
    assert.equal(
      mid.glow,
      "0 0 12.0px 2.5px rgb(255 255 255 / calc(0.260 * var(--glow, 1)))",
    );
  });

  it("clamps out-of-range finite fractions to [0, 1]", () => {
    assert.deepEqual(lightAt(-0.5), lightAt(0));
    assert.deepEqual(lightAt(-100), lightAt(0));
    assert.deepEqual(lightAt(1.5), lightAt(1));
    assert.deepEqual(lightAt(999), lightAt(1));
  });

  it("sanitizes NaN and +/-Infinity without emitting NaN in CSS", () => {
    for (const invalid of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      const result = lightAt(invalid);
      assert.deepEqual(result, lightAt(0));
      assert.equal(result.color.includes("NaN"), false);
      assert.equal(result.glow.includes("NaN"), false);
    }
  });
});

describe("PageFrame frameRailOpacity", () => {
  it("returns 0 when viewport height is zero, negative, or non-finite", () => {
    assert.equal(frameRailOpacity(0, 0), 0);
    assert.equal(frameRailOpacity(500, 0), 0);
    assert.equal(frameRailOpacity(500, -100), 0);
    assert.equal(frameRailOpacity(500, Number.NaN), 0);
    assert.equal(frameRailOpacity(500, Number.POSITIVE_INFINITY), 0);
    assert.equal(frameRailOpacity(500, Number.NEGATIVE_INFINITY), 0);
    assert.equal(frameRailOpacity(Number.NaN, 800), 0);
    assert.equal(frameRailOpacity(Number.POSITIVE_INFINITY, 800), 0);
  });

  it("fades rails linearly between 0.45*vh and 0.90*vh and clamps to [0, 1]", () => {
    assert.equal(frameRailOpacity(0, 1000), 0);
    assert.equal(frameRailOpacity(450, 1000), 0);
    assert.equal(frameRailOpacity(675, 1000), 0.5);
    assert.equal(frameRailOpacity(900, 1000), 1);
    assert.equal(frameRailOpacity(2000, 1000), 1);
    assert.equal(frameRailOpacity(-200, 1000), 0);
  });
});

describe("MorphLink isExternalHref and link attributes", () => {
  it("identifies only http/https URLs as external", () => {
    assert.equal(isExternalHref("https://illinois.edu"), true);
    assert.equal(isExternalHref("http://example.com/path"), true);
    assert.equal(isExternalHref("HTTPS://EXAMPLE.COM"), true);
    assert.equal(isExternalHref("  https://vinskal.com  "), true);

    assert.equal(isExternalHref("#enterprise"), false);
    assert.equal(isExternalHref("#"), false);
    assert.equal(isExternalHref("/about/"), false);
    assert.equal(isExternalHref("/projects/seoulwalk"), false);
    assert.equal(isExternalHref("mailto:hello@example.com"), false);
    assert.equal(isExternalHref("tel:+15551234567"), false);
    assert.equal(isExternalHref("relative/path"), false);
    assert.equal(isExternalHref(""), false);
  });

  it("renders target=_blank and rel=noopener noreferrer only for external links", () => {
    const extHtml = renderToStaticMarkup(
      createElement(MorphLink, { href: "https://illinois.edu", glyph: "G" }, "UIUC"),
    );
    assert.match(extHtml, /target="_blank"/);
    assert.match(extHtml, /rel="noopener noreferrer"/);

    for (const internalHref of ["#enterprise", "/about/", "/projects/demo", "mailto:hi@example.com"]) {
      const html = renderToStaticMarkup(
        createElement(MorphLink, { href: internalHref, glyph: "G" }, "Link"),
      );
      assert.doesNotMatch(html, /target=/);
      assert.doesNotMatch(html, /rel=/);
    }
  });
});

describe("ThemeToggle and room hardening guards", () => {
  it("renders aria-pressed on ThemeToggle button", () => {
    const html = renderToStaticMarkup(createElement(ThemeToggle));
    assert.match(html, /aria-pressed="false"/);
    assert.match(html, /aria-label="Switch to light mode"/);
  });

  it("reconciles theme-color on mount and subscribes to cross-tab storage events", () => {
    const source = readFileSync(resolve(repoRoot, "src/components/room/ThemeToggle.tsx"), "utf8");
    assert.match(source, /window\.addEventListener\("storage"/);
    assert.match(source, /window\.removeEventListener\("storage"/);
    assert.match(source, /useEffect\(\(\) => \{\s*syncThemeColor\(theme\)/);
    assert.match(source, /aria-pressed=\{theme === "light"\}/);
  });

  it("hoists matchMedia subscribers and guards ResizeObserver and reduced motion", () => {
    const timelineSource = readFileSync(
      resolve(repoRoot, "src/components/room/timeline-motion.tsx"),
      "utf8",
    );
    assert.match(timelineSource, /function subscribeDesktop\(/);
    assert.match(timelineSource, /typeof ResizeObserver !== "undefined"/);
    assert.match(timelineSource, /observer\?\.observe\(node\)/);
    assert.match(timelineSource, /removeProperty\("--lit"\)/);
    assert.match(timelineSource, /reduceMotion \?/);

    const morphSource = readFileSync(
      resolve(repoRoot, "src/components/room/MorphLink.tsx"),
      "utf8",
    );
    assert.match(morphSource, /\(hover: hover\) and \(pointer: fine\)/);
    assert.match(morphSource, /function subscribeFineHover\(/);
    assert.match(morphSource, /whileHover=\{canHover \? "hover" : undefined\}/);
  });
});
