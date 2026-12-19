import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdirSync, readFileSync, readdirSync, statSync } from "node:fs";
import { extname, isAbsolute, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const types = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".woff2": "font/woff2",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".glb": "model/gltf-binary",
};

const names = ["Overview", "Turntable", "Games", "Work Desk"];

export function resolveStaticPath(outDir, rawUrl) {
  if (typeof outDir !== "string" || !outDir || typeof rawUrl !== "string" || !rawUrl) {
    return null;
  }
  const rawPath = rawUrl.split(/[?#]/, 1)[0];
  if (!rawPath.startsWith("/") || rawPath.startsWith("//")) {
    return null;
  }
  let pathname;
  try {
    pathname = decodeURIComponent(rawPath);
  } catch {
    return null;
  }
  if (pathname.includes("\0") || pathname.includes("\\")) {
    return null;
  }
  const normalizedPath = pathname.endsWith("/") ? `${pathname}index.html` : pathname;
  const relInput = normalizedPath.replace(/^\/+/, "");
  if (/^[a-zA-Z]:/.test(relInput)) {
    return null;
  }
  const rootDir = resolve(outDir);
  const candidate = resolve(rootDir, relInput);
  const rel = relative(rootDir, candidate);
  if (!rel || rel === ".." || rel.startsWith("../") || rel.startsWith("..\\") || isAbsolute(rel)) {
    return null;
  }
  return candidate;
}

export function computeFps(frames, elapsedMs) {
  if (!Number.isFinite(frames) || !Number.isFinite(elapsedMs) || frames <= 0 || elapsedMs <= 0) {
    return 0;
  }
  return Math.round((frames * 1000) / elapsedMs);
}

export async function check(browser, viewport, size, fallback, { url, shots, errors }) {
  const page = await browser.newPage({ viewport });
  try {
    page.on("console", (msg) => {
      if (msg.type() === "error" || /THREE\.WebGL|GL_INVALID|WebGL: |hydrat/i.test(msg.text())) {
        errors.push(msg.text());
        console.error(msg.text());
      }
    });
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("response", (res) => {
      if (res.status() >= 400) errors.push(`${res.status()} ${res.url()}`);
    });
    await page.goto(url);
    const settled = (name) => page.locator(`canvas[data-view="${name}"]`).waitFor({ timeout: 12000 });
    if (fallback) await page.locator(".flat").waitFor();
    else await settled("Overview");
    await page.evaluate(() => document.fonts.ready);
    if (!fallback) {
      const { frames, elapsed } = await page.evaluate(async () => {
        const frame = () => new Promise(requestAnimationFrame);
        await frame();
        const start = await frame();
        let frames = 0,
          elapsed = 0;
        while (elapsed < 1500) {
          elapsed = (await frame()) - start;
          frames++;
        }
        return { frames, elapsed };
      });
      const fps = computeFps(frames, elapsed);
      console.log(size, "Overview, headless Chrome, frames/s", fps);
    }
    for (const name of fallback ? ["Fallback"] : names) {
      if (!fallback) {
        await page.getByRole("button", { name, exact: true }).click();
        await settled(name);
      }
      const file = `world-${size}-${name.toLowerCase().replace(" ", "-")}.png`;
      await page.screenshot({ path: join(shots, file) });
      const overflow = await page.evaluate(() =>
        [...document.querySelectorAll("body, header, article, button, a, .rail")]
          .filter((el) => {
            const box = el.getBoundingClientRect();
            return (
              box.left < 0 ||
              box.right > innerWidth + 1 ||
              el.scrollWidth > el.clientWidth + 1 ||
              (!el.closest(".flat article") && (box.y < 0 || box.bottom > innerHeight + 1))
            );
          })
          .map((el) => el.outerHTML.slice(0, 90)),
      );
      assert.deepEqual(overflow, []);
      assert(
        await page.locator("section").evaluate((el) => el.scrollHeight <= el.clientHeight + 1),
        file + " card clipped",
      );
      if (name === "Games" || fallback) assert(await page.getByText("Zenless Zone Zero").isVisible());
      if (name === "Work Desk" || fallback)
        assert(await page.locator('article a[href="/projects/vinskal/"]').isVisible());
      if (name === "Turntable" || fallback) assert(await page.locator(".track small").isVisible());
      console.log(file);
    }
    if (!fallback) {
      await page.keyboard.press("Escape");
      await settled("Overview");
      if (size === "desktop") {
        // Editable targets and modifier combinations must not trigger station navigation.
        await page.evaluate(() => {
          const input = document.createElement("input");
          input.id = "verify-world-input";
          document.body.append(input);
          input.focus();
        });
        try {
          await page.keyboard.press("ArrowRight");
        } finally {
          await page.evaluate(() => document.getElementById("verify-world-input")?.remove());
        }
        assert.equal(await page.locator("canvas").getAttribute("data-view"), "Overview");
        await page.keyboard.press("Shift+ArrowRight");
        assert.equal(await page.locator("canvas").getAttribute("data-view"), "Overview");

        // Coalesced pointermove updates hover cursor on animation frame without errors.
        await page.mouse.move(551, 543);
        await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
        assert.equal(await page.locator("canvas").evaluate((el) => el.style.cursor), "pointer");
        await page.mouse.move(10, 10);
        await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
        assert.equal(await page.locator("canvas").evaluate((el) => el.style.cursor), "");

        // Zero-dimension canvas collapse and restore must not throw or poison WebGL state.
        await page.evaluate(async () => {
          const el = document.querySelector("canvas");
          el.style.width = "0px";
          el.style.height = "0px";
          window.dispatchEvent(new Event("resize"));
          await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
          el.style.width = "";
          el.style.height = "";
          window.dispatchEvent(new Event("resize"));
          await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        });

        // Visibility pause and clean resume without dt spike or stalled RAF loop.
        await page.evaluate(async () => {
          const previousDescriptor = Object.getOwnPropertyDescriptor(document, "hidden");
          Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
          try {
            document.dispatchEvent(new Event("visibilitychange"));
            await new Promise((r) => setTimeout(r, 120));
          } finally {
            if (previousDescriptor) {
              Object.defineProperty(document, "hidden", previousDescriptor);
            } else {
              delete document.hidden;
            }
            document.dispatchEvent(new Event("visibilitychange"));
          }
        });
        await page.keyboard.press("ArrowRight");
        await settled("Turntable");
        await page.keyboard.press("Escape");
        await settled("Overview");
      }
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.keyboard.press("ArrowRight");
      await settled("Turntable");
      if (size === "desktop") {
        for (const [name, x, y] of [
          ["Games", 314, 487],
          ["Turntable", 551, 543],
          ["Work Desk", 891, 590],
        ]) {
          await page.keyboard.press("Escape");
          await settled("Overview");
          await page.mouse.click(x, y);
          await settled(name);
        }
        console.log("Three raycast targets, Escape, visibility resume, 0x0 guard, and reduced motion passed");
      }
      const metrics = await page.evaluate(() => {
        const all = [...performance.getEntriesByType("resource"), ...performance.getEntriesByType("navigation")];
        return {
          total: all.reduce((n, e) => n + e.transferSize, 0),
          assets: all
            .filter((e) => e.entryType === "resource" && new URL(e.name).pathname.startsWith("/world/"))
            .map((e) => [new URL(e.name).pathname, e.transferSize]),
        };
      });
      console.log(size, metrics);
      assert(metrics.assets.some(([file, bytes]) => file.endsWith(".glb") && bytes > 0));
      assert(metrics.total < 8_000_000);
    }
  } finally {
    await page.close();
  }
}

async function main() {
  const { chromium } = await import("playwright-core");
  const root = resolve(import.meta.dirname, "..");
  const out = join(root, "out");
  const shots = join(root, ".verify-shots");
  mkdirSync(shots, { recursive: true });
  const read = (file) => readFileSync(file, "utf8");
  const chunks = join(out, "_next/static/chunks");
  const world = readdirSync(chunks).filter(
    (name) =>
      name.endsWith(".js") && /courtyard\.glb|Opening the studio|\/world\/dusk\.svg/.test(read(join(chunks, name))),
  );
  assert(world.length >= 2);
  console.log(
    "World chunks",
    world.map((name) => [name, statSync(join(chunks, name)).size]),
  );
  for (const [route, entry] of Object.entries({
    "/": "(horizon)",
    "/about/": "(classic)/about",
    "/projects/": "(paper)/projects",
    "/links/": "(paper)/links",
  })) {
    const html = read(join(out, route, "index.html"));
    const manifest = read(join(root, ".next/server/app", entry, "page_client-reference-manifest.js"));
    const scripts = [...html.matchAll(/src="(\/_next\/static\/chunks\/[^"]+\.js)"/g)].map((match) => match[1]);
    assert(scripts.length);
    const initial = html + manifest + scripts.map((file) => read(join(out, file))).join("");
    assert(
      !world.some((file) => initial.includes(file)) &&
        !/components\/world\/|courtyard\.glb|\/world\/dusk\.svg/.test(initial),
      route,
    );
    console.log(route, scripts.length, "initial scripts and route manifest clean");
  }

  const server = createServer((req, res) => {
    const file = resolveStaticPath(out, req.url ?? "");
    if (!file) {
      res.writeHead(400).end();
      return;
    }
    try {
      const bytes = readFileSync(file);
      res.writeHead(200, { "Content-Type": types[extname(file)] ?? "application/octet-stream" }).end(bytes);
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const url = `http://127.0.0.1:${server.address().port}/world/`;
  const errors = [];
  const chrome = process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" };

  try {
    for (const fallback of [false, true]) {
      const browser = await chromium.launch({
        ...chrome,
        args: fallback ? ["--disable-3d-apis"] : ["--use-angle=default", "--ignore-gpu-blocklist"],
      });
      try {
        await check(browser, { width: 1440, height: 900 }, "desktop", fallback, { url, shots, errors });
        await check(browser, { width: 390, height: 844 }, "mobile", fallback, { url, shots, errors });
      } finally {
        await browser.close();
      }
    }
    assert.deepEqual(errors, []);
    console.log("World passed. Zero console, page, hydration, HTTP or WebGL errors.");
  } finally {
    server.close();
  }
}

function isMainModule(metaUrl) {
  if (!process.argv[1]) return false;
  const entryPath = resolve(process.argv[1]);
  const modulePath = resolve(fileURLToPath(metaUrl));
  return process.platform === "win32"
    ? entryPath.toLowerCase() === modulePath.toLowerCase()
    : entryPath === modulePath;
}

if (isMainModule(import.meta.url)) {
  await main();
}
