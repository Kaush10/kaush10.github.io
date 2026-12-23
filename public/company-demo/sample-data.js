import { buildPast } from "./history.js";
import { advance, openShow } from "./replay.js";
import { finish, iso, minute, providerOf, say, step, workHref } from "./records.js";
import { takes } from "./recorded/show.js";

const day = 1440 * minute;

const roster = [
  ["S59", "Mara Ellis", "builder", "Field Notes", "gpt-6.1-sol"],
  ["S60", "Inez Park", "designer", "Field Notes", "claude-opus-4-7"],
  ["S61", "Jules Reed", "reviewer", "Field Notes", "gpt-6.1-sol"],
  ["S62", "Eli Santos", "builder", "Northline", "gpt-6.1-sol"],
  ["S65", "Remy Hale", "builder", "Reading Room", "claude-sonnet-4-6"],
  ["S66", "Ari Nolan", "researcher", "Field Notes", "claude-opus-4-7"],
  ["S67", "Sofia Voss", "builder", "Reading Room", "gpt-6.1-sol"],
  ["S68", "June Kim", "reviewer", "Field Notes", "claude-sonnet-4-6"],
  ["S69", "Nico Vale", "builder", "Northline", "gpt-6.1-sol"],
  ["S70", "Ada Rowan", "designer", "Reading Room", "claude-opus-4-7"],
  ["S75", "Sam Idris", "builder", "Field Notes", "gpt-6.1-sol"],
  ["S86", "Wren Moss", "reviewer", "Northline", "claude-sonnet-4-6"],
];

const fileOf = project => ({ "Field Notes": "notebook.ts", Northline: "station.ts", "Reading Room": "shelf.ts" })[project];

export function createSampleData(start = Date.now()) {
  const people = roster.map(([id, name, role, project, model], i) => ({
    id, name, role, project, area: project,
    brain: { instanceId: model.startsWith("gpt") ? "codex" : "claudeAgent", model, effort: "high" },
    picture: true, status: "active", threadId: `10000000-0000-4000-8000-${String(i + 1).padStart(12, "0")}`,
    unread: 0, mailSent: 0, working: false, tokens: 16_000 + 900 * i, compactions: 0,
  }));
  const data = { start, now: start, elapsed: 0, people, crew: 5, priorities: [], tickets: [], releases: [], runs: [], run: null,
    chats: new Map(people.map(p => [p.id, []])), conversations: [], touched: new Set(), receipts: new Map(), replies: new Map() };
  buildPast(data, new Set(takes.map(take => take.slug)));
  openShow(data);
  data.touched.clear();
  return data;
}

export function updateSampleData(data, time = Date.now()) {
  const until = Math.floor((time - data.start) / 2000) * 2;
  while (data.elapsed < until) {
    data.elapsed += 2;
    data.now = data.start + data.elapsed * 1000;
    advance(data);
  }
}

export function respond(data, person, text, eventId, notify) {
  const ticket = data.tickets.find(t => t.owner === person && t.stage === "working") || data.tickets.find(t => t.owner === person);
  const subject = text.trim().slice(0, 90);
  const check = /phone|mobile|width|layout/i.test(text) ? ["Compare the narrow layout", "The 360 px check keeps the action in view."] :
    /test|check|fail/i.test(text) ? ["Run the whole suite again", "The whole suite passes, and nothing was skipped that wasn’t skipped before."] :
    ["Read the latest ticket update", ticket.ownerNote || ticket.ask];
  person.paused = false;
  finish(data, person);
  say(data, person, text, { kind: "kaush", eventId, id: eventId, fresh: true });
  step(data, person, "search", "Find the matching ticket", subject);
  const actions = [
    () => step(data, person, "read", "Read " + fileOf(ticket.project), ticket.ask),
    () => step(data, person, "check", check[0], ticket.title),
    () => finish(data, person, `I checked “${subject}” against **${ticket.title}**. ${check[1]}`),
  ];
  data.replies.set(person.id, actions);
  notify();
  const next = () => {
    if (data.replies.get(person.id) !== actions || person.paused) return;
    actions.shift()();
    notify();
    if (actions.length) setTimeout(next, 1400);
    else data.replies.delete(person.id);
  };
  setTimeout(next, 1400);
}

