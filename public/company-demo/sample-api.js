import { releaseBoard, scheduler, makeTicket, move, comment, step, finish, events } from "./sample-data.js";
import { efficiency, flowMap, health, longRuns, models, library, picture, review, improvement, upgrades, tools, github, roles } from "./sample-rooms.js";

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

function speed(data) {
  const state = scheduler(data);
  const providers = state.budgets.map(b => ({ ...b, unit: "%", budget: b.cap, resetsAt: b.resets, state: "available" }));
  return { crew: data.crew, crewMin: 1, crewMax: 8, canSave: true, releaseTests: true, providers,
    working: state.seats.map(s => ({ ...s.person, provider: s.provider })),
    waiting: state.next.map(s => ({ name: s.to.name, what: s.ticket.title, why: "Waiting for a seat" })),
    chatgptReset: { stopAt: 85 }, areas: [...new Set(data.people.map(p => p.project))], priorities: data.priorities };
}
const has = (text, query) => text.toLowerCase().includes(query);
const ticketLink = ticket => `/apps/company/work/${ticket.id}`;
const providers = [{ id: "codex", name: "ChatGPT" }, { id: "claudeAgent", name: "Claude" }];

function modelControls(data) {
  const catalog = providers.map(provider => ({
    ...provider,
    catalog: [...new Set(data.people.filter(p => p.brain.instanceId === provider.id).map(p => p.brain.model))]
      .map(id => ({ id, name: id, efforts: [{ id: "medium" }, { id: "high" }] })),
  }));
  return {
    canSave: false,
    settings: { favorites: ["codex:gpt-6.1-sol"], revision: 1 },
    providers: catalog,
    workers: data.people.map(person => ({ ...person, instanceId: person.brain.instanceId, current: person.brain, running: person.working, saved: person.brain })),
    roles: [...new Set(data.people.map(p => p.role))].map(id => ({ id, name: id, saved: data.people.find(p => p.role === id).brain })),
  };
}

function chat(data, id) {
  const person = data.people.find(p => p.id === id);
  if (!person) return null;
  const items = data.chats.get(id);
  const questions = data.tickets.filter(t => t.stage === "needs" && t.owner === person).map(t => ({
    id: t.id, threadId: person.threadId, questions: [{ id: "decision", header: t.title, question: t.ownerNote,
      options: [{ label: "Approve" }, { label: "Keep the current behavior" }], allowCustomAnswer: true }],
  }));
  return {
    person, items, questions, earlier: 0, pins: [], pinnedChat: !!person.pinned,
    thread: { id: person.threadId, status: person.working ? "running" : "idle" },
    model: { brain: person.brain, choice: person.brain, confirmed: true, source: person.brain.instanceId, state: person.working ? "running" : "idle" },
  };
}

function summary(data) {
  const items = data.tickets.map((ticket, linePosition) => ({ ...ticket, ownerWorking: ticket.owner.working, linePosition }));
  const flow = Object.fromEntries(["needs", "line", "working", "shipped"].map(stage => {
    const group = items.filter(t => t.stage === stage);
    const faces = [...new Map(group.filter(t => t.owner).map(t => [t.owner.id, t.owner])).values()];
    return [stage, { count: group.length, total: group.length, faces: faces.slice(0, 4) }];
  }));
  flow.line.planning = items.filter(t => t.state === "planning").length;
  return {
    items, flow, at: new Date(data.now).toISOString(),
    counts: Object.fromEntries(["needs", "line", "working", "shipped"].map(stage => [stage, items.filter(t => t.stage === stage).length])),
  };
}

function employees(data) {
  return data.people.map(p => ({ id: p.id, name: p.name, picture: p.picture, provider: p.brain.instanceId,
    tokens: p.tokens, label: p.brain.model, state: p.compactions ? "applied" : "ready",
    evidence: "Resumed with the release checkpoint", reason: "Compacts at 120k tokens" }));
}

function profile(data, person) {
  const tickets = data.tickets.filter(t => t.owner === person).sort((a, b) => b.at.localeCompare(a.at));
  const notes = tickets.map(t => ({ at: t.at, text: t.ownerNote || t.ask }));
  const files = [
    ["memory", notes.map(n => n.text).join("\n\n")],
    ["briefing", roles[person.role]],
    ["startup", `${person.name} · ${person.project} · ${person.role}\n\nRead the latest handoff before picking up “${tickets[0].title}”.\n\n${tickets[0].ask}`],
  ].map(([key, text]) => ({
    key, text, path: `${person.id}/${key}.md`, bytes: new TextEncoder().encode(text).length,
    updated: person.at, budget: 8192, editable: false,
  }));
  return { tickets, notes, files, work: tickets.toReversed().map(t => ({ title: t.title, ref: t.id, at: t.at })), areas: [person.project],
    voice: notes[0].text, hiredAt: new Date(data.start - 86400000 * 28).toISOString(),
    shipped: tickets.filter(t => t.liveAt), context: { used: person.tokens, max: 200000, compactAt: 120000 },
    building: tickets.find(t => t.stage === "working"), cost: { codexUsd: person.brain.instanceId === "codex" ? 3.6 : 0, claudeUsd: person.brain.instanceId === "claudeAgent" ? 2.5 : 0 } };
}

