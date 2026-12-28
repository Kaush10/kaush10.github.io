import { comment, finish, makeTicket, move, providerOf, roleName, touch, touchTicket, workHref } from "./records.js";
import { setAside, settleAsk, wake } from "./replay.js";
import { events, heartbeat, releaseBoard, scheduler } from "./sample-data.js";
import { efficiency, improvement, longRuns, models, review, runRow, weekSpend } from "./sample-runs.js";
import { flowMap, github, health, library, machine, picture, roles, tools, upgrades } from "./sample-rooms.js";
import desks from "./recorded/desks.js";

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
const you = { id: "kaush", name: "You" };

function speed(data) {
  const state = scheduler(data);
  const providers = state.budgets.map(b => ({ ...b, unit: "%", budget: b.cap, resetsAt: b.resets, state: "available" }));
  return { crew: data.crew, crewMin: 1, crewMax: 8, canSave: true, releaseTests: true, providers,
    working: state.seats.map(s => ({ ...s.person, provider: s.provider })),
    waiting: state.next.map(s => ({ name: s.to.name, what: s.ticket.title, why: "Waiting for a seat" })),
    chatgptReset: { stopAt: 85 }, areas: [...new Set(data.people.map(p => p.project))], priorities: data.priorities };
}
const has = (text, query) => text.toLowerCase().includes(query);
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
    roles: [...new Set(data.people.map(p => p.role))].map(id => ({ id, name: roleName(id), saved: data.people.find(p => p.role === id).brain })),
  };
}

function chat(data, id, limit = Infinity) {
  const person = data.people.find(p => p.id === id);
  if (!person) return null;
  const all = data.chats.get(id), items = all.slice(-limit), { plan } = person;
  const questions = data.tickets.filter(t => t.stage === "needs" && t.owner === person).map(t => ({
    id: t.id, threadId: person.threadId, questions: [{ id: "decision", header: t.title, question: t.ownerNote,
      options: [{ label: "Approve" }, { label: "Keep the current behavior" }], allowCustomAnswer: true }],
  }));
  return {
    person, items, questions, earlier: all.length - items.length, pins: [], pinnedChat: !!person.pinned, asks: data.asks.get(id),
    taskPlanSupported: !!plan, taskPlan: plan && {
      active: person.working, currentIndex: plan.at, completed: plan.at, total: plan.steps.length,
      steps: plan.steps.map((text, i) => ({ id: "step-" + i, text, status: i < plan.at ? "completed" : i === plan.at ? "running" : "pending" })),
    },
    thread: { id: person.threadId, status: person.working ? "running" : "idle" },
    model: { brain: person.brain, choice: person.brain, confirmed: true, source: person.brain.instanceId, state: person.working ? "running" : "idle" },
  };
}

function helperChat(data, id, child) {
  const helper = data.helpers.get(child);
  if (helper?.p.id !== id) return null;
  const { row, script, steps } = helper, done = row.state === "done";
  return {
    subagent: { ...row, result: done ? script.result : null }, questions: [],
    items: [{ kind: "asked", at: row.start, text: script.brief }, { id: child + "-work", kind: "work", at: row.start, active: !done, model: row.model, effort: helper.p.brain.effort, steps, subagents: [], ...(done && { end: row.end, duration: row.ms }) },
      ...(done ? [{ kind: "said", at: row.end, text: script.result }] : [])],
  };
}

function summary(data) {
  const items = data.tickets.map((ticket, linePosition) => ({ ...ticket, ownerWorking: ticket.owner.working, linePosition }));
  const today = new Date(data.now).toDateString(), isToday = t => new Date(t.liveAt).toDateString() === today;
  const flow = Object.fromEntries(["needs", "line", "working", "shipped"].map(stage => {
    const group = items.filter(t => t.stage === stage);
    const faces = [...new Map(group.filter(t => t.owner).map(t => [t.owner.id, t.owner])).values()];
    return [stage, { count: (stage === "shipped" ? group.filter(isToday) : group).length, total: group.length, faces: faces.slice(0, 4) }];
  }));
  flow.line.planning = items.filter(t => t.state === "planning").length;
  return {
    items, flow, at: new Date(data.now).toISOString(),
    counts: Object.fromEntries(["needs", "line", "working", "shipped"].map(stage => [stage, items.filter(t => t.stage === stage).length])),
  };
}

function employees(data) {
  return data.people.map(p => {
    const last = data.chats.get(p.id).findLast(item => item.kind === "compacted");
    return { id: p.id, name: p.name, picture: p.picture, provider: p.brain.instanceId, tokens: p.tokens, label: p.brain.model, state: last ? "applied" : "ready",
      evidence: last ? `${Math.round(last.before / 1000)}k down to ${Math.round(last.after / 1000)}k at the last save` : "Hasn’t needed it yet", reason: "Compacts at 120k tokens" };
  });
}

