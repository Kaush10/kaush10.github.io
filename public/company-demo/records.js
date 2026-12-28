// The verbs that change the sample workspace. The past is built with the same
// ones the live show uses, so every room reads one set of facts.
export const minute = 60_000;
export const day = 1440 * minute;
export const iso = time => new Date(time).toISOString();
export const providerOf = person => person.brain.instanceId === "codex" ? "chatgpt" : "claude";
export const roleName = role => role[0].toUpperCase() + role.slice(1);
export const workHref = ticket => "/apps/company/work/" + ticket.id;

const people = "/api/company/people";
const work = "/api/company/work";
export const compactAt = 120_000;

// Rooms refetch only what changed since the last tick.
export function touch(data, ...paths) {
  for (const path of paths) data.touched.add(path);
}
const touchChat = (data, p) => touch(data, people, `${people}/${p.id}/chat`);
export const touchTicket = (data, ticket) => touch(data, work, `${work}/${ticket.id}`, "/api/company/scheduler");

export function makeTicket({ slug, title, ask, project, owner, stage, at, asked = at, suffix = "", ...rest }) {
  return {
    id: `${iso(asked).slice(0, 10)}-${slug}${suffix}`, slug, title, ask, body: ask, project, area: project, owner,
    stage, state: stage === "line" ? "queued" : stage, kind: "feature", cls: "feature", level: "normal",
    modelLabel: owner.brain.model, effort: owner.brain.effort, source: { kind: "you", name: "You", label: "You" },
    at: iso(at), asked: iso(asked), since: iso(asked), movedAt: at, liveAt: null, workedMs: 0, line: ask, ownerNote: "",
    history: [{ kind: "asked", text: "Request opened", at: iso(asked) },
      { kind: "assigned", who: owner, text: `Assigned to ${owner.name}`, at: iso(asked + 40_000) }],
    comments: [], updates: [{ at: iso(asked), text: ask }], shipments: [], shots: [], ...rest,
  };
}

export function comment(data, ticket, who, text) {
  const at = iso(data.now);
  ticket.comments.push({ who, text, at });
  ticket.updates.push({ at, text });
  Object.assign(ticket, { at, ownerNote: text });
  touchTicket(data, ticket);
}

const moves = { working: "Started work", line: "Added to Next", needs: "Waiting for your answer", shipped: "Released" };

export function move(data, ticket, stage) {
  const at = iso(data.now);
  Object.assign(ticket, { stage, state: stage === "line" ? "queued" : stage, at, movedAt: data.now });
  if (stage === "shipped") ticket.liveAt = at;
  ticket.history.push({ at, kind: stage, text: moves[stage] || stage });
  touchTicket(data, ticket);
}

// The staff list shows one line of a message, so its markup goes.
const plain = text => text.replace(/!\[[^\]]*\]\([^)]*\)/g, "").replace(/\*\*|`/g, "").replace(/\s+/g, " ").trim();

export function say(data, p, text, extra = {}) {
  const items = data.chats.get(p.id), at = iso(data.now);
  const item = { id: `${p.id}-${items.length}`, at, kind: "them", text, ...extra };
  items.push(item);
  Object.assign(p, { at, last: { at, text: plain(text), mine: item.kind === "kaush" } });
  touchChat(data, p);
  return item;
}

export function log(data, p, item) {
  const items = data.chats.get(p.id);
  items.push({ id: `${p.id}-${items.length}`, at: iso(data.now), ...item });
  touchChat(data, p);
  return items.at(-1);
}

export const openTurn = (data, p) => data.chats.get(p.id).findLast(item => item.active);

// A long log costs more context than a one-line note.
const weight = { think: 1100, read: 2600, search: 900, edit: 2100, run: 1500, check: 1900, look: 2300, mail: 700, save: 500, ship: 1300, agent: 1600 };

// The show plays hours of work in minutes, so a live step costs what keeps the hourly rate believable.
const price = 1 / 410_000;

function spend({ run, now }, provider, usd) {
  const slot = Math.floor((now - run.start) / run.bin);
  for (const bins of [run.claude, run.chatgpt]) while (bins.length <= slot) bins.push(0);
  run[provider][slot] += usd;
}

export function step(data, p, kind, label, detail = "", extra) {
  const at = iso(data.now);
  let turn = openTurn(data, p);
  if (!turn) {
    turn = log(data, p, { kind: "work", active: true, model: p.brain.model, effort: p.brain.effort, steps: [], subagents: [], tokens: 0, usd: 0 });
    p.workingSince = at;
    p.ended = null;
    data.run?.lanes.push({ staff: p.id, start: data.now, end: null });
  }
  const item = { kind, at, label, detail, ...extra };
  turn.steps.push(item);
  const tokens = (weight[kind] || 1000) + label.length * 9 + detail.length * 11;
  p.tokens += tokens;
  turn.tokens += tokens;
  turn.contextTokens = p.tokens;
  turn.usd += tokens * price;
  if (data.run) spend(data, providerOf(p), tokens * price);
  Object.assign(p, { at, working: true, last: { at, text: label, mine: false } });
  touchChat(data, p);
  touch(data, "/api/company/scheduler");
  return item;
}

export function finish(data, p, text, extra) {
  const turn = openTurn(data, p);
  if (turn) {
    Object.assign(turn, { active: false, end: iso(data.now), duration: data.now - Date.parse(turn.at) });
    delete turn.compacting;
    const lane = data.run?.lanes.findLast(row => row.staff === p.id && row.end == null);
    if (lane) lane.end = data.now;
  }
  Object.assign(p, { working: false, workingSince: null, finishedAt: iso(data.now), ended: { state: "done", at: iso(data.now) } });
  touchChat(data, p);
  touch(data, "/api/company/scheduler");
  return text ? say(data, p, text, extra) : turn;
}

export function compact(data, p, summary) {
  const before = p.tokens;
  p.tokens = 18_000 + Math.round(summary.length * 1.4);
  p.compactions = (p.compactions || 0) + 1;
  log(data, p, { kind: "compacted", before, after: p.tokens, summary: summary.replaceAll("`", "") });
  touch(data, "/api/company/controls/compaction/employees");
}

