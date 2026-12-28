import { compact, compactAt, comment, finish, iso, log, makeTicket, minute, move, release, say, send, step } from "./records.js";
import chats from "./recorded/chats.js";
import desks from "./recorded/desks.js";
import mail from "./recorded/mail.js";
import releases from "./recorded/releases.js";
import { sessions, sofar } from "./recorded/runs.js";
import talk from "./recorded/talk.js";
import tickets from "./recorded/tickets.js";

export const letters = new Map(mail.map(letter => [letter.id, letter]));
export const records = new Map(tickets.map(ticket => [ticket.slug, ticket]));
const turnOf = slug => (chats[records.get(slug).owner] || []).find(turn => turn.ticket === slug);
export const attemptsOf = slug => releases.filter(row => row.ticket === slug);
const shotFile = key => `tools/_shots/${key}.png`;

// Two requests asked at the same moment would look generated. Spread them by their own names.
const spread = (text, span) => [...text].reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) % 9973, 7) % span;

function localTime(start, ago, clock) {
  const date = new Date(start), [hours, minutes] = clock.split(":").map(Number);
  date.setDate(date.getDate() - ago);
  date.setHours(hours, minutes, 0, 0);
  return date.getTime();
}

const line = (row, start, end) => ({
  id: `run-${row.id}`, title: row.title, start, end, bin: row.minutes * minute / row.claude.length,
  claude: row.claude.map(value => value / 1000), chatgpt: row.chatgpt.map(value => value / 1000),
  lanes: row.lanes.map(([staff, from, to]) => ({ staff, start: start + from * minute, end: start + to * minute })),
});

export function openTicket(data, slug, { stage = "line", asked = data.now, suffix } = {}) {
  const { title, ask, app, owner } = records.get(slug);
  const ticket = makeTicket({ slug, title, ask, project: app, owner: data.people.find(p => p.id === owner), stage, at: asked, asked, suffix });
  data.tickets.unshift(ticket);
  return ticket;
}

export function rest(data, p) {
  if (p.tokens > compactAt && desks[p.id]?.memory) compact(data, p, desks[p.id].memory);
}

export function act(data, p, [, kind, label, detail, failed]) {
  if (kind !== "mail") return step(data, p, kind, label, detail, failed && { error: true });
  const letter = letters.get(label), to = data.people.find(person => person.id === letter.to);
  step(data, p, kind, `Mail ${to.name}`, letter.topic);
  return send(data, letter);
}

export function changedFiles(slug) {
  const list = records.get(slug).files.map(([path, additions, deletions]) => ({ path, additions, deletions, kind: deletions ? "modified" : "added" }));
  const sum = key => list.reduce((total, file) => total + file[key], 0);
  return { count: list.length, additions: sum("additions"), deletions: sum("deletions"), list };
}

export function pictures(keys) {
  return {
    text: keys.map(key => `![${key.replaceAll("-", " ")}](${shotFile(key)})`).join("\n\n"),
    shotSizes: Object.fromEntries(keys.map(key => [shotFile(key), key.endsWith("-phone") ? [390, 780] : [960, 600]])),
  };
}

export function showPage(data, p, slug, text = "") {
  const { id, title, heights } = records.get(slug).page;
  say(data, p, text, { artifact: { attachmentId: id, threadId: p.threadId, title, heights, height: heights[0][1] } });
}

export function writeUp(data, ticket) {
  const { what, try: checks, verified, shots, note } = records.get(ticket.slug), { model, effort } = ticket.owner.brain;
  Object.assign(ticket, { what, checks, verified, shots, line: what, shipModel: { model, effort } });
  comment(data, ticket, ticket.owner, note);
}

// The release makes a ticket live. Its owner reports back once they have looked.
export function land(data, ticket) {
  writeUp(data, ticket);
  move(data, ticket, "shipped");
}

export function announce(data, ticket) {
  const { slug, owner } = ticket, record = records.get(slug), turn = finish(data, owner);
  const last = attemptsOf(slug).findLast(row => row.outcome === "shipped"), look = pictures(record.shots);
  if (turn) {
    if (last) turn.files = changedFiles(slug);
    ticket.workedMs += turn.duration;
  }
  const said = record.said || `**${record.title}** is live as \`${last.commit}\`. ${record.what} ${record.note}`;
  say(data, owner, [said, look.text].filter(Boolean).join("\n\n"), { shotSizes: look.shotSizes });
  log(data, owner, { kind: "shipped", request: ticket.id, title: ticket.title });
}

