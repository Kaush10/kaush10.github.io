import { releaseBoard, scheduler } from "./sample-data.js";
import { flowMap, health, longRuns, models, note, operatingModel, picture, review } from "./sample-rooms.js";

const prefix = "/api/company";
const peoplePath = `${prefix}/people`;
const workPath = `${prefix}/work`;
const json = (data, status = 200) => Response.json(data, {
  status,
  headers: { "X-KaushOS-Cache-Scope": "portfolio-corp", "X-KaushOS-Cache-Until": String(Date.now() + 600_000) },
});
const unavailable = () => json({ error: "This action needs a live connection. You’re in the sample workspace." }, 403);
const missing = () => json({ error: "That sample record isn’t available." }, 404);
const iso = () => new Date().toISOString();

const speed = data => ({ crew: data.crew, crewMin: 1, crewMax: 8, canSave: true, releaseTests: true });
const has = (text, query) => text.toLowerCase().includes(query);
const ticketLink = ticket => `/apps/company/work/${ticket.id}`;
const providers = [{ id: "codex", name: "ChatGPT" }, { id: "claudeAgent", name: "Claude" }];

function modelControls(data) {
  const catalog = providers.map(provider => ({
    ...provider,
    catalog: [...new Set(data.people.filter(p => p.brain.instanceId === provider.id).map(p => p.brain.model))]
      .map(id => ({ id, name: id, efforts: [{ id: "high" }] })),
  }));
  return {
    canSave: false,
    settings: { favorites: ["codex:gpt-6.1-sol"], revision: 1 },
    providers: catalog,
    workers: data.people.map(person => ({ ...person, instanceId: person.brain.instanceId, current: person.brain })),
    roles: [{ id: "builder", name: "Builder", saved: data.people[0].brain }],
  };
}

function chat(data, id) {
  const person = data.people.find(p => p.id === id);
  if (!person) return null;
  const items = [...data.chats.get(id)];
  if (person.working) items.push({ id: `${id}-active`, kind: "work", active: true, at: person.workingSince, steps: [] });
  return {
    person, items, earlier: 0, pins: [], pinnedChat: data.pins.has(id),
    thread: { id: person.threadId, status: person.working ? "running" : "idle" },
    model: { brain: person.brain, choice: person.brain, confirmed: true, source: person.brain.instanceId, state: person.working ? "running" : "idle" },
  };
}

function summary(data) {
  const items = data.tickets;
  const flow = Object.fromEntries(["needs", "line", "working", "shipped"].map(stage => {
    const group = items.filter(t => t.stage === stage);
    const faces = [...new Map(group.filter(t => t.owner).map(t => [t.owner.id, t.owner])).values()];
    return [stage, { count: group.length, total: group.length, faces: faces.slice(0, 4) }];
  }));
  return {
    items, flow, at: iso(),
    counts: Object.fromEntries(["needs", "line", "working", "shipped"].map(stage => [stage, items.filter(t => t.stage === stage).length])),
  };
}

