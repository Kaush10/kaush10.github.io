import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { after, before, test } from "node:test";
import ts from "typescript";
import { launchChrome } from "./launch-chrome.mjs";

const gallerySource = readFileSync(new URL("../src/components/paper/ProjectGallery.tsx", import.meta.url), "utf8");
const inspectorSource = readFileSync(new URL("../src/components/paper/GalleryInspector.tsx", import.meta.url), "utf8");
const transpile = (code, fileName) => ts.transpileModule(code, {
  fileName,
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React },
}).outputText;
const gallery = transpile(gallerySource, "ProjectGallery.tsx");
const inspector = transpile(inspectorSource, "GalleryInspector.tsx");

// Inline the installed CommonJS entry points and their dependencies for the blank page.
const moduleIds = new Map();
const factories = [];
function browserModule(name, from = import.meta.url) {
  const path = createRequire(from).resolve(name);
  if (!moduleIds.has(path)) {
    const id = moduleIds.size;
    moduleIds.set(path, id);
    const code = readFileSync(path, "utf8").replace(/require\(["']([^"']+)["']\)/g,
      (_, dependency) => browserModule(dependency, path));
    factories[id] = `function(module, exports) { ${code}\n}`;
  }
  return `load(${moduleIds.get(path)})`;
}

const react = browserModule("react");
const dom = browserModule("react-dom/client");
const motion = browserModule("motion/react");
const runtime = `
  const process = { env: { NODE_ENV: "production" } };
  const factories = [${factories.join(",\n")}];
  const cache = [];
  function load(id) {
    if (!cache[id]) {
      cache[id] = { exports: {} };
      factories[id](cache[id], cache[id].exports);
    }
    return cache[id].exports;
  }
  const React = ${react};
  const modules = {
    react: React,
    "react-dom": { preload() {} },
    "next/dynamic": { default: () => inspectorMod.default },
    "motion/react": ${motion},
    "next/image": { default: "img" },
    "@/components/Arrow": { Arrow: () => null },
    "./DraftCover": { DraftCover: () => null },
    "./motion": { EASE: "cubic-bezier(0.22, 1, 0.36, 1)", useViewportVideo: () => ({ pause() {}, toggle() {} }) },
  };
  const require = name => modules[name];
`;

let browser;
before(async () => {
  browser = await launchChrome();
});
after(() => browser?.close());

async function openInspector(t, reducedMotion = "reduce") {
  const page = await browser.newPage({ reducedMotion });
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  t.after(async () => {
    await page.close();
    assert.deepEqual(errors, []);
  });
  page.setDefaultTimeout(5000);
  await page.addScriptTag({ content: runtime });
  // Control only the gallery's centering frame. Motion and the browser keep their own clocks.
  await page.addScriptTag({ content: `
    const pending = new Map();
    let id = 0;
    const inspectorMod = {};
    const gallery = {};
    const raf = callback => { pending.set(++id, callback); return id; };
    const caf = key => pending.delete(key);
    (function(exports, requestAnimationFrame, cancelAnimationFrame) {
      ${inspector}
    })(inspectorMod, raf, caf);
    (function(exports, requestAnimationFrame, cancelAnimationFrame) {
      ${gallery}
    })(gallery, raf, caf);
    const root = ${dom}.createRoot(document.body);
    root.render(React.createElement(gallery.ProjectGallery, {
      title: "Example", hero: { image: { src: "" }, alt: "First" },
      frames: [{ image: { src: "" }, alt: "Second", heading: "Details", caption: "Details", paragraphs: [] }]
    }));
  ` });
  const trigger = page.getByRole("button", { name: /Inspect .* screen 1/ });
  await trigger.press("Enter");
  const dialog = page.getByRole("dialog");
  const view = dialog.locator(".inspector-view");
  const toggle = dialog.getByRole("button", { name: /^(1:1|Fit)$/ });
  await view.evaluate(el => {
    // Flush the initial reading-line update before counting zoom frames.
    for (const callback of pending.values()) callback();
    pending.clear();
    Object.defineProperties(el, {
      clientWidth: { value: 400 }, clientHeight: { value: 240 },
      scrollWidth: { value: 910 }, scrollHeight: { value: 590 },
      scrollLeft: { value: 0, writable: true }, scrollTop: { value: 0, writable: true },
    });
    // Deliberately do not clamp here so overshoots fail the assertions.
    el.scrollTo = (left, top) => {
      const options = typeof left === "number" ? { left, top } : left;
      el.scrollLeft = options.left;
      el.scrollTop = options.top;
      el.behavior = options.behavior;
    };
  });
  return { page, trigger, dialog, view, toggle };
}

