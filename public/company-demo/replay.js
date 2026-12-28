import { comment, compact, compactAt, finish, iso, log, makeTicket, move, openTurn, release, say, send, step, touch, touchTicket } from "./records.js";
import { announce, attemptsOf, land, letters, openTicket, pictures, propose, rest, showPage, writeUp } from "./history.js";
import desks from "./recorded/desks.js";
import { asks, backlog, helpers, opening, takes } from "./recorded/show.js";

const second = 1000;
const patience = 90 * second;
const intermission = 24 * second;
const chatPath = p => `/api/company/people/${p.id}/chat`;

const personOf = (data, id) => data.people.find(p => p.id === id);
const free = (data, p) => !p.paused && !data.replies.has(p.id);
const engaged = act => ["playing", "waiting"].includes(act.state);
// Someone between two turns of the same ticket still holds a seat.
const seated = data => data.people.filter(p => p.working || (!p.paused && data.show.acts.some(act => act.p === p && act.state === "playing"))).length;
// Nobody new starts in a seat that someone needs as soon as their helpers are done.
const nearlyBack = data => data.show.acts.filter(act => act.on === "helpers" && [...data.helpers.values()].every(h => h.act !== act || h.script.steps.length - h.i < 4)).length;

export function openShow(data) {
  data.asks = new Map(data.people.map(p => [p.id, []]));
  data.helpers = new Map();
  data.show = { round: 0, acts: [], line: [], running: null, post: [], idleSince: null };
  for (const row of backlog) {
    const { ago, stage, owner, note, ...facts } = row, p = personOf(data, owner);
    data.now = data.start - ago * 60 * second;
    const ticket = makeTicket({ ...facts, project: p.project, owner: p, stage, at: data.now });
    data.tickets.push(ticket);
    comment(data, ticket, p, note);
  }
  data.now = data.start;
  castRound(data);
  // Some people are already in the middle of something when the visitor walks in.
  const early = [];
  for (const [slug, beats, lead] of opening) {
    const act = data.show.acts.find(row => row.slug === slug);
    for (let i = 0; i < beats; i++) early.push([data.start - lead * second + lead * second * i / beats, act, i]);
  }
  for (const [time, act, i] of early.sort((a, b) => a[0] - b[0])) {
    data.now = time;
    if (!i) begin(data, act);
    advanceAct(data, act);
    advanceHelpers(data);
    advanceLine(data);
  }
  data.now = data.start;
}

function castRound(data) {
  const { show } = data, suffix = show.round ? `-${show.round + 1}` : "";
  show.acts = takes.map(({ slug, asked, beats, after, to }) => {
    const ticket = openTicket(data, slug, { asked: data.now - asked * (show.round ? 1 : 60) * second, suffix });
    ticket.held = after;
    return { slug, ticket, p: ticket.owner, to, beats, i: 0, due: data.now, state: "ready", attempts: [...attemptsOf(slug)] };
  });
  // The queue reads in the order people will pick it up.
  const order = new Map(show.acts.map((act, i) => [act.ticket, i]));
  const mine = data.tickets.filter(t => order.has(t)).sort((a, b) => order.get(a) - order.get(b));
  data.tickets = [...mine, ...data.tickets.filter(t => !order.has(t))];
}

function begin(data, act) {
  act.state = "playing";
  if (act.ticket.stage !== "working") move(data, act.ticket, "working");
}

// A request the recordings never saw still gets read and answered.
function improvise(data, ticket) {
  const subject = ticket.title.trim().replace(/[.?!]+$/, "");
  return { slug: null, ticket, p: ticket.owner, i: 0, due: data.now, state: "ready", attempts: [], beats: [
    [4, "read", "Read the request", ticket.ask],
    [6, "search", `Find where ${ticket.project} handles this`, "3 files to look at"],
    [6, "think", `I’ll write down what “${subject}” should do before I change anything, so there’s one thing to check at the end.`],
    [3, "reply", `I’ve read **${subject}** and the code it touches. I’ll write the failing check first and send you the picture before it ships.`],
  ] };
}

export function wake(data, ticket) {
  const { show } = data;
  let act = show.acts.find(row => row.ticket === ticket && row.state !== "over");
  if (!act) show.acts.push(act = improvise(data, ticket));
  ticket.owner.paused = false;
  if (act.state === "ready") begin(data, act);
  act.due = data.now;
  advanceAct(data, act);
}

// Work that’s put back keeps its place. A release that has already joined the line runs to the end.
export function setAside(data, ticket) {
  const act = data.show.acts.find(row => row.ticket === ticket && engaged(row));
  if (!act || act.on === "release") return;
  if (act.ask) settleAsk(data, act.ask.id);
  Object.assign(act, { state: "ready", on: null, until: null, due: data.now });
  if (act.p.working) finish(data, act.p);
}

