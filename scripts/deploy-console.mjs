// Build the Console alone on its own origin. --stage stops before deployment.
import { execSync } from "node:child_process";
import fs from "node:fs";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const root = resolve(import.meta.dirname, "..");

export function stageConsole(project) {
  const out = join(fs.realpathSync(project), "out");
  const build = join(project, "build");
  const stage = join(build, "site-console");
  fs.mkdirSync(build, { recursive: true });
  if (fs.lstatSync(build).isSymbolicLink()) throw new Error("Invalid build directory");
  const work = fs.mkdtempSync(join(build, ".console-"));
  const next = join(work, "next");
  const previous = join(work, "previous");
  const found = new Set();

  // Only copy regular files from the export, never links or unrelated pages.
  function copy(file) {
    const source = join(out, file);
    if (fs.realpathSync(source) !== source || !fs.statSync(source).isFile()) throw new Error("Invalid asset: " + file);
    const target = join(next, file);
    fs.mkdirSync(dirname(target), { recursive: true });
    fs.copyFileSync(source, target);
    if (!/\.(?:html|txt|js|css)$/.test(file)) return;
    for (const [name] of fs.readFileSync(target, "utf8").matchAll(/\b(?:chunks|media)\/(?:[\w.%~[\]()-]+\/)*[\w.%~[\]()-]+\.\w+/g)) {
      const parts = name.split("/").map(decodeURIComponent);
      if (parts.some(part => part === ".." || /[\\/:\0]/.test(part))) throw new Error("Invalid asset: " + name);
      const path = "_next/static/" + parts.join("/");
      if (found.has(path)) continue;
      found.add(path);
      copy(path);
    }
  }

  try {
    fs.mkdirSync(next);
    for (const file of ["_headers", "_redirects"]) {
      fs.copyFileSync(join(project, "workers/site-console/public", file), join(next, file));
    }
    ["admin/index.html", "brand/face.webp", "favicon.ico", "icon.png", "apple-icon.png"].forEach(copy);
    for (const file of fs.readdirSync(join(out, "admin"), { recursive: true })) {
      if (file.endsWith(".txt")) copy(join("admin", file));
    }

    // A nonempty directory cannot be replaced by a single portable rename.
    if (fs.existsSync(stage)) fs.renameSync(stage, previous);
    try {
      fs.renameSync(next, stage);
    } catch (error) {
      if (fs.existsSync(previous)) fs.renameSync(previous, stage);
      throw error;
    }
    fs.rmSync(previous, { recursive: true, force: true });
    return found.size;
  } finally {
    // Preserve the backup if restoring it failed.
    if (!fs.existsSync(previous)) fs.rmSync(work, { recursive: true, force: true });
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const args = process.argv.slice(2);
  if (args.length && (args.length !== 1 || args[0] !== "--stage")) throw new Error("Usage: node scripts/deploy-console.mjs [--stage]");
  const options = { cwd: root, stdio: "inherit", windowsHide: true };
  execSync("npm run build", { ...options, env: {
    ...process.env,
    NEXT_PUBLIC_SITE_ADMIN_API_URL: "https://api.kaushrajesh.com",
    NEXT_PUBLIC_SPOTIFY_API_URL: "https://spotify-now-playing.kaushrajesh.workers.dev",
  } });
  console.log("Staged /admin/ and " + stageConsole(root) + " files it loads.");
  if (!args.length) execSync("npx --yes wrangler@4 deploy --config workers/site-console/wrangler.toml", options);
}