function profile(data, person) {
  const tickets = data.tickets.filter(t => t.owner === person).sort((a, b) => b.at.localeCompare(a.at));
  const notes = tickets.map(t => ({ at: t.at, text: t.ownerNote || t.ask })), usd = weekSpend(data).get(person.id) || 0, claude = providerOf(person) === "claude";
  const next = tickets.find(t => !t.liveAt) || tickets[0];
  const files = [
    ["memory", desks[person.id]?.memory || notes.map(n => n.text).join("\n\n")],
    ["briefing", roles[person.role]],
    ["startup", `${person.name} · ${person.project} · ${roleName(person.role)}\n\nRead your mail and what others have shipped since your last ticket before picking up “${next.title}”.\n\n${next.ask}`],
  ].map(([key, text]) => ({
    key, text, path: `${person.id}/${key}.md`, bytes: new TextEncoder().encode(text).length,
    updated: person.at, budget: 8192, editable: false,
  }));
  const joined = Math.min(...data.runs.flatMap(run => run.lanes).filter(lane => lane.staff === person.id).map(lane => lane.start));
  return { tickets, notes, files, work: tickets.toReversed().map(t => ({ title: t.title, ref: t.id, at: t.at })), areas: [person.project],
    voice: notes[0].text, hiredAt: new Date(joined).toISOString(),
    shipped: tickets.filter(t => t.liveAt), context: { used: person.tokens, max: 200000, compactAt: 120000 },
    building: tickets.find(t => t.stage === "working"), cost: { codexUsd: claude ? 0 : usd, claudeUsd: claude ? usd : 0 } };
}

const areas = new Map([["jane", "Jane"], ["kaushos", "App"], ["zzz-automation", "Games"], ["pc-upkeep", "PC"], ["company", "Company"]]);

