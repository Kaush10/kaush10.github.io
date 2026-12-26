// The Console's Switch, from its own source and stylesheet, under a real pointer and keyboard.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { after, before, test } from "node:test";
import ts from "typescript";
import { launchChrome } from "../scripts/launch-chrome.mjs";

const require = createRequire(import.meta.url);
const source = file => readFileSync(new URL("../src/components/console/" + file, import.meta.url), "utf8");
const production = (id, file) => readFileSync(require.resolve(id + "/package.json").replace("package.json", "cjs/" + file), "utf8");
const modules = {
  react: production("react", "react.production.js"),
  "react/jsx-runtime": production("react", "react-jsx-runtime.production.js"),
  scheduler: production("scheduler", "scheduler.production.js"),
  "react-dom": production("react-dom", "react-dom.production.js"),
  "react-dom/client": production("react-dom", "react-dom-client.production.js"),
  "./console.module.css": "exports.default = new Proxy({}, { get: (_, name) => name });",
  ui: ts.transpileModule(source("ui.tsx"), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  }).outputText,
};
const states = {
  Off: { checked: false }, On: { checked: true },
  "Disabled off": { checked: false, disabled: true }, "Disabled on": { checked: true, disabled: true },
  "Read only off": { checked: false, readOnly: true }, "Read only on": { checked: true, readOnly: true },
};

let browser;
before(async () => { browser = await launchChrome(); });
after(() => browser?.close());

async function open(t, options) {
  const page = await browser.newPage(options);
  page.setDefaultTimeout(5000);
  t.after(() => page.close());
  await page.setContent(`<style>${source("console.module.css")} #root { display: grid; gap: 40px; padding: 40px; }</style><div id="root" class="scope"></div>`);
  await page.evaluate(({ modules, states }) => {
    const loaded = {};
    function load(id) {
      if (!loaded[id]) new Function("exports", "require", modules[id])(loaded[id] = {}, load);
      return loaded[id];
    }
    const { createElement } = load("react");
    window.pressed = [];
    load("react-dom/client").createRoot(document.getElementById("root")).render(Object.entries(states).map(([label, props]) =>
      createElement(load("ui").Switch, { key: label, label, ...props, onChange: () => window.pressed.push(label) })));
  }, { modules, states });
  await page.getByRole("switch").last().waitFor();
  return page;
}

test("each state is drawn as designed", async t => {
  const page = await open(t);
  const drawn = await page.getByRole("switch").evaluateAll(all => Object.fromEntries(all.map(el => {
    const track = getComputedStyle(el);
    const thumb = getComputedStyle(el, "::before");
    return [el.getAttribute("aria-label"), [track.backgroundColor, track.borderColor, thumb.backgroundColor,
      new DOMMatrix(thumb.transform === "none" ? "" : thumb.transform).e, track.opacity]];
  })));
  assert.deepEqual(drawn, {
    Off: ["rgb(17, 17, 19)", "rgba(255, 255, 255, 0.22)", "rgb(161, 161, 161)", 0, "1"],
    On: ["rgb(255, 255, 255)", "rgb(255, 255, 255)", "rgb(0, 0, 0)", 16, "1"],
    "Disabled off": ["rgb(17, 17, 19)", "rgba(255, 255, 255, 0.22)", "rgb(161, 161, 161)", 0, "0.4"],
    "Disabled on": ["rgb(255, 255, 255)", "rgb(255, 255, 255)", "rgb(0, 0, 0)", 16, "0.4"],
    "Read only off": ["rgba(0, 0, 0, 0)", "rgba(255, 255, 255, 0.1)", "rgb(125, 125, 125)", 0, "1"],
    "Read only on": ["rgba(0, 0, 0, 0)", "rgba(255, 255, 255, 0.1)", "rgb(125, 125, 125)", 16, "1"],
  });
});

test("a press changes only a switch that can be changed", async t => {
  const page = await open(t);
  for (const label of Object.keys(states)) {
    const { x, y, width, height } = await page.getByRole("switch", { name: label, exact: true }).boundingBox();
    // The first press lands above the track, 21px from its middle.
    await page.mouse.click(x + width / 2, y + height / 2 - 21);
    await page.mouse.click(x + width / 2, y + height / 2 - 23);
  }
  assert.deepEqual(await page.evaluate(() => window.pressed), ["Off", "On"]);
});

test("the keyboard reaches a read-only switch, can't change it, and skips a disabled one", async t => {
  const page = await open(t);
  const reached = [];
  for (let i = 0; i < 4; i++) {
    await page.keyboard.press("Tab");
    reached.push(await page.evaluate(() => document.activeElement.getAttribute("aria-label")));
    await page.keyboard.press("Space");
  }
  assert.deepEqual(reached, ["Off", "On", "Read only off", "Read only on"]);
  assert.deepEqual(await page.evaluate(() => window.pressed), ["Off", "On"]);
  assert.equal(await page.getByRole("switch", { disabled: true }).count(), 2);
  assert.match(await page.locator("#root").ariaSnapshot(), /switch "Disabled on" \[checked\] \[disabled\]/);
  assert.deepEqual(await page.locator("[aria-readonly=true]").evaluateAll(all => all.map(el => el.ariaLabel)), ["Read only off", "Read only on"]);
});

test("the thumb slides on the Console's curve, and doesn't slide under reduced motion", async t => {
  const motion = page => page.getByRole("switch").first().evaluate(el => {
    const { transitionProperty, transitionTimingFunction } = getComputedStyle(el, "::before");
    return [transitionProperty, transitionTimingFunction.startsWith("cubic-bezier(0.23, 1, 0.32, 1)")];
  });
  assert.deepEqual(await motion(await open(t)), ["transform, background", true]);
  assert.equal((await motion(await open(t, { reducedMotion: "reduce" })))[0].includes("transform"), false);
});