function read(path, query, data) {
  if (path === peoplePath) return { people: data.people, unread: data.people.reduce((sum, p) => sum + p.unread, 0), pinned: [...data.pins] };
  const personPath = path.match(/^\/api\/company\/people\/(S\d+)(?:\/(.+))?$/);
  if (personPath) {
    const [, id, sub] = personPath;
    const detail = chat(data, id);
    if (!detail) return null;
    if (sub === "chat") return detail;
    if (sub === "schedules") return { schedules: [], items: [] };
    if (!sub) return { ...detail, work: [], tickets: data.tickets.filter(t => t.owner?.id === id), notes: [], files: [] };
  }

  if (path === workPath && query.get("view") === "matches") {
    const words = (query.get("q") || "").toLowerCase();
    const matches = data.tickets.filter(t => has(`${t.title} ${t.ask}`, words));
    return { ids: matches.map(t => t.id), items: matches, total: matches.length };
  }
  if (path === workPath) return summary(data);
  if (path === `${workPath}/route`) {
    const owner = data.people.find(person => person.id === query.get("owner")) || data.people[0];
    return { owner, ownerWhy: "available in this workspace", area: "App", kind: query.get("kind") || "feature", model: owner.brain.model, effort: "high" };
  }
  if (path === `${workPath}/intake`) return { items: [], groups: [], counts: {} };
  if (path.startsWith(`${workPath}/`)) {
    const ticket = data.tickets.find(t => t.id === path.slice(workPath.length + 1));
    return ticket ? { ...ticket, journey: [
      { kind: "asked", text: "Request opened", at: ticket.asked },
      ...(ticket.owner ? [{ kind: "assigned", text: `Assigned to ${ticket.owner.name}`, at: ticket.since, who: ticket.owner }] : []),
      ...(ticket.ownerNote ? [{ kind: "note", text: "Latest note", detail: ticket.ownerNote, at: ticket.at, who: ticket.owner }] : []),
    ] } : null;
  }

  if (path === `${prefix}/runs`) return { at: iso(), runs: data.runs, weeks: [] };
  if (path.startsWith(`${prefix}/runs/`)) return data.runs.find(run => run.id === path.split("/").at(-1));
  if (path === `${prefix}/long-runs`) return longRuns(data);
  if (path.startsWith(`${prefix}/long-runs/`)) return longRuns(data).records.find(run => run.id === path.split("/").at(-1));
  if (path.startsWith(`${prefix}/ships/`)) {
    if (path.endsWith("/waits")) return { waits: releaseBoard(data).waits };
    if (path.endsWith("/pc")) return { pc: { at: Date.now(), ageMs: 0, connected: true, cpu: 23, memory: 56 } };
    return null;
  }
  if (path === `${prefix}/ships`) return releaseBoard(data);
  if (path === `${prefix}/scheduler`) return scheduler(data);
  if (path === `${prefix}/heartbeat`) return scheduler(data).heartbeat;
  if (path === `${prefix}/speed`) return speed(data);
  if (path === `${prefix}/events`) return { events: [], current: null, canSave: false };
  if (path === `${prefix}/recovery-health`) return { checkedAt: Date.now(), items: [
    { id: "demo-queue", name: "Work queue", tone: "ok", text: "Receiving updates" },
    { id: "demo-release", name: "Releases", tone: "ok", text: "Checks available" },
  ] };
  if (path === `${prefix}/improvement`) return { summary: { companyShare: 64 }, lessons: [] };
  if (path === `${prefix}/search`) {
    const words = (query.get("q") || "").trim().toLowerCase();
    const tickets = data.tickets.filter(t => has(`${t.title} ${t.ask}`, words)).map(t => ({ kind: "ticket", type: "Work", href: ticketLink(t), title: t.title, text: t.ask, at: t.at }));
    const agents = data.people.filter(p => has(`${p.name} ${p.project}`, words)).map(p => ({ kind: "agent", type: "Agent", href: `/apps/company/${p.id}`, title: p.name, text: p.project, at: p.at }));
    return { mode: "words", state: "ready", at: iso(), items: [...tickets, ...agents] };
  }
  if (path === `${prefix}/pins/chat`) return { items: [...data.pins] };
  if (path === `${prefix}/conversations`) {
    const person = query.get("person");
    return { conversations: data.conversations.filter(thread => !person || thread.owner === person), unread: 0 };
  }
  if (path === `${prefix}/controls`) return { ...speed(data), providers: providers.map(provider => ({
    ...provider, configured: false, health: { state: "unknown", source: "Sample workspace" }, recovery: [],
  })) };
  if (path === `${prefix}/controls/models`) return modelControls(data);
  if (path === `${prefix}/controls/compaction`) return {
    canSave: false,
    providers: modelControls(data).providers.map(({ id, name, catalog }) => ({
      provider: id, name, revision: 1, timing: "Applies on the next turn.",
      models: catalog.map(model => ({ ...model, min: 20_000, max: 180_000, tokens: 120_000, windowMax: 200_000, percent: 90 })),
    })),
  };
  if (path === `${prefix}/controls/compaction/employees`) return { employees: [] };
  if (path === `${prefix}/github` || path === `${prefix}/google`) return { account: { state: "signed-out" }, repos: [], connections: [], canSave: false };
  if (path === `${prefix}/mcp`) return { servers: [], canSave: false };
  if (path === `${prefix}/models`) return models(data);
  if (path === `${prefix}/review`) return review(data);
  if (path === `${prefix}/health`) return health(data);
  if (path === `${prefix}/upgrades`) return { items: [], more: false };
  if (path === `${prefix}/map`) return flowMap();
  if (path === `${prefix}/picture`) return picture(data);
  if (path === "/api/library") return { pins: [], folders: [{ id: "sample", label: "Corp", items: [note] }] };
  if (path === "/api/library/file") return query.get("p") === note.path ? { ...note, text: operatingModel(data), updated: iso() } : null;
  if (path === "/api/library/search") return { items: has(`${note.title} ${operatingModel(data)}`, (query.get("q") || "").toLowerCase()) ? [note] : [] };
  if (path === "/api/status" || path === "/api/health") return { ok: true, connected: true, inbox: 0 };
  if (path === "/api/apps" || path === "/api/shortcuts") return [];
  if (path === "/api/inbox") return { needsYou: [], recent: [], needsYouCount: 0, inboxCount: 0, items: [], unread: 0 };
  if (path === "/api/inbox/asks" || path === "/api/inbox/mail") return { items: [], unread: 0 };
  if (path === "/api/usage/limits") return { codex: { weekly: 38 }, claude: { weekly: 59 } };
  return null;
}