function read(path, query, data) {
  if (path === peoplePath) return { people: data.people, unread: data.people.reduce((sum, p) => sum + p.unread, 0), pinned: data.people.filter(p => p.pinned).map(p => p.id) };
  const personPath = path.match(/^\/api\/company\/people\/(S\d+)(?:\/(.+))?$/);
  if (personPath) {
    const [, id, sub] = personPath;
    const detail = chat(data, id, +query.get("limit") || undefined);
    if (!detail) return null;
    if (sub === "chat") return detail;
    if (sub?.startsWith("subagents/")) {
      let child;
      try { child = decodeURIComponent(sub.slice(10)); } catch { return null; }
      return helperChat(data, id, child);
    }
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
    return { owner, ownerWhy: "available in this workspace", area: areas.get(query.get("project")) ?? owner.project, kind: query.get("kind") || "feature", model: owner.brain.model, effort: "high" };
  }
  if (path === `${workPath}/intake`) return { filers: data.people.map(person => {
    const entries = data.tickets.filter(t => t.owner === person).map(t => ({ id: t.id, title: t.title, reason: t.ask, href: workHref(t) }));
    return { name: person.name, person, entries, filed: entries.length, folded: 0 };
  }) };
  if (path.startsWith(`${workPath}/`)) {
    const ticket = data.tickets.find(t => t.id === path.slice(workPath.length + 1));
    return ticket ? { ...ticket, ownerWorking: ticket.owner.working, journey: [
      ...ticket.history, ...ticket.comments.map(c => ({ kind: "note", who: c.who, at: c.at, text: c.who.name, detail: c.text })),
      ...ticket.shipments.map(row => ({ ...row, kind: "shipped", em: row.commit })),
    ].sort((a, b) => a.at.localeCompare(b.at)) } : null;
  }

  if (path === `${prefix}/runs`) return { at: iso(), runs: data.runs.map(run => runRow(data, run)), efficiency: efficiency(data) };
  if (path.startsWith(`${prefix}/runs/`)) {
    const run = data.runs.find(run => run.id === path.split("/").at(-1));
    return run && runRow(data, run);
  }
  if (path === `${prefix}/long-runs`) return longRuns(data);
  if (path.startsWith(`${prefix}/long-runs/`)) return longRuns(data).records.find(run => run.id === path.split("/").at(-1));
  if (path.startsWith(`${prefix}/ships/`)) {
    if (path.endsWith("/waits")) return { waits: releaseBoard(data).waits };
    if (path.endsWith("/pc")) return { pc: machine(data) };
    return null;
  }
  if (path === `${prefix}/ships`) return releaseBoard(data);
  if (path === `${prefix}/scheduler`) return scheduler(data);
  if (path === `${prefix}/heartbeat`) {
    if (!query.has("before")) return heartbeat(data);
    const to = Number(query.get("before")), days = Number(query.get("days"));
    if (!Number.isSafeInteger(to) || to <= 0 || !Number.isInteger(days) || days < 1 || days > 7) return null;
    return heartbeat(data, { to, hours: 24 * days });
  }
  if (path === `${prefix}/speed`) return speed(data);
  if (path === `${prefix}/events`) return events(data);
  if (path === `${prefix}/recovery-health`) return { checkedAt: data.now,
    history: [{ name: "Release line", event: "Second attempt passed", at: data.start - 1_830_000 }],
    providerHistory: [{ provider: "Claude", event: "recovered", at: data.start - 5_460_000 }], items: [
    { id: "demo-queue", name: "Work queue", tone: "ok", text: "Receiving updates" },
    { id: "demo-release", name: "Releases", tone: "ok", text: "Checks available" },
  ] };
  if (path === `${prefix}/improvement`) return improvement(data);
  if (path === `${prefix}/search`) {
    const words = (query.get("q") || "").trim().toLowerCase();
    const tickets = data.tickets.filter(t => has(`${t.title} ${t.ask}`, words)).map(t => ({ kind: "ticket", type: "Work", href: workHref(t), title: t.title, text: t.ask, at: t.at }));
    const agents = data.people.filter(p => has(`${p.name} ${p.project}`, words)).map(p => ({ kind: "agent", type: "Agent", href: `/apps/company/${p.id}`, title: p.name, text: p.project, at: p.at }));
    return { mode: "words", state: "ready", at: iso(), items: [...tickets, ...agents] };
  }
  if (path === `${prefix}/pins/chat`) return { items: data.people.filter(p => p.pinned).map(p => p.id) };
  if (path === `${prefix}/conversations`) {
    const person = query.get("person");
    return { conversations: data.conversations.filter(thread => !person || thread.owner === person || thread.cc.some(p => p.id === person) || thread.messages.some(m => m.sender?.id === person)), unread: 0 };
  }
  if (path === "/api/system/file") {
    const name = query.get("p"), doc = library(data).folders.flatMap(f => f.items).find(item => item.text && item.path.endsWith(name));
    return doc && { text: doc.text, modified: doc.updated };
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
  if (path.startsWith("/api/inbox/asks/")) return { items: data.asks.get(path.split("/").at(-1)) };
  if (path === "/api/inbox" || path === "/api/inbox/asks") {
    const items = scheduler(data).waiting.map(w => ({ id: w.ticket.id, type: "ask", title: w.ticket.title, text: w.on, href: w.href, at: w.ticket.at, person: w.person }));
    return { needsYou: items, recent: items, needsYouCount: items.length, inboxCount: items.length, items, unread: items.length };
  }
  if (path === "/api/inbox/mail") return { items: data.conversations, unread: 0 };
  if (path === "/api/usage/limits") {
    const [codex, claude] = scheduler(data).budgets;
    return { codex: { weekly: codex.used }, claude: { weekly: claude.used } };
  }
  return null;
}

function markNext(data, ticket) {
  for (const other of data.tickets) {
    if (other.state === "next") other.state = "queued";
    delete other.priority;
  }
  ticket.state = ticket.priority = "next";
}

function runAction(path, body, data, respond) {
  const personRead = path.match(/^\/api\/company\/people\/(S\d+)\/read$/);
  if (personRead) {
    const person = data.people.find(p => p.id === personRead[1]);
    if (!person) return missing();
    person.unread = 0;
    touch(data, peoplePath);
    return json({ ok: true });
  }
  if (path === `${prefix}/pins/chat`) {
    const person = data.people.find(p => p.id === body.id);
    if (!person) return missing();
    person.pinned = body.on;
    touch(data, peoplePath, `${peoplePath}/${body.id}/chat`);
    return json({ ok: true, pinned: body.on });
  }
  const viewed = path.match(/^\/api\/company\/people\/(S\d+)\/proposal-viewed$/);
  if (viewed) {
    const person = data.people.find(p => p.id === viewed[1]), proposal = person?.proposals?.find(p => p.url === body.url);
    if (!proposal) return missing();
    proposal.viewed = new Date(data.now).toISOString();
    person.proposals = person.proposals.filter(p => !p.viewed);
    touch(data, peoplePath, `${peoplePath}/${person.id}/chat`);
    return json({ ok: true });
  }
  const ask = path.match(/^\/api\/inbox\/([^/]+)\/act$/);
  if (ask) {
    const item = [...data.asks.values()].flat().find(row => row.id === ask[1]);
    if (body.action === "set-aside" || body.action === "reopen") {
      if (!item || item.closed) return json({ outcome: "gone" });
      const { person } = item;
      const aside = body.action === "set-aside";
      person.need.state = aside ? "set-aside" : "active";
      touch(data, peoplePath, `${peoplePath}/${person.id}/chat`, "/api/inbox", "/api/company/scheduler", "/api/company/picture");
      return json(aside ? { ok: true, outcome: "aside", undo: { id: item.id } } : { ok: true, outcome: "open" });
    }
    if (body.action !== "reply") return unavailable();
    const picked = item?.blocked.options?.[body.choice];
    const text = body.text || picked?.label || { approve: "Approve", decline: "Not now" }[body.act] || "";
    return settleAsk(data, ask[1], { act: body.act, text }) ? json({ ok: true }) : json({ error: "That question is already settled." }, 409);
  }
  if (path === `${prefix}/speed`) {
    if (Number.isInteger(body.crew)) data.crew = Math.max(1, Math.min(8, body.crew));
    if (Array.isArray(body.priorities)) {
      data.priorities = body.priorities;
      const rank = ticket => data.priorities.indexOf(ticket.project);
      const line = data.tickets.filter(t => t.stage === "line").sort((a, b) => rank(a) - rank(b) || b.movedAt - a.movedAt);
      data.tickets = [...line, ...data.tickets.filter(t => t.stage !== "line")];
    }
    touch(data, `${prefix}/scheduler`, path, workPath);
    return json(speed(data));
  }
  const answer = path.match(/^\/api\/company\/people\/(S\d+)\/questions\/([^/]+)\/answer$/);
  if (answer) {
    const t = data.tickets.find(t => t.owner.id === answer[1] && t.id === answer[2] && t.stage === "needs");
    const choice = body.answers?.decision?.[0];
    if (!t || !choice) return missing();
    comment(data, t, you, choice);
    t.userChanged = true;
    t.owner.unread = 0;
    move(data, t, "line");
    finish(data, t.owner, `Decision saved on **${t.title}**: ${choice}. It’s back in Next.`);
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
      if (action === "wake") wake(data, ticket);
      else {
        setAside(data, ticket);
        move(data, ticket, stage);
      }
      ticket.state = state;
      ticket.held = null;
      if (action === "next") {
        markNext(data, ticket);
        data.tickets.splice(index, 1);
        data.tickets.unshift(ticket);
      }
    }
    ticket.userChanged = true;
    ticket.at = new Date(data.now).toISOString();
    ticket.movedAt = data.now;
    touchTicket(data, ticket);
    return json({ ok: true, ticket });
  }
  if (path === workPath && typeof body.ask === "string" && body.ask.trim()) {
    const title = (body.title || body.ask).trim().slice(0, 100);
    const owner = data.people.find(person => person.id === body.owner || person.id === body.ownerId) || data.people[0];
    const kind = body.kind || "feature";
    const t = makeTicket({ slug: "request-" + crypto.randomUUID(), title, ask: body.ask, project: owner.project, owner,
      area: areas.get(body.project) ?? owner.project, kind, cls: kind, stage: body.planning ? "planning" : "line",
      at: data.now, level: body.level || "normal", userChanged: true });
    if (body.next) markNext(data, t);
    data.tickets.unshift(t);
    touchTicket(data, t);
    return json({ ok: true, id: t.id, ticket: t });
  }
  if ([`${prefix}/conversations`, `${prefix}/mail/send`].includes(path) && typeof body.text === "string" && body.text.trim()) {
    const person = data.people.find(p => p.id === body.to);
    if (!person) return missing();
    const at = new Date(data.now).toISOString();
    const id = body.eventId || crypto.randomUUID();
    const message = { id, from: "You", at, text: body.text.trim() };
    const ticket = data.tickets.find(t => t.id + "-ticket" === body.conversation);
    const thread = data.conversations.find(item => item.id === body.conversation);
    if (thread) {
      thread.messages.push(message);
      thread.updatedAt = at;
    } else {
      const cc = data.people.filter(p => Array.isArray(body.cc) && body.cc.some(name => typeof name === "string" && [p.id, p.name, p.name.split(" ")[0]].some(value => value.toLowerCase() === name.toLowerCase())));
      data.conversations.unshift({ id: ticket ? body.conversation : id, letters: new Set(), owner: person.id, ownerName: person.name, cc, topic: message.text.split("\n")[0].slice(0, 80), at, updatedAt: at, messages: [message] });
    }
    if (ticket) comment(data, ticket, you, message.text);
    touch(data, prefix + "/conversations", prefix + "/mail");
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
    clearTimeout(data.replies.get(person.id)?.timer);
    data.replies.delete(person.id);
    finish(data, person);
    return json({ ok: true });
  }
  return unavailable();
}

export function sampleFetch(getData, flush, respond, origin = window.location.origin) {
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
    const action = body.eventId ? JSON.stringify([url.pathname, body.eventId]) : new Headers(options.headers).get("X-KaushOS-Action");
    if (action && data.receipts.has(action)) return data.receipts.get(action).clone();
    const result = runAction(url.pathname, body, data, respond);
    flush();
    if (action && result.ok) data.receipts.set(action, result.clone());
    return result;
  };
}
