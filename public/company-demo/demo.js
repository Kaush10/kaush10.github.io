import { createSampleData, updateSampleData } from "./sample-data.js";
import { sampleFetch } from "./sample-api.js";

const interval = 600_000;
const demoPath = window.location.pathname;
const demoQuery = new URLSearchParams(window.location.search);
const preview = demoQuery.has("preview");
if (preview) document.documentElement.classList.add("preview");
const origin = window.location.origin;
const initial = "/apps/company/S12";
const push = history.pushState.bind(history);
const replace = history.replaceState.bind(history);
const dataEvents = new Set();
let eventTimer;
let noticeTimer;
let app;
let playing = !preview;
let data = createSampleData();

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

function respond(person, text, eventId) {
  const session = data;
  const items = session.chats.get(person.id);
  const id = eventId || crypto.randomUUID();
  const at = new Date().toISOString();
  items.push({ id, eventId, kind: "kaush", at, text });
  person.last = { at, text, mine: true };
  person.paused = false;
  person.working = true;
  person.workingSince = at;
  const path = `/api/company/people/${person.id}/chat`;
  changed(path, "/api/company/people");
  setTimeout(() => {
    if (session !== data || person.paused) return;
    const ticket = session.tickets.find(item => item.owner?.id === person.id);
    const reply = `I’ve added that to my notes${ticket ? ` for “${ticket.title}”` : ""}. I’ll check it on the next pass.`;
    const answered = new Date().toISOString();
    items.push({ id: `reply-${id}`, kind: "them", at: answered, text: reply });
    person.last = { at: answered, text: reply, mine: false };
    person.working = false;
    changed(path, "/api/company/people", "/api/company/scheduler");
  }, 3100);
}

function tick() {
  if (!playing || document.hidden) return;
  const now = Date.now();
  if (now - data.start >= interval) {
    data = createSampleData(now);
    if (!preview) notice("The sample workspace has reset.");
    window.dispatchEvent(new CustomEvent("kaushos:data", { detail: {} }));
    // A detail for a ticket created in the previous cycle no longer has a record.
    if (/\/work\/.*-request-\d+$/.test(currentLocation().pathname)) openLocal("/apps/company/work", true);
  }
  if (updateSampleData(data, now)) {
    changed("/api/company/people", "/api/company/scheduler", "/api/company/work", "/api/company/runs");
    for (const person of data.people) changed(`/api/company/people/${person.id}/chat`);
    for (const ticket of data.tickets) changed(`/api/company/work/${ticket.id}`);
  }
  changed("/api/company/ships");
}

updateSampleData(data);
window.fetch = sampleFetch(() => data, changed, respond);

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
  const target = new URL(selection.path, origin);
  if (target.pathname !== currentLocation().pathname) openLocal(target, true);
  playing = selection.playing === true;
  tick();
}

window.addEventListener("message", event => {
  if (!preview || event.source !== window.parent || event.origin !== origin || event.data?.type !== "portfolio-preview") return;
  if (typeof event.data.path !== "string") return;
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
  setInterval(tick, 4500);
  document.addEventListener("visibilitychange", tick);
} catch (error) {
  console.error(error);
  root.textContent = "Corp couldn’t open. Reload this page to try again.";
}