function runDetail(run) {
  const series = { bin: run.duration / 24 };
  for (const c of run.costs) series[c.provider] = Array.from({ length: 24 }, (_, i) => c.value * (i % 3 + 1) / 48);
  return { ...run, series, lanes: run.workers.map((p, i) => ({ staff: p.id, name: p.name, provider: run.costs[i % 2].provider,
    start: new Date(Date.parse(run.start) + run.duration * i / 12).toISOString(), end: run.end })) };
}

function read(path, query, data) {
  if (path === peoplePath) return { people: data.people, unread: data.people.reduce((sum, p) => sum + p.unread, 0), pinned: data.people.filter(p => p.pinned).map(p => p.id) };
  const personPath = path.match(/^\/api\/company\/people\/(S\d+)(?:\/(.+))?$/);
  if (personPath) {
    const [, id, sub] = personPath;
    const detail = chat(data, id);
    if (!detail) return null;
    if (sub === "chat") return detail;
    const p = detail.person;
    if (sub === "schedules") {
      const items = [{ id: "daily-" + id, title: p.project + " · daily " + p.role + " review", schedule: "Weekdays at 09:00", nextRun: data.start + 3600000, word: "On" }];
      return { at: data.now, schedules: items, items };
    }
    if (sub === "files") return profile(data, p).files;
    if (sub === "notes") return profile(data, p).notes;
    if (!sub) return { ...detail, ...profile(data, p) };
  }
  if (path.startsWith(peoplePath + "/thread/")) return { person: data.people.find(p => p.threadId === path.split("/").at(-1)) };
  if (path === prefix + "/staff") return { staff: data.people.map(p => {
    const { work, context, cost } = profile(data, p);
    return { ...p, work, context, spend7d: cost };
  }) };
  if (path === prefix + "/mail") return { mail: data.conversations.flatMap(c => c.messages.map(m => ({ ...m, fromId: m.sender?.id, to: c.owner, toName: c.ownerName }))) };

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
  if (path === `${workPath}/intake`) return { filers: data.people.map(person => {
    const entries = data.tickets.filter(t => t.owner === person).map(t => ({ id: t.id, title: t.title, reason: t.ask, href: ticketLink(t) }));
    return { name: person.name, person, entries, filed: entries.length, folded: 0 };
  }) };
  if (path.startsWith(`${workPath}/`)) {
    const ticket = data.tickets.find(t => t.id === path.slice(workPath.length + 1));
    return ticket ? { ...ticket, ownerWorking: ticket.owner.working, journey: [
      ...ticket.history, ...ticket.comments.map(c => ({ kind: "note", who: c.who, at: c.at, text: c.who.name, detail: c.text })),
      ...ticket.shipments.map(row => ({ ...row, kind: "shipped", em: row.commit })),
    ].sort((a, b) => a.at.localeCompare(b.at)) } : null;
  }

  if (path === `${prefix}/runs`) return { at: iso(), runs: data.runs, efficiency: efficiency(data) };
  if (path.startsWith(`${prefix}/runs/`)) {
    const run = data.runs.find(run => run.id === path.split("/").at(-1));
    return run && runDetail(run);
  }
  if (path === `${prefix}/long-runs`) return longRuns(data);
  if (path.startsWith(`${prefix}/long-runs/`)) return longRuns(data).records.find(run => run.id === path.split("/").at(-1));
  if (path.startsWith(`${prefix}/ships/`)) {
    if (path.endsWith("/waits")) return { waits: releaseBoard(data).waits };
    if (path.endsWith("/pc")) return { pc: { at: data.now, ageMs: 0, connected: true, cpu: 23 + data.elapsed % 21, mem: 56, disk: 31, top: [{ name: "Build", cpu: 16 }] } };
    return null;
  }
  if (path === `${prefix}/ships`) return releaseBoard(data);
  if (path === `${prefix}/scheduler`) return scheduler(data);
  if (path === `${prefix}/heartbeat`) return scheduler(data).heartbeat;
  if (path === `${prefix}/speed`) return speed(data);
  if (path === `${prefix}/events`) return events(data);
  if (path === `${prefix}/recovery-health`) return { checkedAt: data.now,
    history: [{ name: "Station feed", event: "Retry succeeded", at: data.start - 960000 }],
    providerHistory: [{ provider: "Claude", event: "recovered", at: data.start - 1200000 }], items: [
    { id: "demo-queue", name: "Work queue", tone: "ok", text: "Receiving updates" },
    { id: "demo-release", name: "Releases", tone: "ok", text: "Checks available" },
  ] };
  if (path === `${prefix}/improvement`) return improvement(data);
  if (path === `${prefix}/search`) {
    const words = (query.get("q") || "").trim().toLowerCase();
    const tickets = data.tickets.filter(t => has(`${t.title} ${t.ask}`, words)).map(t => ({ kind: "ticket", type: "Work", href: ticketLink(t), title: t.title, text: t.ask, at: t.at }));
    const agents = data.people.filter(p => has(`${p.name} ${p.project}`, words)).map(p => ({ kind: "agent", type: "Agent", href: `/apps/company/${p.id}`, title: p.name, text: p.project, at: p.at }));
    return { mode: "words", state: "ready", at: iso(), items: [...tickets, ...agents] };
  }
  if (path === `${prefix}/pins/chat`) return { items: data.people.filter(p => p.pinned).map(p => p.id) };
  if (path === `${prefix}/conversations`) {
    const person = query.get("person");
    return { conversations: data.conversations.filter(thread => !person || thread.owner === person || thread.cc.some(p => p.id === person)), unread: 0 };
  }
  if (path === `${prefix}/controls`) return { ...speed(data), tools: tools(data.now), checkedAt: data.now, providers: providers.map((provider, i) => ({
    ...provider, configured: true, health: { state: "passed", at: data.now, fresh: true, source: "Sample workspace" },
    latestResult: { person: data.people[i].name, at: data.now, state: data.people[i].working ? "running" : "completed", source: "Thread" },
    latestSuccess: { person: data.people[i].name, at: data.start - 120000 },
    recovery: [{ person: data.people[i].name, state: "recovered", attempts: 1, at: data.start - 1200000 }],
  })) };
  if (path === `${prefix}/controls/models`) return modelControls(data);
  if (path === `${prefix}/controls/compaction`) return {
    canSave: false,
    providers: modelControls(data).providers.map(({ id, name, catalog }) => ({
      provider: id, name, employees: employees(data).filter(p => p.provider === id), revision: 1, timing: "Applies on the next turn.",
      models: catalog.map(model => ({ ...model, min: 20_000, max: 180_000, tokens: 120_000, windowMax: 200_000, percent: 60 })),
    })),
  };
  if (path === `${prefix}/controls/compaction/employees`) return { employees: employees(data) };
  if (path === prefix + "/github") return github(data);
  if (path === prefix + "/google") return { state: "connected", clientSaved: true, checkedAt: data.now, checks: { gmail: true, calendar: true }, connections: ["Gmail", "Calendar"] };
  if (path === prefix + "/mcp") return { servers: tools(data.now), canManage: false };
  if (path === "/api/storage/company") return { at: data.now, preview: true, complete: true, drive: { free: 89e9, total: 256e9 },
    groups: ["Release bundles", "Review screens", "Run logs"].map((name, i) => ({ id: "group-" + i, name, bytes: 860000000 / (i + 1), keep: "Retain the last seven days.",
      growth: { from: new Date(data.start - 86400000).toISOString(), to: iso(), bytes: 4600000 } })) };
  if (path === `${prefix}/models`) return models(data);
  if (path === `${prefix}/review`) return review(data);
  if (path === `${prefix}/health`) return health(data);
  if (path === `${prefix}/upgrades`) return upgrades(data);
  if (path === `${prefix}/map`) return flowMap();
  if (path === `${prefix}/picture`) return picture(data);
  if (path.startsWith("/api/library")) {
    const catalog = library(data);
    if (path === "/api/library") return catalog;
    const items = catalog.folders.filter(f => !query.has("in") || f.id === query.get("in")).flatMap(f => f.items);
    if (path === "/api/library/file") return items.find(i => i.path === query.get("p"));
    const q = (query.get("q") || "").toLowerCase();
    const hits = items.filter(i => has([i.title, i.what, i.text].join(" "), q));
    return { hits, q, total: hits.length };
  }
  if (path === "/api/status" || path === "/api/health") return { ok: true, connected: true, inbox: scheduler(data).waiting.length };
  if (path === "/api/apps" || path === "/api/shortcuts") return [{ id: "company", name: "Corp", href: "/apps/company/S59" }];
  if (path === "/api/inbox" || path === "/api/inbox/asks") {
    const items = scheduler(data).waiting.map(w => ({ id: w.ticket.id, type: "ask", title: w.ticket.title, text: w.on, href: w.href, at: w.ticket.at, person: w.person }));
    return { needsYou: items, recent: items, needsYouCount: items.length, inboxCount: items.length, items, unread: items.length };
  }
  if (path === "/api/inbox/mail") return { items: data.conversations, unread: 1 };
  if (path === "/api/usage/limits") {
    const [codex, claude] = scheduler(data).budgets;
    return { codex: { weekly: codex.used }, claude: { weekly: claude.used } };
  }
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
    const person = data.people.find(p => p.id === body.id);
    if (!person) return missing();
    person.pinned = body.on;
    changed(peoplePath, `${peoplePath}/${body.id}/chat`);
    return json({ ok: true, pinned: body.on });
  }
  if (path === `${prefix}/speed`) {
    if (Number.isInteger(body.crew)) data.crew = Math.max(1, Math.min(8, body.crew));
    if (Array.isArray(body.priorities)) {
      data.priorities = body.priorities;
      const rank = ticket => data.priorities.indexOf(ticket.project);
      const line = data.tickets.filter(t => t.stage === "line").sort((a, b) => rank(a) - rank(b) || b.movedAt - a.movedAt);
      data.tickets = [...line, ...data.tickets.filter(t => t.stage !== "line")];
    }
    changed(`${prefix}/scheduler`, path, workPath);
    return json(speed(data));
  }
  const answer = path.match(/^\/api\/company\/people\/(S\d+)\/questions\/([^/]+)\/answer$/);
  if (answer) {
    const t = data.tickets.find(t => t.owner.id === answer[1] && t.id === answer[2] && t.stage === "needs");
    const choice = body.answers?.decision?.[0];
    if (!t || !choice) return missing();
    comment(t, { name: "You", id: "kaush" }, choice, new Date(data.now).toISOString());
    t.userChanged = true;
    t.owner.unread = 0;
    move(t, "line", data.now);
    finish(data, t.owner, "Decision saved on “" + t.title + "” — " + choice + ". It’s back in Next.");
    changed(peoplePath, peoplePath + "/" + t.owner.id + "/chat", workPath, workPath + "/" + t.id, prefix + "/scheduler", prefix + "/ships");
    return json({ ok: true });
  }
  const ticketAction = path.match(/^\/api\/company\/work\/([^/]+)\/(level|place|cancel|wake|plan|queue|next|reopen)$/);
  if (ticketAction) {
    const [, id, action] = ticketAction;
    const index = data.tickets.findIndex(t => t.id === id);
    if (index < 0) return missing();
    const ticket = data.tickets[index];
    const states = { queue: ["line", "queued"], cancel: ["closed", "cancelled"], wake: ["working", "working"], plan: ["planning", "planning"], next: ["line", "next"], reopen: ["line", "queued"] };
    if (action === "level") ticket.level = body.level;
    else if (action === "place") {
      const [moved] = data.tickets.splice(index, 1);
      const before = data.tickets.findIndex(t => t.id === body.before);
      data.tickets.splice(before < 0 ? data.tickets.length : before, 0, moved);
    } else {
      const [stage, state] = states[action];
      move(ticket, stage, data.now);
      ticket.state = state;
      if (action === "wake") {
        ticket.owner.paused = false;
        step(data, ticket.owner, "read", ticket.title, ticket.ask);
      }
      if (action === "next") {
        for (const t of data.tickets) delete t.priority;
        ticket.priority = "next";
        data.tickets.splice(index, 1);
        data.tickets.unshift(ticket);
      }
    }
    ticket.userChanged = true;
    ticket.at = new Date(data.now).toISOString();
    ticket.movedAt = data.now;
    changed(workPath, `${workPath}/${id}`, `${prefix}/scheduler`, peoplePath, `${prefix}/ships`);
    return json({ ok: true, ticket });
  }
  if (path === workPath && typeof body.ask === "string" && body.ask.trim()) {
    const title = (body.title || body.ask).trim().slice(0, 100);
    const owner = data.people.find(person => person.id === body.owner || person.id === body.ownerId) || data.people[0];
    const t = makeTicket(title, body.ask, owner.project, owner, body.planning ? "planning" : "line", data.now, "");
    Object.assign(t, { id: `${t.at.slice(0, 10)}-request-${Date.now()}`, level: body.level || "normal", userChanged: true, asked: t.at, workedMs: 0 });
    data.tickets.unshift(t);
    changed(workPath, `${prefix}/scheduler`);
    return json({ ok: true, id: t.id, ticket: t });
  }
  if ([`${prefix}/conversations`, `${prefix}/mail/send`].includes(path) && typeof body.text === "string" && body.text.trim()) {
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
    const ticket = data.tickets.find(t => t.id + "-ticket" === body.conversation);
    if (ticket) {
      comment(ticket, { name: "You", id: "kaush" }, message.text, at);
      changed(workPath, workPath + "/" + ticket.id);
    }
    changed(prefix + "/conversations", prefix + "/mail");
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
    data.replies.delete(person.id);
    finish(data, person);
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