export const providerNames = { chatgpt: "ChatGPT", claude: "Claude" };
export const sum = values => values.reduce((total, value) => total + value, 0);
export const spentOf = run => sum(run.claude) + sum(run.chatgpt);

// Six stages of going live, in the words the release room knows.
const restartStages = ["validate selection/imports", "verify selected snapshot", "link server imports", "read managed release history", "hand over beside the serving release", "wait for selected health"];
// Browser tests arrive in clumps, the unit tests all at once.
const testsDone = (share, total) => Math.min(total, Math.floor(total * Math.min(1, share + Math.sin(share * 19) * 0.03 * (1 - share))));

function runningRelease(data, now) {
  const { running } = data.show;
  if (!running) return null;
  const { ticket, row, start, plan, end } = running, { owner } = ticket;
  const marks = [start + plan.build], after = ms => marks.push(marks.at(-1) + ms);
  [plan.tests, plan.routes, plan.live, plan.health].forEach(after);
  const [built, tested, routed, live, healthy] = marks;
  const step = now < built ? "build" : now < tested ? "tests" : "going live";
  const back = plan.back && now >= healthy;
  const said = [[start, `Building ${row.commit}`], [built, `Running ${row.total} checks`], [tested, `${row.passed} of ${row.total} checks passed`],
    [routed, "Every page answered"], [live, "Asking the new version who it is"],
    [healthy, plan.back ? "A returning reader’s highlight is missing" : "Health check answered", plan.back && "bad"], ...(plan.back ? [[healthy + 2000, `Restoring ${row.restored}`, "back"]] : [])];
  const trail = said.filter(([at]) => at <= now).map(([at, text, tone]) => ({ at, text, ...(tone && { tone }) }));
  const stages = restartStages.map((stage, i) => {
    const startedAt = routed + i * plan.live / 6, endedAt = startedAt + plan.live / 6;
    return { stage, startedAt, endedAt: now >= endedAt ? endedAt : undefined };
  });
  if (plan.back) stages.push({ stage: "restoring previous release", startedAt: healthy, endedAt: now >= end ? end : undefined });
  return {
    commit: row.commit, from: owner, tickets: [ticket], model: owner.brain.model, step, startedAt: start, queuedAt: running.at, trail, stepAt: trail.at(-1).at,
    stage: back ? "restoring previous release" : undefined,
    usual: { build: plan.build, tests: plan.tests, verify: plan.routes, restart: plan.live, health: plan.health },
    build: { files: 42, endedAt: now >= built ? built : undefined },
    testProgress: now < built ? null : { startedAt: built, finishedAt: now >= tested ? tested : undefined,
      completed: testsDone((now - built) / plan.tests, row.total), total: row.total, failures: 0 },
    verify: now < tested ? undefined : { passes: [{ mine: true, startedAt: tested, endedAt: now >= routed ? routed : undefined, total: 6, done: Math.min(6, Math.floor((now - tested) * 6 / plan.routes)) }] },
    restart: { stages: stages.filter(row => row.startedAt <= now) },
    healthProgress: { steps: [["restart", routed, live], ["health", live, healthy]].filter(([, startedAt]) => startedAt <= now).map(([id, startedAt, endedAt]) => ({
      id, startedAt, endedAt: now >= endedAt ? endedAt : undefined, state: now < endedAt ? "running" : id === "health" && plan.back ? "failed" : "passed" })) },
  };
}

function incidents(data) {
  return data.releases.filter(row => row.outcome !== "shipped").slice(0, 6).map(row => {
    const [ticket] = row.tickets, fixed = data.releases.findLast(next => next.at > row.at && next.outcome === "shipped" && next.tickets[0] === ticket);
    const attempts = data.releases.filter(next => next.tickets[0] === ticket && next.at >= row.at);
    return { id: "incident-" + row.releaseId + row.at, title: row.outcome === "rolled back" ? `${ticket.project} went back to ${row.restored}` : `${ticket.title}: the release stopped`,
      since: row.at, resolvedAt: fixed?.at, detail: row.outcome === "rolled back" ? "The health check opens the app as a returning reader. Their highlight was gone, so the line put the previous version back." : `${row.failedTests.length} older browser tests ran out of time on a busy build machine. The previous version stayed live.`,
      changes: [ticket], repair: fixed && ticket, attempts };
  });
}

