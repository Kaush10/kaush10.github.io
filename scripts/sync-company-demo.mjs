import { existsSync, lstatSync } from "node:fs";
import { mkdir, readdir, readFile, realpath, unlink, writeFile } from "node:fs/promises";
import { dirname, relative, resolve, posix } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

import { publicSource } from "./public-demo.mjs";

if (!process.argv[2]) throw Error("Pass the KaushOS source directory as the first argument.");
const source = await realpath(process.argv[2]);
const demo = fileURLToPath(new URL("../public/company-demo/", import.meta.url));
const vendor = resolve(demo, "vendor");
const snapshot = new Map();
const styles = ["ds/kaushos.css", "static/app.css", "static/app-loading.css", "ds/phone.css", "static/company-how.css"];
const modules = ["ds/orb.js", "ds/hairline-ds.js", "static/company-model-controls.js", "static/company-compaction.js"];
const corpIcon = "static/apps/company/icon-192.png";
const filePattern = /(?:\/static\/|\/ds\/)[\w/.-]+\.(?:js|css|woff2|svg|png|webp)(?![\w.-])/g;
const locationProperties = new Set(["pathname", "search", "hash", "href", "origin", "reload", "replace", "assign"]);
const rewriteRoot = (value) => `/company-demo/vendor${value}`;

function fileFor(file) {
  const [area, ...path] = file.split("/");
  const root = area === "ds" ? "design" : area === "static" ? "public" : "";
  if (!root || path.some(part => !/^[\w-][\w.-]*$/.test(part))) return null;
  return resolve(source, root, ...path);
}

async function copy(file) {
  if (snapshot.has(file)) return;
  const origin = fileFor(file);
  if (!origin || !existsSync(origin)) throw Error(`Missing frontend asset ${file}`);
  snapshot.set(file, null);
  if (relative(origin, await realpath(origin))) throw Error(`Linked frontend asset: ${file}`);
  if (file === corpIcon) {
    snapshot.set(file, await readFile(origin));
    return;
  }
  let content = await readFile(origin, "utf8");
  const dependencies = new Set();
  const dependency = value => posix.normalize(posix.join(posix.dirname(file), value));
  if (file.endsWith(".js")) {
    const parsed = ts.createSourceFile(file, content, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
    const edits = [];
    function visit(node) {
      if (ts.isStringLiteral(node)) {
        const parent = node.parent;
        const imported = (ts.isImportDeclaration(parent) || ts.isExportDeclaration(parent)) && parent.moduleSpecifier === node
          || ts.isCallExpression(parent) && parent.expression.kind === ts.SyntaxKind.ImportKeyword;
        if (imported && node.text.startsWith(".")) dependencies.add(dependency(node.text));
        if (imported && /^\/(?:static|ds)\//.test(node.text)) dependencies.add(node.text.slice(1));
      }
      if (ts.isPropertyAccessExpression(node)) {
        const target = node.expression.getText(parsed);
        if ((target === "location" || target === "window.location" || target === "globalThis.location") && locationProperties.has(node.name.text)) {
          edits.push([node.expression.getStart(parsed), node.expression.end, "globalThis.companyDemoLocation"]);
        }
      }
      ts.forEachChild(node, visit);
    }
    visit(parsed);
    for (const [start, end, replacement] of edits.sort((a, b) => b[0] - a[0])) {
      content = content.slice(0, start) + replacement + content.slice(end);
    }
    // Keep only executable frontend code. Source comments reference internal work and documents.
    const port = ts.createSourceFile(file, content, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
    content = ts.createPrinter({ removeComments: true, newLine: ts.NewLineKind.LineFeed }).printFile(port);
  } else {
    content = content.replace(/\/\*[\s\S]*?\*\//g, "");
    for (const [, value] of content.matchAll(/(?:@import\s+(?:url\()?|url\()\s*["']?(\.[\w/.-]+)/g)) {
      dependencies.add(dependency(value));
    }
  }

  // The upstream uses trial font files. The public copy can use a locally installed Matter face.
  if (file === "ds/matter-faces.css") {
    content = content.replace(/src\s*:[^;]+;/g, 'src: local("Matter Regular"), local("Matter");');
  }
  content = content.replace(filePattern, (asset) => {
    const path = fileFor(asset.slice(1));
    // Other KaushOS apps are listed in the shared launcher catalog. Their files are outside Corp.
    if (file !== "static/app-contract.js" && /\.(?:css|js)$/.test(asset) && path && existsSync(path)) dependencies.add(asset.slice(1));
    return rewriteRoot(asset);
  });
  if (file === "static/router.js") {
    const navigation = /(export function navigate[^\n]*\n[\s\S]*?target\.pathname = appPath\(target\.pathname\);)\s*if \(target\.origin[\s\S]*?(?=\n    path = target\.pathname)/;
    if (!navigation.test(content)) throw Error("The KaushOS router changed. Check the demo route boundary before syncing.");
    content = content.replace(navigation, "$1\n    if (target.origin !== globalThis.companyDemoLocation.origin || !globalThis.companyDemoRoute(target.pathname)) return;");
  }
  if (file === "static/app-loading.js") {
    content = content.replace("name: 'KaushOS', icon: '/icon-192.png'", `name: 'Corp', icon: '/company-demo/vendor/${corpIcon}'`);
  }
  if (file === "static/person-avatar.js") {
    content = content.replace("id && p.picture !== false", "id && p.picture === true");
  }
  snapshot.set(file, publicSource(file, content));
  await Promise.all([...dependencies].map(copy));
}

const app = await readFile(resolve(demo, "app.js"), "utf8");
const entries = [...app.matchAll(/['"]\.\/vendor\/([^'"]+\.js)['"]/g)].map(match => match[1]);
await Promise.all([...styles, ...modules, ...entries, corpIcon].map(copy));
// Check the whole destination before replacing any part of the last snapshot.
if (relative(demo, await realpath(demo)) || lstatSync(vendor, { throwIfNoEntry: false })?.isSymbolicLink()) {
  throw Error("Linked demo directory");
}
const existing = existsSync(vendor) ? await readdir(vendor, { recursive: true, withFileTypes: true }) : [];
if (existing.some(file => file.isSymbolicLink())) throw Error("Linked asset in the demo snapshot");
for (const [file, content] of snapshot) {
  const destination = resolve(vendor, file);
  await mkdir(dirname(destination), { recursive: true });
  await writeFile(destination, content);
}
for (const file of existing) {
  if (!file.isFile()) continue;
  const path = resolve(file.parentPath, file.name);
  if (!snapshot.has(relative(vendor, path).replaceAll("\\", "/"))) await unlink(path);
}
console.log(`Synced ${snapshot.size} frontend assets from KaushOS.`);