function pickUp(data) {
  const { show } = data;
  let seats = data.crew - seated(data) - nearlyBack(data);
  if (seats <= 0) return;
  for (const ticket of data.tickets) {
    if (ticket.stage !== "line" || ticket.held) continue;
    const { owner } = ticket;
    if (owner.working || !free(data, owner)) continue;
    if (show.acts.some(row => row.p === owner && engaged(row))) continue;
    let act = show.acts.find(row => row.ticket === ticket && row.state === "ready");
    if (!act && ticket.userChanged) show.acts.push(act = improvise(data, ticket));
    if (!act || act.due > data.now) continue;
    begin(data, act);
    advanceAct(data, act);
    if (!--seats) return;
  }
}

function pause(data, act, on, until, words, text) {
  finish(data, act.p, text);
  act.p.ended = { state: "blocked", on: words, at: iso(data.now) };
  Object.assign(act, { state: "waiting", on, until });
}

function comeBack(data) {
  for (const act of data.show.acts) {
    if (!act.until?.() || seated(data) >= data.crew) continue;
    act.p.wait = null;
    Object.assign(act, { state: "playing", on: null, until: null, due: data.now + 4 * second });
  }
}

// One beat moves a person one step. The number at its start is how long it stays on screen.
const plays = {
  you: (data, { p }, text) => { say(data, p, text, { kind: "kaush" }); },
  brief: (data, { p, ticket }) => { log(data, p, { kind: "brief", title: ticket.title, text: ticket.ask }); },
  mail(data, { p }, id) {
    const letter = letters.get(id), to = personOf(data, letter.to);
    step(data, p, "mail", `Mail ${to.name}`, letter.topic);
    const { sent, received } = send(data, { ...letter, id: letter.id + (data.show.round ? `-${data.show.round}` : "") });
    sent.delivery = "sending";
    for (const { item } of received) item.pending = true;
    data.show.post.push({ at: data.now + 4 * second, from: p, sent, received });
  },
  helpers(data, act, ...ids) {
    for (const id of ids) spawn(data, act, id);
  },
  rest(data, act, text) {
    pause(data, act, "helpers", () => !act.p.helpers, "subagents", text);
  },
  // A finding only counts on the version people get, so it waits for a colleague’s release.
  await(data, act, slug, text) {
    const other = data.show.acts.find(row => row.slug === slug && row.ticket.stage === "working"), words = other && `${other.p.name.split(" ")[0]}’s release`;
    if (!other) return finish(data, act.p, text);
    pause(data, act, "colleague", () => other.p.paused || !engaged(other) || other.ticket.stage === "shipped", words, text);
    act.p.wait = { on: words, wake: "release" };
  },
  plan(data, { p }, ...texts) {
    p.plan = { at: 0, steps: texts };
    touch(data, chatPath(p));
  },
  next(data, { p }) {
    if (p.plan) p.plan.at++;
    touch(data, chatPath(p));
  },
  ask(data, act, id) { openAsk(data, act, id); },
  propose: (data, { p }) => { propose(data, p, false); },
  page: (data, { p, ticket }, text) => { showPage(data, p, ticket.slug, text); },
  picture(data, { p }, text, ...keys) {
    const look = pictures(keys);
    say(data, p, `${text}\n\n${look.text}`, { shotSizes: look.shotSizes });
  },
  compact(data, { p }) {
    step(data, p, "save", "Save notes before compacting", "What was checked, what is left and the release it belongs to");
    openTurn(data, p).compacting = iso(data.now);
    p.tokens = Math.max(p.tokens, compactAt);
  },
  resume(data, { p }) {
    finish(data, p);
    compact(data, p, desks[p.id].memory);
  },
  reply(data, act, text) {
    finish(data, act.p, text);
  },
  ship(data, act) {
    step(data, act.p, "ship", `Release ${act.ticket.title}`, "Waiting for the line");
    data.show.line.push({ act, ticket: act.ticket, row: act.attempts.shift(), at: data.now });
    act.state = "waiting";
    act.on = "release";
    touch(data, "/api/company/ships");
  },
  announce(data, { ticket, p }) {
    announce(data, ticket);
    p.plan = null;
  },
};

function advanceAct(data, act) {
  const beat = act.beats[act.i];
  if (!beat) return close(data, act);
  if (!act.i) rest(data, act.p);
  const [seconds, kind, ...words] = beat;
  act.i++;
  act.due = data.now + seconds * second;
  if (plays[kind]) plays[kind](data, act, ...words);
  else {
    const [label, detail, failed] = words;
    step(data, act.p, kind, label, detail, failed && { error: true });
  }
}