export function releaseBoard(data, now = data.now) {
  const { releases: history, show } = data, latest = history.find(row => row.outcome === "shipped"), running = runningRelease(data, now);
  const waiting = show.line.map(({ ticket, row, at }) => ({ requestId: ticket.id, from: ticket.owner, commit: row.commit, tickets: [ticket], at, priority: ticket.level }));
  return {
    at: now, live: { commit: latest.commit, at: latest.at }, liveReceipt: latest, history, running, waiting,
    gates: { canSave: false, releaseTests: true }, incidents: incidents(data),
    afterTests: { status: "passed", completed: latest.checks.testCount, total: latest.checks.testCount, lastFinishedAt: latest.at },
    waits: { known: true, clear: !running && !waiting.length, waiting: waiting.length, running: running ? 1 : 0, rows: running ? [{
      key: "sample-release", lane: "Release", state: "run", job: running.step, ms: now - running.startedAt, usualMs: show.running.end - show.running.start,
      who: running.from, ticket: running.tickets[0], waiters: waiting.map(w => ({ who: w.from, ticket: w.tickets[0], job: "Build" })),
    }] : [] },
  };
}

export function events(data) {
  const current = { id: "archive", title: "Archive reviewed screenshots", action: { kind: "screenshots", href: "/apps/company/settings/storage" },
    status: "scheduled", startAt: data.start + 60 * minute, readAt: data.now, finishing: [] };
  const recent = [{ ...current, id: "last-archive", startAt: data.start - day, status: "done",
    result: { summary: "Archived 16 reviewed screens", at: iso(data.start - day + minute) } }];
  return { current, recent, events: [current, ...recent], canSave: false };
}

export function heartbeat(data, { to = data.now, hours = 3 } = {}) {
  const step = 5 * minute, from = Math.floor((to - hours * 60 * minute) / step) * step, count = Math.ceil((to - from) / step);
  const lanes = data.runs.flatMap(run => run.lanes).filter(lane => (lane.end ?? data.now) > from && lane.start < to);
  return {
    from, to, step, more: from > data.runs.at(-1).start,
    busy: Array.from({ length: count }, (_, i) => {
      const a = from + i * step, b = Math.min(a + step, to);
      return new Set(lanes.filter(lane => lane.start < b && (lane.end ?? b) >= a).map(lane => lane.staff)).size;
    }),
    ships: data.releases.filter(row => row.at >= from && row.at < to).map(row => ({ at: row.at, outcome: row.outcome, title: row.tickets[0].title, href: workHref(row.tickets[0]) })),
  };
}

export function scheduler(data) {
  const { now, crew, tickets, people } = data, active = people.filter(p => p.working);
  const asks = [...data.asks.values()].flat().filter(ask => !ask.closed);
  const week = provider => sum(data.runs.filter(run => run.start > now - 7 * day).map(run => sum(run[provider])));
  return {
    at: now, crew,
    seats: active.map(person => ({
      person, ticket: tickets.find(t => t.owner === person && t.stage === "working") || tickets.find(t => t.owner === person),
      provider: providerOf(person), since: Date.parse(person.workingSince), model: person.brain.model, brain: person.brain, state: "working",
    })),
    next: tickets.filter(t => t.stage === "line").slice(0, 6).map(ticket => ({ ticket, to: ticket.owner, why: "seat", readySince: ticket.movedAt })),
    waiting: [
      ...asks.map(ask => ({ person: ask.person, ticket: ask.ticket, wake: "kaush", on: ask.blocked.question, at: Date.parse(ask.at), href: "/apps/company/" + ask.person.id })),
      ...tickets.filter(t => t.stage === "needs").map(ticket => ({ person: ticket.owner, ticket, wake: "kaush", on: ticket.ownerNote, at: ticket.movedAt, href: "/apps/company/" + ticket.owner.id })),
    ],
    idle: people.filter(p => !p.working), parked: [], event: events(data).current,
    budgets: Object.entries(providerNames).map(([provider, name]) => ({ name, used: Math.min(85, Math.round(week(provider) * 1.4)), cap: 85, resets: data.start + 3 * day })),
    windDown: { runningTurns: active.length, estimateMs: 55_000 },
    heartbeat: heartbeat(data),
  };
}