const focused = locator => locator.evaluate(el => el === document.activeElement);
const position = view => view.evaluate(el => [el.scrollLeft, el.scrollTop]);
const pendingFrames = page => page.evaluate(() => pending.size);

async function center(page) {
  assert.equal(await pendingFrames(page), 1);
  await page.evaluate(() => {
    for (const callback of pending.values()) callback();
    pending.clear();
  });
}

test("1:1 centers and pans to all four edges without switching, then Tab reaches Fit", async t => {
  const { page, dialog, view, toggle } = await openInspector(t);
  await toggle.press("Enter");
  await center(page);
  assert.ok(await focused(dialog.getByRole("region", { name: /arrow keys/i })));
  assert.equal(await view.getAttribute("tabindex"), "0");
  assert.deepEqual(await position(view), [255, 175]);
  for (const [key, expected] of [
    ["ArrowLeft", [0, 175]], ["ArrowDown", [0, 350]],
    ["ArrowRight", [510, 350]], ["ArrowUp", [510, 0]],
  ]) {
    for (let i = 0; i < 8; i++) await page.keyboard.press(key);
    assert.deepEqual(await position(view), expected);
    assert.equal(await view.locator("img").getAttribute("alt"), "First");
    assert.ok(await focused(view));
  }
  assert.equal(await view.evaluate(el => el.behavior), "instant");
  await page.keyboard.press("Tab");
  assert.ok(await focused(toggle));
  assert.equal(await toggle.textContent(), "Fit");
  await page.keyboard.press("Enter");
  assert.ok(await focused(toggle));
  assert.equal(await toggle.textContent(), "1:1");
  assert.equal(await view.getAttribute("tabindex"), null);
  assert.equal(await dialog.getByRole("region").count(), 0);
});

test("modified and handled arrows pass through on the viewport and controls", async t => {
  const { page, view, toggle } = await openInspector(t, "no-preference");
  await toggle.press("Enter");
  await center(page);
  await page.keyboard.press("ArrowRight");
  assert.equal(await view.evaluate(el => el.behavior), "smooth");
  const start = await position(view);
  assert.ok(start[0] > 255 && start[0] < 510);
  assert.equal(start[1], 175);
  for (const target of [view, toggle]) {
    await target.focus();
    for (const modifier of ["altKey", "ctrlKey", "metaKey", "shiftKey", "defaultPrevented"]) {
      for (const key of ["ArrowRight", "ArrowLeft", "ArrowDown", "ArrowUp"]) {
        const prevented = await target.evaluate((el, { key, modifier }) => {
          const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, [modifier]: true });
          if (modifier === "defaultPrevented") event.preventDefault();
          el.dispatchEvent(event);
          return event.defaultPrevented;
        }, { key, modifier });
        assert.equal(prevented, modifier === "defaultPrevented", `${modifier} ${key}`);
        assert.deepEqual(await position(view), start);
        assert.equal(await view.locator("img").getAttribute("alt"), "First");
      }
    }
  }
});

test("controls retain screen shortcuts and Previous, Next and Escape stay reachable", async t => {
  const { page, dialog, view, toggle, trigger } = await openInspector(t);
  await toggle.press("Enter");
  assert.equal(await pendingFrames(page), 1);
  await page.keyboard.press("Tab");
  await page.keyboard.press("ArrowRight");
  assert.equal(await pendingFrames(page), 0);
  assert.equal(await view.locator("img").getAttribute("alt"), "Second");
  assert.equal(await toggle.textContent(), "1:1");
  await page.keyboard.press("ArrowLeft");
  assert.equal(await view.locator("img").getAttribute("alt"), "First");
  for (const [name, alt] of [["Previous screen", "Second"], ["Next screen", "First"]]) {
    await page.keyboard.press("Tab");
    assert.ok(await focused(dialog.getByRole("button", { name })));
    await page.keyboard.press("Enter");
    assert.equal(await view.locator("img").getAttribute("alt"), alt);
  }
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
  assert.ok(await focused(trigger));
});

test("Fit, Escape and unmount cancel pending centering frames", async t => {
  const { page, dialog, toggle, trigger } = await openInspector(t);
  await toggle.press("Enter");
  assert.equal(await pendingFrames(page), 1);
  await toggle.press("Enter");
  assert.equal(await pendingFrames(page), 0);
  await toggle.press("Enter");
  assert.equal(await pendingFrames(page), 1);
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
  assert.equal(await pendingFrames(page), 0);
  assert.ok(await focused(trigger));
  await trigger.press("Enter");
  await toggle.press("Enter");
  assert.equal(await pendingFrames(page), 1);
  await page.evaluate(() => root.unmount());
  assert.equal(await pendingFrames(page), 0);
});
