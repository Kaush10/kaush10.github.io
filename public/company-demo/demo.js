import { createSampleData, updateSampleData, respond } from "./sample-data.js";
import { sampleFetch } from "./sample-api.js";
import { servePictures } from "./previews.js";
import { openProposal } from "./proposal.js";

const demoPath = window.location.pathname;
const demoQuery = new URLSearchParams(window.location.search);
const preview = window.parent !== window && demoQuery.get("preview") === "1";
if (preview) document.documentElement.classList.add("preview");
const origin = window.location.origin;
const initial = "/apps/company/S59";
const push = history.pushState.bind(history);
const replace = history.replaceState.bind(history);
let eventTimer = 0;
let noticeTimer;
let app;
const motion = matchMedia("(prefers-reduced-motion: reduce)");
let playing, clock;
let active = true;
let visible = false;
function syncClock() {
  const running = app && active && playing && visible && !document.hidden;
  if (running) clock ??= setInterval(tick, 2000);
  else {
    clearInterval(clock);
    clock = undefined;
  }
}
function setPlaying(value) {
  playing = value;
  syncClock();
  document.documentElement.classList.toggle("paused", !playing);
}
setPlaying(!motion.matches);
new IntersectionObserver(([entry]) => {
  visible = entry.isIntersecting;
  syncClock();
}).observe(document.documentElement);
document.addEventListener("visibilitychange", syncClock);
window.addEventListener("pagehide", () => {
  active = false;
  syncClock();
  clearTimeout(noticeTimer);
  document.querySelector(".demo-notice")?.remove();
  clearTimeout(eventTimer);
  eventTimer = 0;
  for (const reply of data.replies.values()) clearTimeout(reply.timer);
});
window.addEventListener("pageshow", () => {
  if (active) return;
  active = true;
  syncClock();
  if (data.touched.size) flush();
  for (const reply of data.replies.values()) reply.schedule();
});

// A paused panel entrance would leave the modal transparent and trap focus.
document.addEventListener("focusin", event => {
  if (playing) return;
  const dialog = event.target.closest("dialog[open]");
  for (const animation of dialog?.getAnimations() ?? []) {
    if (animation.animationName === "k-panel-in") animation.finish();
  }
});
// Handle Escape before the panel behind a modal consumes it.
document.addEventListener("keydown", event => {
  if (event.key !== "Escape" || event.isComposing) return;
  const dialog = event.target.closest("dialog[open]");
  if (!dialog) return;
  event.stopPropagation();
  if (dialog.matches(".ca-dialog")) {
    event.preventDefault();
    dialog.close();
    dialog.querySelector("[data-close]").click();
  }
}, true);
motion.addEventListener("change", () => { if (motion.matches) setPlaying(false); });
const data = createSampleData();

// The upstream router still sees its original addresses. Only this document's hash changes.
function currentLocation() {
  const path = window.location.hash.slice(1);
  if (!path) return new URL(initial, origin);
  try {
    const url = new URL(decodeURIComponent(path), origin);
    if (url.origin === origin && url.protocol === window.location.protocol) return url;
  } catch { /* open the default view for an invalid bookmark */ }
  return new URL(initial, origin);
}

function notice(text) {
  let node = document.querySelector(".demo-notice");
  if (!node) {
    node = Object.assign(document.createElement("div"), { className: "demo-notice" });
    node.setAttribute("role", "status");
    document.body.append(node);
  }
  node.textContent = text;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => node.remove(), 4500);
}

function openLocal(input, shouldReplace = false) {
  const url = new URL(input, currentLocation());
  if (url.origin === origin && app?.canOpen(url.pathname)) app.navigate(url.pathname + url.search + url.hash, { replace: shouldReplace });
  else if (!preview) notice("That link leaves the sample workspace.");
}

window.companyDemoLocation = {
  get now() { return data.now; },
  get pathname() { return currentLocation().pathname; },
  get search() { return currentLocation().search; },
  get hash() { return currentLocation().hash; },
  get href() { return currentLocation().href; },
  get origin() { return origin; },
  assign: openLocal,
  replace: input => openLocal(input, true),
  reload: () => window.location.reload(),
};

function changeHistory(write, state, title, input) {
  if (input == null) return write(state, title);
  const url = new URL(input, currentLocation());
  if (url.origin !== origin) return;
  const path = url.pathname + url.search + url.hash;
  write(state, title, `${demoPath}${window.location.search}#${encodeURIComponent(path)}`);
  reportRoute();
}

