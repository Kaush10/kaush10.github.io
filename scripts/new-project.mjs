import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const SLUG_PATTERN = /^_?[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const USAGE = 'Usage: npm run project:new <lowercase-slug> ["Project title"]';
export const DEFAULT_PROJECTS_DIR = resolve(import.meta.dirname, "../src/content/projects");

export function formatTitleFromSlug(slug) {
  return slug
    .replace(/^_/, "")
    .split("-")
    .map((word) => word[0].toUpperCase() + word.slice(1))
    .join(" ");
}

export function parseNewProjectArgs(argv) {
  const [slug, title, ...extra] = argv;
  if (!slug || !SLUG_PATTERN.test(slug) || extra.length || title?.trim() === "") {
    const error = new Error(USAGE);
    error.code = "EUSAGE";
    throw error;
  }
  return {
    slug,
    name: title ?? formatTitleFromSlug(slug),
  };
}

export function buildProjectIndexSource(name, year = new Date().getFullYear()) {
  return `import type { Project } from "..";

export default {
  title: ${JSON.stringify(name)},
  draft: true,
  category: "Products",
  stageTone: "light",
  role: "",
  year: "${year}",
  summary: "",
  links: [],
  specs: { scope: "" },
  frames: [],
} satisfies Project;
`;
}

export function createProjectScaffold({
  slug,
  title,
  projectsDir = DEFAULT_PROJECTS_DIR,
  year = new Date().getFullYear(),
  fsOps,
}) {
  const {
    mkdirSync: mkdir = mkdirSync,
    writeFileSync: writeFile = writeFileSync,
    rmSync: rm = rmSync,
  } = fsOps ?? {};

  const { slug: validSlug, name } = parseNewProjectArgs(title === undefined ? [slug] : [slug, title]);
  const root = resolve(projectsDir);
  const folder = resolve(root, validSlug);
  if (dirname(folder) !== root) {
    const error = new Error(USAGE);
    error.code = "EUSAGE";
    throw error;
  }

  try {
    mkdir(folder);
  } catch (error) {
    if (error?.code === "EEXIST") {
      const existsError = new Error(`Project folder already exists: ${validSlug}`);
      existsError.code = "EEXIST";
      throw existsError;
    }
    throw error;
  }

  const indexPath = join(folder, "index.ts");
  try {
    writeFile(indexPath, buildProjectIndexSource(name, year), { flag: "wx" });
  } catch (error) {
    try {
      rm(folder, { recursive: true, force: true });
    } catch {
      // Preserve the original write error if rollback cleanup also fails.
    }
    throw error;
  }

  return { slug: validSlug, name, folder, indexPath };
}

export function runNewProjectCli(
  argv = process.argv.slice(2),
  { projectsDir = DEFAULT_PROJECTS_DIR, log = console.log, errorLog = console.error, fsOps } = {},
) {
  let parsed;
  try {
    parsed = parseNewProjectArgs(argv);
  } catch (error) {
    errorLog(error.message);
    return 1;
  }

  try {
    const { slug } = createProjectScaffold({
      slug: parsed.slug,
      title: argv[1],
      projectsDir,
      fsOps,
    });
    log(`Created src/content/projects/${slug}/index.ts
1. In src/content/projects/index.ts import a name from "./${slug}" and register it under "${slug}".
2. Run npm run dev and open /work/${slug}/. Fill the fields and import WebPs for the hero and frames.
   Every picture is a full, prepared screenshot of the app or device viewport. Never crop to a sliver to hide something.
3. Draw scripts/prints/${slug}.svg, add it to scripts/render-prints.mjs and render public/prints/${slug}.webp.
   The home page shows this print at rest and plays the stage on hover or focus.
4. Make the /work/ stage in public/stages/. docs/showcase-assets.md has the steps.
5. Remove draft: true to publish, then run npm run build and npm test. A project without both a print and a stage fails.`);
    return 0;
  } catch (error) {
    if (error?.code === "EEXIST" || error?.code === "EUSAGE") {
      errorLog(error.message);
      return 1;
    }
    throw error;
  }
}

function isEntrypoint(metaUrl, argv1 = process.argv[1]) {
  if (!argv1) return false;
  const selfPath = resolve(fileURLToPath(metaUrl));
  const invokedPath = resolve(argv1);
  return process.platform === "win32"
    ? selfPath.toLowerCase() === invokedPath.toLowerCase()
    : selfPath === invokedPath;
}

if (isEntrypoint(import.meta.url)) {
  const exitCode = runNewProjectCli();
  if (exitCode !== 0) process.exit(exitCode);
}
