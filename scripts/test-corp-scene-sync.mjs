import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import ts from "typescript";

const source = readFileSync(new URL("../src/components/paper/CorpStage.tsx", import.meta.url), "utf8");
const { outputText } = ts.transpileModule(source, {
  fileName: "CorpStage.tsx",
  compilerOptions: {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.CommonJS,
    jsx: ts.JsxEmit.React,
    jsxFactory: "element",
  },
});
const mount = new Function("exports", "require", "element", "window", "document", outputText);
const origin = "https://portfolio.invalid";
const route = name => ({ type: "corp-route", path: "/apps/company/" + name });
const frameDocument = (name, loaded = false) => ({
  addEventListener() {},
  readyState: loaded ? "complete" : "loading",
  location: { hash: "#" + encodeURIComponent(route(name).path) },
});

// Render the production handlers with persistent hook slots and a manual clock.
function stage(search, { expanded = true, loaded = false } = {}) {
  const hooks = [], posts = [], effects = [];
  const buttons = new Map(), timers = new Set(), listeners = new Set();
  let cursor, onLoad;
  const frame = {
    contentDocument: frameDocument("now", loaded),
    contentWindow: { postMessage: (data, target) => posts.push({ data, target }) },
    addEventListener(type, fn) { if (type === "load") onLoad = fn; },
    removeEventListener(type, fn) { if (onLoad === fn) onLoad = undefined; },
  };
  const window = {
    location: { origin, search },
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    addEventListener: (type, fn) => { if (type === "message") listeners.add(fn); },
    removeEventListener: (type, fn) => listeners.delete(fn),
    setInterval(fn, ms) {
      assert.equal(ms, 9000);
      timers.add(fn);
      return fn;
    },
    clearInterval: fn => timers.delete(fn),
  };
  const react = {
    useRef: current => hooks[cursor++] ??= { current },
    useState(initial) {
      const slot = cursor++;
      if (!(slot in hooks)) hooks[slot] = initial;
      return [hooks[slot], value => { hooks[slot] = value; }];
    },
    useEffect(run, deps) {
      const slot = cursor++;
      const previous = hooks[slot];
      if (previous && deps.every((value, i) => Object.is(value, previous.deps[i]))) return;
      effects.push(() => {
        previous?.cleanup?.();
        hooks[slot] = { deps, cleanup: run() };
      });
    },
    useEffectEvent(fn) {
      const ref = react.useRef(fn);
      ref.current = fn;
      return () => ref.current();
    },
  };
  function element(tag, props, label) {
    if (tag === "button") buttons.set(label, props);
    if (tag === "iframe") props.ref.current = frame;
  }
  const exports = {};
  mount(exports, () => react, element, window, { hidden: false });
  function render() {
    cursor = 0;
    buttons.clear();
    exports.CorpStage({ expanded });
    if (effects.length) {
      for (const effect of effects.splice(0)) effect();
      render();
    }
  }
  render();
  return {
    get listening() { return listeners.size > 0 || !!onLoad; },
    click(label) { buttons.get(label).onClick(); render(); },
    load() { frame.contentDocument.readyState = "complete"; onLoad(); render(); },
    startReload(name) { frame.contentDocument = frameDocument(name); },
    message(data, overrides = {}) {
      for (const fn of listeners) fn({ origin, source: frame.contentWindow, data, ...overrides });
      render();
    },
    tick() { for (const fn of [...timers]) fn(); render(); },
    selected(label) {
      assert.deepEqual([...buttons.keys()].filter(key => buttons.get(key)["aria-pressed"]), [label]);
    },
    expectPost(name, playing = false) {
      assert.deepEqual(posts.at(-1), {
        data: { type: "portfolio-preview", path: "/apps/company/" + name, playing },
        target: origin,
      });
    },
    posts,
  };
}

test("the last pick before load beats startup routes and the deep link", () => {
  const demo = stage("?scene=people");
  demo.click("Work");
  demo.click("Releases");
  demo.message(route("work"));
  demo.message(route("now"));
  demo.selected("Releases");
  assert.equal(demo.posts.length, 0);
  demo.load();
  assert.equal(demo.posts.length, 1);
  demo.expectPost("releases");
  demo.message(route("now"));
  demo.selected("Releases");
  demo.message(route("releases"));
  demo.message(route("now"));
  demo.selected("Now");
});

test("an iframe already loaded at hydration receives the initial scene", () => {
  const demo = stage("?scene=work", { loaded: true });
  demo.expectPost("work");
  demo.selected("Work");
  demo.click("Agents");
  demo.expectPost("people");
});

test("load applies the deep link once, then a local pick survives a late reload", () => {
  const demo = stage("?scene=releases");
  demo.load();
  demo.expectPost("releases");
  demo.selected("Releases");
  demo.click("Work");
  demo.expectPost("work");
  demo.startReload("releases?tab=history");
  demo.message(route("releases"));
  demo.selected("Work");
  const before = demo.posts.length;
  demo.load();
  assert.equal(demo.posts.length, before + 1);
  demo.expectPost("work");
  demo.message(route("releases"));
  demo.selected("Work");
  demo.message(route("S12"));
  demo.selected("Agents");
  demo.message(route("releases"));
  demo.selected("Releases");
});

test("the article poster ignores scene queries and never connects to a workspace", () => {
  const poster = stage("?scene=work", { expanded: false, loaded: true });
  assert.equal(poster.listening, false);
  assert.deepEqual(poster.posts, []);
});

test("invalid queries use the startup scene and an explicit Now wins", () => {
  const fallback = stage("?scene=unknown");
  fallback.load();
  fallback.expectPost("now");
  fallback.selected("Now");

  const demo = stage("?scene=work");
  demo.click("Now");
  demo.load();
  demo.expectPost("now");
});

test("only valid Corp paths from the same-origin frame update the scene", () => {
  const demo = stage("");
  demo.load();
  const badPaths = [null, 42, {}, [], "/other/app/work", "/apps/company/unknown"];
  for (const data of [
    null, "corp-route", {}, { type: "corp-route" },
    ...badPaths.map(path => ({ type: "corp-route", path })),
    { type: "other", path: "/apps/company/work" },
  ]) {
    demo.message(data);
    demo.selected("Now");
  }
  demo.message(route("work"), { origin: "https://other.invalid" });
  demo.selected("Now");
  demo.message(route("work"), { source: {} });
  demo.selected("Now");
  demo.message(route("work/detail"));
  demo.selected("Work");
  demo.message(route("S12"));
  demo.selected("Agents");
  assert.equal(demo.posts.length, 1);
  demo.load();
  demo.expectPost("people");
});

test("load and reload preserve play state, and pause stops the tour", () => {
  const demo = stage("?scene=people");
  demo.click("Play tour");
  demo.load();
  demo.expectPost("people", true);
  demo.tick();
  demo.expectPost("work", true);
  demo.startReload("people");
  demo.load();
  demo.expectPost("work", true);
  demo.click("Pause");
  demo.expectPost("work");
  const before = demo.posts.length;
  demo.tick();
  assert.equal(demo.posts.length, before);
  demo.selected("Work");
});