function reportRoute() {
  if (preview) window.parent.postMessage({ type: "corp-route", path: currentLocation().pathname }, origin);
}
window.addEventListener("popstate", reportRoute);
// Scene picks replace the current entry. Chat and viewer Back need genuine pushes.
history.pushState = (state, title, input) => changeHistory(push, state, title, input);
history.replaceState = (state, title, input) => changeHistory(replace, state, title, input);

// Keep the real app's UI preferences, outbox and cached readings inside this visit.
function memoryStorage() {
  const values = new Map();
  return {
    get length() { return values.size; },
    key: index => [...values.keys()][index] ?? null,
    getItem: key => values.get(String(key)) ?? null,
    setItem: (key, value) => values.set(String(key), String(value)),
    removeItem: key => values.delete(String(key)),
    clear: () => values.clear(),
  };
}
Object.defineProperties(window, {
  localStorage: { value: memoryStorage() },
  sessionStorage: { value: memoryStorage() },
  indexedDB: { value: undefined },
});

// Each change notes which readings it touched. Rooms on screen fetch those again.
function flush() {
  if (!active || eventTimer) return;
  eventTimer = setTimeout(() => {
    eventTimer = 0;
    const paths = [...data.touched];
    data.touched.clear();
    for (const path of paths) window.dispatchEvent(new CustomEvent("kaushos:data", { detail: { path } }));
  }, 35);
}

function tick() {
  updateSampleData(data, data.now + 2000);
  if (data.elapsed % 10 === 0) data.touched.add("/api/company/runs").add("/api/company/long-runs").add("/api/company/health");
  flush();
}

servePictures();
window.fetch = sampleFetch(() => data, flush, (person, text, eventId) => respond(data, person, text, eventId, flush));

// Intercept links in capture phase so neither the app switcher nor an external integration leaves this demo document.
document.addEventListener("click", event => {
  const anchor = event.target instanceof Element ? event.target.closest("a[href], a[data-href]") : null;
  if (!anchor || event.defaultPrevented) return;
  const href = anchor.getAttribute("data-href") || anchor.getAttribute("href") || "";
  if (/^(blob:|data:)/.test(href) && anchor.hasAttribute("download")) return;
  if (href.startsWith("#")) return;
  let url;
  try {
    url = new URL(href, currentLocation());
  } catch {
    event.preventDefault();
    event.stopImmediatePropagation();
    return;
  }
  if (url.origin === origin && app?.canOpen(url.pathname) && anchor.hasAttribute("data-link") && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey && !anchor.target) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  if (url.origin === origin && url.pathname.startsWith("/proposals/")) openProposal(url.pathname);
  else openLocal(url);
}, true);

let selection;
function applyPreview() {
  if (!app || !selection) return;
  // The panel owns a history entry and consumes the popstate that dismisses it.
  const panel = document.querySelector("dialog.k-panel[open]");
  if (panel) {
    panel.addEventListener("close", applyPreview, { once: true });
    panel.dispatchEvent(new Event("cancel", { cancelable: true }));
    return;
  }
  const path = selection;
  selection = null;
  if (path !== currentLocation().pathname) {
    document.querySelector("dialog.demo-proposal[open]")?.close();
    document.querySelector("dialog.ca-dialog[open] [data-close]")?.click();
    openLocal(path, true);
  }
}

window.addEventListener("message", event => {
  if (!active || !preview || event.source !== window.parent || event.origin !== origin) return;
  if (event.data?.type === "corp-playback") {
    if (typeof event.data.paused === "boolean") setPlaying(!event.data.paused);
    return;
  }
  if (event.data?.type !== "portfolio-preview" || typeof event.data.path !== "string") return;
  const { path, playing } = event.data;
  if (typeof playing !== "boolean" || !/^\/apps\/company\/(?:S59|now|work|releases|mail|picture|people)$/.test(path)) return;
  if (playing) setPlaying(true);
  selection = path;
  applyPreview();
});

const root = document.getElementById("app");
try {
  const { mountDemo } = await import("./app.js");
  app = mountDemo(root, window.companyDemoLocation, () => {
    if (!preview) notice("That link leaves the sample workspace.");
  });
  applyPreview();
  syncClock();
} catch (error) {
  console.error(error);
  root.textContent = "Corp couldn’t open. Reload this page to try again.";
}
