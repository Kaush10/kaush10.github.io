// Builds the site and puts /admin/ on admin.kaushrajesh.com, with only the files it loads.
// Games and other public pages stay off that origin. `--stage` stops before the deploy.
import { execFileSync } from "node:child_process";
import { cpSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const out = join(root, "out");
const stage = join(root, "build/site-console");
const run = (command, args, env) => execFileSync(command, args, { cwd: root, stdio: "inherit", env: { ...process.env, ...env } });

run("npm", ["run", "build"], {
  NEXT_PUBLIC_SITE_ADMIN_API_URL: "https://api.kaushrajesh.com",
  NEXT_PUBLIC_SPOTIFY_API_URL: "https://spotify-now-playing.kaushrajesh.workers.dev",
});

rmSync(stage, { recursive: true, force: true });
cpSync(join(root, "workers/site-console/public"), stage, { recursive: true });
const copy = path => cpSync(join(out, path), join(stage, path), { recursive: true });
["admin", "brand/face.webp", "favicon.ico", "icon.png", "apple-icon.png"].forEach(copy);

// Pages name their chunks, and chunks name more chunks and fonts.
const found = new Set();
function follow(file) {
  for (const [name] of readFileSync(join(out, file), "utf8").matchAll(/\b(?:chunks|media)\/[\w.~-]+\.\w+/g)) {
    const path = "_next/static/" + name;
    if (found.has(path)) continue;
    found.add(path);
    copy(path);
    if (/\.(?:js|css)$/.test(path)) follow(path);
  }
}
readdirSync(join(out, "admin")).forEach(file => follow("admin/" + file));
console.log(`Staged /admin/ and ${found.size} files it loads.`);

if (!process.argv.includes("--stage")) {
  run("npx", ["--yes", "wrangler@4", "deploy", "--config", "workers/site-console/wrangler.toml"]);
}