function close(data, act) {
  act.state = "over";
  act.p.plan = null;
  if (act.p.working) finish(data, act.p);
  if (act.ticket.stage !== "working") return;
  if (act.to) handOver(data, act.ticket, personOf(data, act.to));
  move(data, act.ticket, "planning");
}

function handOver(data, ticket, to) {
  writeUp(data, ticket);
  ticket.owner = to;
  ticket.history.push({ kind: "assigned", who: to, text: `Handed to ${to.name}`, at: iso(data.now) });
}

function spawn(data, act, id) {
  const { p } = act, script = helpers[id];
  step(data, p, "agent", script.title, script.goal, { agent: { task: script.title, model: p.brain.model } });
  const turn = openTurn(data, p), child = `${id}-${data.elapsed}`;
  const row = { child, title: script.title, state: "working", provider: p.brain.instanceId, model: p.brain.model, start: iso(data.now), now: script.goal };
  turn.subagents.push(row);
  data.helpers.set(child, { row, p, act, script, i: 0, due: data.now + 5 * second, steps: [], turn });
  countHelpers(data, p);
}

function countHelpers(data, p) {
  const out = [...data.helpers.values()].filter(h => h.p === p && h.row.state === "working");
  p.helpers = out.length ? { count: out.length, providers: [p.brain.instanceId], since: out[0].row.start } : null;
  touch(data, "/api/company/people", chatPath(p), "/api/company/scheduler");
}

function advanceHelpers(data) {
  for (const helper of data.helpers.values()) if (helper.row.state === "working" && data.now >= helper.due) advanceHelper(data, helper);
}

function advanceHelper(data, helper) {
  const { row, script, p, act } = helper, beat = script.steps[helper.i++];
  if (beat) {
    const [seconds, kind, label, detail = "", failed] = beat;
    helper.steps.push({ kind, at: iso(data.now), label, detail, ...(failed && { error: true }) });
    helper.due = data.now + seconds * second;
    row.now = label;
    touch(data, chatPath(p));
    return;
  }
  Object.assign(row, { state: "done", end: iso(data.now), ms: data.now - Date.parse(row.start), summary: script.summary, now: null });
  countHelpers(data, p);
  if (act.on === "helpers") log(data, p, { kind: "subagent-finished", subagent: { ...row } });
}

function openAsk(data, act, key) {
  const { p, ticket } = act, ask = asks[key], id = `ask-${key}${data.show.round ? `-${data.show.round + 1}` : ""}`;
  const card = { question: ask.question, kind: ask.kind, options: ask.options?.map((option, i) => ({ key: String(i + 1), ...option })), change: ask.change, undo: ask.undo };
  const item = { id, conversation: id, state: "Waiting on you", closed: false, done: false, at: iso(data.now), person: p, ticket, key, blocked: { ...card, questionId: id } };
  finish(data, p, ask.lead, { ask: card });
  data.asks.get(p.id).push(item);
  Object.assign(p, { need: { id, questionId: id, state: "active", title: ask.question }, wait: { on: "your answer", wake: "kaush", ask: id }, waiting: true,
    ended: { state: "blocked", on: "your answer", at: iso(data.now) } });
  if (p.id !== "S59") p.unread++;
  Object.assign(act, { state: "waiting", on: "ask", ask: item, due: data.now + patience });
  touch(data, "/api/company/people", chatPath(p), "/api/inbox/asks/" + p.id, "/api/inbox", "/api/company/scheduler");
}

export function settleAsk(data, id, said) {
  const act = data.show.acts.find(row => row.ask?.id === id);
  if (!act || act.ask.closed) return null;
  const { ask: item, p } = act, { answer } = asks[item.key];
  Object.assign(item, { state: "Resolved", closed: true, done: true });
  if (said) item.blocked.answered = { by: "kaush", at: iso(data.now), via: "chat", text: said.text };
  else item.blocked.resolved = true;
  Object.assign(p, { need: null, wait: null, waiting: false, ended: { state: "continue", at: iso(data.now) } });
  if (said) comment(data, act.ticket, { id: "kaush", name: "You" }, said.text);
  const word = !said ? "silent" : { approve: "yes", choose: "yes", decline: "no" }[said.act] || "own";
  const line = (answer[word] || answer.silent).replace("{answer}", said?.text || "");
  Object.assign(act, { state: "playing", on: null, ask: null, due: data.now + 3 * second });
  act.beats = act.beats.toSpliced(act.i, 0, [5, act.i < act.beats.length ? "think" : "reply", line]);
  const next = data.show.acts.find(row => row.ticket.held === item.key);
  if (next) {
    next.ticket.held = null;
    if (word === "no") move(data, next.ticket, "planning");
    // A visitor’s go-ahead never waits for a seat.
    else if (said) {
      begin(data, next);
      next.due = data.now + 9 * second;
    }
  }
  touch(data, "/api/company/people", chatPath(p), "/api/inbox/asks/" + p.id, "/api/inbox", "/api/company/scheduler");
  return item;
}

