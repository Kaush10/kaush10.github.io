import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export async function withRenderFolder(prefix, render) {
  const folder = mkdtempSync(join(tmpdir(), prefix));
  const remove = () => rmSync(folder, { recursive: true, force: true, maxRetries: 10 });
  // Playwright exits directly after closing its browsers on Ctrl+C.
  process.once("exit", remove);
  try {
    await render(folder);
  } finally {
    process.off("exit", remove);
    remove();
  }
}