export function propose(data, p, viewed) {
  const { slug, title } = desks[p.id].proposal, at = iso(data.now);
  const proposal = { url: `/proposals/${slug}.html`, title, author: p.name, at, version: `${slug}-1`, viewed: viewed ? at : null };
  if (!viewed) p.proposals = [proposal];
  say(data, p, desks[p.id].proposal.summary, { proposals: [proposal] });
}

export function buildPast(data, upcoming) {
  const events = [];
  const at = (time, change) => events.push({ time, change, order: events.length });
  const person = id => data.people.find(p => p.id === id);
  const speak = (id, time, question, steps, answer) => {
    at(time, () => say(data, person(id), question, { kind: "kaush" }));
    steps.forEach((row, i) => at(time + 9000 + i * 11_000, () => act(data, person(id), [0, ...row])));
    at(time + 16_000 + steps.length * 12_000, () => finish(data, person(id), answer));
  };

  function finished(slug, from, to) {
    const { owner, ask, title } = records.get(slug), turn = turnOf(slug), attempts = attemptsOf(slug), p = person(owner);
    const asked = from - (35 + spread(slug, 900)) * minute, scale = (to - from) / (turn.secs * 1000);
    const when = seconds => Math.min(to - 1000, from + seconds * 1000 * scale);
    const ships = turn.steps.filter(row => row[1] === "ship");
    let ticket;
    at(asked, () => { ticket = openTicket(data, slug); });
    at(from - 20_000, () => {
      if (spread(slug, 3)) say(data, p, ask, { kind: "kaush" });
      else log(data, p, { kind: "brief", title, text: ask });
    });
    at(from, () => move(data, ticket, "working"));
    for (const row of turn.steps) at(when(row[0]), () => act(data, p, row));
    attempts.forEach((row, i) => {
      const next = ships[i - attempts.length + ships.length];
      at(i === attempts.length - 1 ? to - 500 : when(next ? next[0] : turn.secs * (i + 1) / (attempts.length + 1)), () => release(data, ticket, row));
    });
    if (records.get(slug).page) at(to - 1500, () => showPage(data, p, slug));
    at(to, () => {
      land(data, ticket);
      announce(data, ticket);
    });
    at(to + 40_000, () => rest(data, p));
    if (desks[owner]?.proposal && slug === [...records.values()].findLast(row => row.owner === owner && !upcoming.has(row.slug)).slug) {
      at(to + 25_000, () => propose(data, p, upcoming.has(desks[owner].proposal.slug)));
    }
    const after = mail.filter(letter => letter.after === slug), minuteLater = to + minute;
    after.forEach((letter, i) => at(minuteLater + i * 50_000, () => act(data, person(letter.from), [0, "mail", letter.id])));
    for (const from of new Set(after.map(letter => letter.from))) at(minuteLater + after.length * 50_000, () => finish(data, person(from)));
    for (const [id, about, later, ...rest] of talk) if (about === slug) speak(id, to + later * minute, ...rest);
  }

  for (const session of sessions) {
    const start = session.before ? data.start - session.before * minute : localTime(data.start, session.ago, session.at), end = start + session.minutes * minute;
    data.runs.unshift(line({ ...session, id: new Date(start).toLocaleDateString("en-CA") }, start, end));
    for (const [slug, from, to] of session.turns) finished(slug, start + from * minute, start + to * minute);
  }
  const start = data.start - sofar.minutes * minute, live = line({ ...sofar, id: "live", title: "Live now" }, start, null);
  data.runs.unshift(live);
  for (const [slug, from, to] of sofar.turns) finished(slug, start + from * minute, start + to * minute);

  for (const { time, change } of events.sort((a, b) => a.time - b.time || a.order - b.order)) {
    data.now = time;
    change();
  }
  data.now = data.start;
  data.run = live;
  data.touched.clear();
}