function runAction(path, body, data, changed, respond) {
  const personRead = path.match(/^\/api\/company\/people\/(S\d+)\/read$/);
  if (personRead) {
    const person = data.people.find(p => p.id === personRead[1]);
    if (person) person.unread = 0;
    changed(peoplePath);
    return json({ ok: true });
  }
  if (path === `${prefix}/pins/chat`) {
    if (body.on) data.pins.add(body.id);
    else data.pins.delete(body.id);
    changed(peoplePath, `${peoplePath}/${body.id}/chat`);
    return json({ ok: true, pinned: body.on });
  }
  if (path === `${prefix}/speed` && Number.isInteger(body.crew)) {
    data.crew = Math.max(1, Math.min(8, body.crew));
    changed(`${prefix}/scheduler`, path);
    return json(speed(data));
  }
  const ticketAction = path.match(/^\/api\/company\/work\/([^/]+)\/(level|place|cancel|wake|plan|next|reopen)$/);
  if (ticketAction) {
    const [, id, action] = ticketAction;
    const index = data.tickets.findIndex(t => t.id === id);
    if (index < 0) return missing();
    const ticket = data.tickets[index];
    const states = { cancel: ["closed", "cancelled"], wake: ["working", "working"], plan: ["needs", "planning"], next: ["line", "next"], reopen: ["line", "queued"] };
    if (action === "level") ticket.level = body.level;
    else if (action === "place") {
      const [moved] = data.tickets.splice(index, 1);
      const before = data.tickets.findIndex(t => t.id === body.before);
      data.tickets.splice(before < 0 ? data.tickets.length : before, 0, moved);
    } else [ticket.stage, ticket.state] = states[action];
    ticket.userChanged = true;
    ticket.at = iso();
    ticket.movedAt = Date.now();
    changed(workPath, `${workPath}/${id}`, `${prefix}/scheduler`);
    return json({ ok: true, ticket });
  }
  if (path === workPath && typeof body.ask === "string" && body.ask.trim()) {
    const title = (body.title || body.ask).trim().slice(0, 100);
    const at = iso();
    const owner = data.people.find(person => person.id === body.owner || person.id === body.ownerId) || data.people[0];
    const t = {
      ...data.tickets[0], owner, project: owner.project, id: `${at.slice(0, 10)}-request-${Date.now()}`,
      title, ask: body.ask, body: body.ask, stage: "line", state: "queued", at, asked: at, since: at,
      movedAt: Date.now(), workedMs: 0, ownerNote: "", liveAt: null, level: body.level || "normal", userChanged: true,
    };
    data.tickets.unshift(t);
    changed(workPath, `${prefix}/scheduler`);
    return json({ ok: true, id: t.id, ticket: t });
  }
  if (path === `${prefix}/conversations` && typeof body.text === "string" && body.text.trim()) {
    const person = data.people.find(p => p.id === body.to);
    if (!person) return missing();
    const at = iso();
    const id = body.eventId || crypto.randomUUID();
    const message = { id, from: "You", at, text: body.text.trim() };
    const thread = data.conversations.find(item => item.id === body.conversation);
    if (thread) {
      thread.messages.push(message);
      thread.updatedAt = at;
    } else {
      const cc = data.people.filter(p => Array.isArray(body.cc) && body.cc.some(name => typeof name === "string" && [p.id, p.name, p.name.split(" ")[0]].some(value => value.toLowerCase() === name.toLowerCase())));
      data.conversations.unshift({ id, owner: person.id, ownerName: person.name, cc, topic: message.text.split("\n")[0].slice(0, 80), at, updatedAt: at, messages: [message] });
    }
    changed(path);
    return json({ ok: true, id });
  }
  const talk = path.match(/^\/api\/company\/(?:people\/(S\d+)\/(?:say|chat|send)|threads\/([^/]+)\/say)$/);
  if (talk && typeof body.text === "string" && body.text.trim()) {
    const person = data.people.find(p => p.id === talk[1] || p.threadId === talk[2]);
    if (!person) return missing();
    respond(person, body.text, body.eventId);
    return json({ ok: true, at: iso(), id: body.eventId, eventId: body.eventId });
  }
  const stop = path.match(/^\/api\/company\/threads\/([^/]+)\/stop$/);
  if (stop) {
    const person = data.people.find(p => p.threadId === stop[1]);
    if (!person) return missing();
    person.paused = true;
    person.working = false;
    changed(`${peoplePath}/${person.id}/chat`, peoplePath, `${prefix}/scheduler`);
    return json({ ok: true });
  }
  return unavailable();
}

export function sampleFetch(getData, changed, respond, origin = window.location.origin) {
  return async (input, options = {}) => {
    const url = new URL(input instanceof Request ? input.url : input, origin);
    if (url.origin !== origin || !url.pathname.startsWith("/api/")) {
      throw new TypeError("Network requests are disabled in the sample workspace.");
    }
    const data = getData();
    const method = (options.method || (input instanceof Request ? input.method : "GET")).toUpperCase();
    if (method === "GET") {
      const value = read(url.pathname, url.searchParams, data);
      return value == null ? missing() : json(value);
    }
    if (method !== "POST") return unavailable();
    let body = {};
    if (typeof options.body === "string") {
      try { body = JSON.parse(options.body) || {}; } catch { return unavailable(); }
    }
    const action = new Headers(options.headers).get("X-KaushOS-Action");
    if (action && data.receipts.has(action)) return data.receipts.get(action).clone();
    const result = runAction(url.pathname, body, data, changed, respond);
    if (action && result.ok) data.receipts.set(action, result.clone());
    return result;
  };
}
