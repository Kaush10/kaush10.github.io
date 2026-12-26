// Module hooks that let plain Node import the site's TypeScript, JSON and `@/` paths.
//   register("./world/ts-loader.mjs", import.meta.url)
import { existsSync, readFileSync } from "node:fs";
import { extname, resolve as resolvePath } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";

const src = resolvePath(import.meta.dirname, "../../src");

const resolveSource = (base) =>
  ["", ".ts", ".tsx", ".json", "/index.ts", "/index.tsx"]
    .map((suffix) => base + suffix)
    .find((file) => existsSync(file) && /\.(tsx?|mjs|json)$/.test(file));

export async function resolve(specifier, context, nextResolve) {
  let base = null;
  if (specifier.startsWith("@/")) base = resolvePath(src, specifier.slice(2));
  else if (/^\.\.?\//.test(specifier) && context.parentURL?.startsWith("file:")) {
    base = resolvePath(fileURLToPath(context.parentURL), "..", specifier);
  }
  const file = base && resolveSource(base);
  return file ? { url: pathToFileURL(file).href, shortCircuit: true } : nextResolve(specifier, context);
}

export async function load(url, context, nextLoad) {
  if (!url.startsWith("file:")) return nextLoad(url, context);
  const file = fileURLToPath(url);
  const kind = extname(file);
  if (kind === ".json" && !file.includes("node_modules")) {
    return { format: "module", source: `export default ${readFileSync(file, "utf8")};`, shortCircuit: true };
  }
  // Class names don't matter to a test.
  if (kind === ".css") return { format: "module", source: "export default {};", shortCircuit: true };
  if (kind !== ".ts" && kind !== ".tsx") return nextLoad(url, context);
  const { outputText } = ts.transpileModule(readFileSync(file, "utf8"), {
    fileName: file,
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  });
  return { format: "module", source: outputText, shortCircuit: true };
}