// A letter lands in the thread, the sender’s chat and each reader’s chat.
export function send(data, letter) {
  const at = iso(data.now), person = id => data.people.find(p => p.id === id);
  const from = person(letter.from), to = person(letter.to), cc = (letter.cc || []).map(person);
  const ticket = data.tickets.find(t => t.slug === letter.ticket);
  let thread = data.conversations.find(row => row.letters.has(letter.reply));
  if (!thread) {
    thread = { id: letter.id, letters: new Set(), topic: letter.topic, owner: to.id, ownerName: to.name, cc: [from, ...cc], at, messages: [],
      ...(ticket && { work: { owner: to.id, ownerName: to.name, state: ticket.liveAt ? "done" : "accepted", result: ticket.liveAt ? ticket.ownerNote : "" } }) };
    data.conversations.push(thread);
  }
  thread.letters.add(letter.id);
  thread.messages.push({ id: letter.id, sender: from, from: from.name, at, text: letter.text });
  thread.updatedAt = at;
  from.mailSent++;
  const sent = log(data, from, { kind: "mail-out", id: letter.id, to: to.name, toId: to.id, text: letter.text, delivery: "delivered" });
  const received = [to, ...cc].filter(p => p !== from).map(p => ({ p, item: log(data, p, { kind: "mail-in", id: letter.id, from: from.name, fromId: from.id, title: letter.topic, text: letter.text, ...(p !== to && { fyi: true }) }) }));
  touch(data, "/api/company/conversations", "/api/company/mail");
  return { sent, received };
}

// The release room names its phases differently from the sample apps’ own log.
const phase = { build: ["Build", "build"], tests: ["tests", "tests"], routes: ["Pages", "verify"], "going live": ["Switch over", "restart"], health: ["going live", "health"] };

export function release(data, ticket, row) {
  const at = data.now, { commit, outcome, ms, steps } = row;
  const live = outcome === "shipped", back = outcome === "rolled back", failures = row.failures || [];
  const said = { build: `Built ${commit}`, tests: `${row.passed} of ${row.total} checks passed`, routes: "Every page answered",
    "going live": `Switched to ${commit}`, health: live ? "Health check answered" : "A returning reader’s highlight is missing" };
  let clock = at - ms;
  const trail = Object.entries(steps).map(([step, spent]) => ({ at: clock += spent, text: said[step] }));
  trail.push({ at, ...(live ? { text: "Release is live", tone: "done" } : back ? { text: `${row.restored} is live again`, tone: "back" } : { text: "Release stopped", tone: "stall" }) });
  const record = {
    at, startedAt: at - ms, queuedAt: at - ms - row.wait, ms, commit, outcome, from: ticket.owner, tickets: [ticket], model: ticket.owner.brain.model,
    releaseId: `release-${commit}-${at}`, message: row.message, why: row.why, trail, restored: row.restored, failedTests: failures,
    failedStep: row.failedStep && phase[row.failedStep][0], steps: Object.entries(steps).map(([step, ms]) => ({ step: phase[step][0], ms })),
    phases: Object.fromEntries(Object.entries(steps).map(([step, ms]) => [phase[step][1], ms])),
    checks: { lane: "full", status: failures.length ? "failed" : "passed", testCount: row.total, failures, newFailures: failures },
  };
  data.releases.unshift(record);
  if (live) ticket.shipments.push({ at: iso(at), commit, text: `${row.total} checks passed` });
  else ticket.history.push({ at: iso(at), kind: "note", text: back ? `Rolled back to ${row.restored}` : `Release stopped at ${row.failedStep}`, detail: row.message });
  touch(data, "/api/company/ships", "/api/company/runs", "/api/company/heartbeat", "/api/company/picture");
  touchTicket(data, ticket);
  return record;
}
