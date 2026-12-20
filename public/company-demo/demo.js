import { createSampleData, updateSampleData, respond } from "./sample-data.js";
import { sampleFetch } from "./sample-api.js";

const demoPath = window.location.pathname;
const demoQuery = new URLSearchParams(window.location.search);
const preview = demoQuery.has("preview");
if (preview) document.documentElement.classList.add("preview");
const origin = window.location.origin;
const initial = "/apps/company/S59";
const push = history.pushState.bind(history);
const replace = history.replaceState.bind(history);
const dataEvents = new Set();
let eventTimer;
let noticeTimer;
let app;
const motion = matchMedia("(prefers-reduced-motion: reduce)");
let playing;
function setPlaying(value) {
  playing = value;
  document.documentElement.classList.toggle("paused", !playing);
}
setPlaying(!motion.matches);
let visible = false;
new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; }).observe(document.documentElement);
motion.addEventListener("change", () => { if (motion.matches) setPlaying(false); });
const data = createSampleData();

// The upstream router still sees its original addresses. Only this document's hash changes.
function currentLocation() {
  const path = window.location.hash.slice(1);
  if (!path) return new URL(initial, origin);
  try {
    const url = new URL(decodeURIComponent(path), origin);
    if (url.origin === origin) return url;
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
  if (preview) window.parent.postMessage({ type: "corp-route", path: url.pathname }, origin);
  return write(state, title, `${demoPath}${window.location.search}#${encodeURIComponent(path)}`);
}

history.pushState = (state, title, input) => changeHistory(preview ? replace : push, state, title, input);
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

function changed(...paths) {
  paths.forEach(path => dataEvents.add(path));
  clearTimeout(eventTimer);
  eventTimer = setTimeout(() => {
    for (const path of dataEvents) window.dispatchEvent(new CustomEvent("kaushos:data", { detail: { path } }));
    dataEvents.clear();
  }, 35);
}

function tick() {
  if (!playing || !visible || document.hidden) return;
  updateSampleData(data, data.now + 2000);
  changed("/api/company/ships", "/api/company/people", "/api/company/scheduler", "/api/company/long-runs");
  if (data.elapsed % 10 === 0) changed("/api/company/controls/compaction/employees", "/api/company/health");
  const at = new Date(data.now).toISOString();
  for (const p of data.people) {
    if (p.at === at) changed("/api/company/people/" + p.id + "/chat");
  }
  for (const ticket of data.tickets) {
    if (ticket.at === at) changed("/api/company/work", "/api/company/work/" + ticket.id);
  }
  if (Date.parse(data.handoff.updatedAt) === data.now) changed("/api/company/conversations", "/api/company/mail");
  if (data.releases[0].at === data.now || data.elapsed % 360 === 302) changed("/api/company/runs", "/api/company/review");
}

window.fetch = sampleFetch(() => data, changed, (person, text, eventId) => {
  respond(data, person, text, eventId, () => changed("/api/company/people", "/api/company/people/" + person.id + "/chat", "/api/company/scheduler"));
});

// Intercept links in capture phase so neither the app switcher nor an external integration leaves this demo document.
document.addEventListener("click", event => {
  const anchor = event.target instanceof Element ? event.target.closest("a[href], a[data-href]") : null;
  if (!anchor || event.defaultPrevented) return;
  const href = anchor.getAttribute("data-href") || anchor.getAttribute("href");
  if (/^(blob:|data:)/.test(href) && anchor.hasAttribute("download")) return;
  if (href.startsWith("#")) return;
  const url = new URL(href, currentLocation());
  if (url.origin === origin && app?.canOpen(url.pathname) && anchor.hasAttribute("data-link") && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey && !anchor.target) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  openLocal(url);
}, true);

let selection;
function applyPreview() {
  if (!app || !selection) return;
  const target = selection.path ? new URL(selection.path, origin) : currentLocation();
  if (target.pathname !== currentLocation().pathname) {
    document.querySelector("dialog.ca-dialog[open] [data-close]")?.click();
    openLocal(target, true);
  }
  if (selection.playing) setPlaying(true);
  selection = null;
}

window.addEventListener("message", event => {
  if (!preview || event.source !== window.parent || event.origin !== origin) return;
  if (event.data?.type === "corp-playback") {
    setPlaying(!event.data.paused);
    return;
  }
  if (event.data?.type !== "portfolio-preview" || typeof event.data.path !== "string") return;
  selection = event.data;
  applyPreview();
});

const root = document.getElementById("app");
try {
  const { mountDemo } = await import("./app.js");
  app = mountDemo(root, window.companyDemoLocation, () => {
    if (!preview) notice("That link leaves the sample workspace.");
  });
  applyPreview();
  setInterval(tick, 2000);
} catch (error) {
  console.error(error);
  root.textContent = "Corp couldn’t open. Reload this page to try again.";
}
