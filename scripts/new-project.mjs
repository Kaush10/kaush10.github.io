import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const [slug, title, ...extra] = process.argv.slice(2);
if (!slug || !/^_?[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || extra.length || title?.trim() === "") {
  console.error('Usage: npm run project:new <lowercase-slug> ["Project title"]');
  process.exit(1);
}

const folder = resolve(import.meta.dirname, "../src/content/projects", slug);
try {
  mkdirSync(folder);
} catch (error) {
  if (error.code !== "EEXIST") throw error;
  console.error(`Project folder already exists: ${slug}`);
  process.exit(1);
}

const name = title ?? slug.replace(/^_/, "").split("-").map((word) => word[0].toUpperCase() + word.slice(1)).join(" ");
writeFileSync(join(folder, "index.ts"), `import type { Project } from "..";

export default {
  title: ${JSON.stringify(name)},
  draft: true,
  role: "",
  year: "${new Date().getFullYear()}",
  summary: "",
  links: [],
  specs: { scope: "" },
  frames: [],
} satisfies Project;
`, { flag: "wx" });

console.log(`Created src/content/projects/${slug}/index.ts
1. In src/content/projects/index.ts import a name from "./${slug}" and register it under "${slug}".
2. Run npm run dev and open /projects/${slug}/. Fill the fields and import WebPs for the hero and frames.
3. Remove draft: true to publish, then run npm run build.`);