// The recorded release ran for as long as the tests needed. Here it’s shortened to what a visitor will watch.
const scaled = ({ steps, outcome }) => ({
  build: 6 * second, tests: Math.round(Math.min(32, Math.max(20, steps.tests / 2800))) * second,
  routes: 6 * second, live: 6 * second, health: 6 * second, back: outcome === "shipped" ? 0 : 8 * second,
});

function advanceLine(data) {
  const { show } = data;
  if (show.running && data.now >= show.running.end) {
    const { ticket, row, act, start, plan } = show.running;
    show.running = null;
    const steps = { build: plan.build, tests: plan.tests, routes: plan.routes, "going live": plan.live, health: plan.health };
    release(data, ticket, { ...row, steps, wait: start - show.lastQueued, ms: data.now - start });
    act.state = "playing";
    act.on = null;
    act.due = data.now + 2 * second;
    if (row.outcome === "shipped") {
      land(data, ticket);
      if (act.p.plan) act.p.plan.at = act.p.plan.steps.length;
      act.beats = act.beats.toSpliced(act.i, 0, [2, "check", "Health check passed", `Live as ${row.commit}`], [4, "announce"]);
    } else {
      act.beats = act.beats.toSpliced(act.i, 0, [6, "check", "Rolled back", `${row.restored} is live again`, 1]);
    }
  }
  if (!show.running && show.line.length) {
    const next = show.line.shift(), plan = scaled(next.row);
    show.lastQueued = next.at;
    show.running = { ...next, start: data.now, plan, end: data.now + Object.values(plan).reduce((sum, ms) => sum + ms, 0) };
    const shown = openTurn(data, next.act.p)?.steps.at(-1);
    if (shown?.kind === "ship") shown.detail = `Building ${next.row.commit}`;
    touch(data, "/api/company/ships", chatPath(next.act.p));
    touchTicket(data, next.ticket);
  }
  if (show.running || show.line.length) touch(data, "/api/company/ships", "/api/company/picture");
}

function deliver(data) {
  const { show } = data;
  for (const letter of show.post) {
    if (letter.at > data.now) continue;
    if (letter.sent.delivery === "sending") {
      letter.sent.delivery = letter.received.every(({ p }) => !p.working) ? "delivered" : "unread";
      letter.at = data.now + 14 * second;
    } else {
      letter.sent.delivery = "delivered";
      for (const { item } of letter.received) delete item.pending;
      letter.read = true;
    }
    for (const { p } of letter.received) touch(data, chatPath(p));
    touch(data, chatPath(letter.from));
  }
  show.post = show.post.filter(letter => !letter.read);
}

// The session closes when everyone is done, and the next one starts with the same requests.
function turnOver(data) {
  const { show } = data;
  const busy = show.running || show.line.length || seated(data) || show.acts.some(act =>
    !act.p.paused && (act.state === "ready" ? act.ticket.stage === "line" : act.state !== "over"));
  if (busy) {
    show.idleSince = null;
    return;
  }
  show.idleSince ??= data.now;
  if (data.now - show.idleSince < intermission) return;
  for (const { p, ticket } of show.acts) {
    if (p.paused && ticket.stage === "working") move(data, ticket, "planning");
  }
  for (const p of data.people) p.paused = false;
  show.round++;
  show.idleSince = null;
  data.run.end = data.now;
  data.run = { id: `run-live-${data.elapsed}`, title: "Live now", start: data.now, end: null, bin: data.run.bin, claude: [], chatgpt: [], lanes: [] };
  data.runs.unshift(data.run);
  castRound(data);
  touch(data, "/api/company/runs", "/api/company/long-runs", "/api/company/work", "/api/company/scheduler");
}

export function advance(data) {
  for (const act of data.show.acts) {
    if (act.on === "ask" && data.now >= act.due && seated(data) < data.crew) settleAsk(data, act.ask.id);
    if (act.state !== "playing" || data.now < act.due || !free(data, act.p)) continue;
    advanceAct(data, act);
  }
  advanceHelpers(data);
  advanceLine(data);
  deliver(data);
  comeBack(data);
  pickUp(data);
  turnOver(data);
}
