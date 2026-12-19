// Saves the hero's published Unicorn Studio scene into public/, so the site
// serves its own copy instead of fetching it from Unicorn on every visit.
// Run after republishing the scene in Unicorn Studio:  npm run scene:pull
import { randomUUID } from "node:crypto";
import { rename, rm, writeFile } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const PROJECT_ID = "P9NQwwDyqpdo8M1mJg53";
export const DEFAULT_TIMEOUT_MS = 15_000;
export const DEFAULT_OUTPUT_PATH = fileURLToPath(new URL("../public/hero-scene.json", import.meta.url));

export function buildSceneUrl(projectId = PROJECT_ID, now = Date.now()) {
  return `https://storage.googleapis.com/unicornstudio-production/embeds/${projectId}?v=${now}`;
}

export function validateHeroScene(scene) {
  if (!scene || typeof scene !== "object" || Array.isArray(scene)) {
    throw new Error("Invalid scene payload: expected a JSON object.");
  }
  if (scene.options?.freePlan) {
    throw new Error("This publish is from the free plan, so it carries the watermark. Not saving it.");
  }
  if (!Array.isArray(scene.layers) || scene.layers.length === 0) {
    throw new Error("Invalid scene payload: expected a non-empty layers array.");
  }
  return scene;
}

export async function writeFileAtomic(targetPath, contents, fsOps) {
  const {
    writeFile: write = writeFile,
    rename: move = rename,
    rm: remove = rm,
  } = fsOps ?? {};
  const resolvedTarget = resolve(targetPath);
  const tempPath = join(
    dirname(resolvedTarget),
    `.${basename(resolvedTarget)}.${process.pid}.${randomUUID()}.tmp`,
  );
  try {
    await write(tempPath, contents, "utf8");
    await move(tempPath, resolvedTarget);
  } catch (error) {
    await remove(tempPath, { force: true }).catch(() => {});
    throw error;
  }
}

export async function pullHeroScene({
  projectId = PROJECT_ID,
  outputPath = DEFAULT_OUTPUT_PATH,
  fetchImpl = globalThis.fetch,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  now = Date.now(),
  log = console.log,
  fsOps,
} = {}) {
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    throw new RangeError(`Invalid timeoutMs: ${timeoutMs}`);
  }
  const url = buildSceneUrl(projectId, now);
  let response;
  try {
    response = await fetchImpl(url, { signal: AbortSignal.timeout(timeoutMs) });
  } catch (error) {
    if (error?.name === "TimeoutError" || error?.name === "AbortError") {
      throw new Error(`Timed out fetching the scene after ${timeoutMs}ms.`, { cause: error });
    }
    throw error;
  }
  if (!response.ok) {
    throw new Error(`Couldn't fetch the scene: ${response.status}`);
  }

  let scene;
  try {
    scene = await response.json();
  } catch (error) {
    throw new Error("Couldn't parse scene JSON.", { cause: error });
  }

  validateHeroScene(scene);
  await writeFileAtomic(outputPath, JSON.stringify(scene), fsOps);
  const lastModified = response.headers?.get?.("last-modified") ?? null;
  log(`Saved ${scene.options?.name ?? projectId} (last published ${lastModified}).`);
  return { scene, outputPath: resolve(outputPath), lastModified };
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
  await pullHeroScene();
}
