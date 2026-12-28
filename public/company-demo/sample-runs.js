import { day, iso, minute, providerOf, roleName, workHref } from "./records.js";
import { spentOf, sum } from "./sample-data.js";
import { letters } from "./history.js";
import { found, handovers, lessons } from "./recorded/lessons.js";

const date = time => new Date(time).toLocaleDateString("en-CA");
const endOf = (data, run) => run.end ?? data.now;
const between = (from, to) => time => time >= from && time < to;
const shippedIn = (data, inside) => data.tickets.filter(t => t.liveAt && inside(Date.parse(t.liveAt)));
const pad = (values, length) => [...values, ...Array(Math.max(0, length - values.length)).fill(0)];
const total = (rows, key) => sum(rows.map(row => row[key]));

// What each person’s turns cost: a slice of spend is shared by whoever was working in it.
const settled = new WeakMap();
function costs(data, run) {
  if (settled.has(run)) return settled.get(run);
  const spent = new Map(), now = endOf(data, run);
  for (const provider of ["claude", "chatgpt"]) {
    const lanes = run.lanes.filter(lane => providerOf(data.people.find(p => p.id === lane.staff)) === provider);
    run[provider].forEach((usd, i) => {
      const from = run.start + i * run.bin, to = from + run.bin;
      const parts = lanes.map(lane => [lane.staff, Math.min(to, lane.end ?? now) - Math.max(from, lane.start)]).filter(([, time]) => time > 0);
      const all = sum(parts.map(([, time]) => time));
      for (const [staff, time] of parts) spent.set(staff, (spent.get(staff) || 0) + usd * time / all);
    });
  }
  if (run.end) settled.set(run, spent);
  return spent;
}

function eventsOf(data, inside) {
  const rows = [];
  for (const ticket of data.tickets) for (const { at, kind } of ticket.history) {
    const word = { asked: "Requested", working: "Started", shipped: "Shipped" }[kind];
    if (word && inside(Date.parse(at))) rows.push({ at, kind: word, label: ticket.title, href: workHref(ticket), ...(kind === "shipped" && { model: ticket.owner.brain.model }) });
  }
  for (const row of data.releases) if (row.outcome !== "shipped" && inside(row.at)) {
    rows.push({ at: iso(row.at), kind: row.outcome === "rolled back" ? "Rolled back" : "Release stopped", label: `${row.tickets[0].title} · ${row.commit}`, href: workHref(row.tickets[0]) });
  }
  for (const thread of data.conversations) for (const message of thread.messages) {
    if (inside(Date.parse(message.at))) rows.push({ at: message.at, kind: "Mail", label: `${message.from} · ${thread.topic}` });
  }
  return rows.sort((a, b) => a.at.localeCompare(b.at));
}

export function runRow(data, run) {
  const to = endOf(data, run), inside = between(run.start, to + 1), live = !run.end;
  const staff = [...new Set(run.lanes.map(lane => lane.staff))].map(id => data.people.find(p => p.id === id));
  const slots = live ? Math.floor((to - run.start) / run.bin) + 1 : run.claude.length;
  const series = { bin: run.bin, claude: pad(run.claude, slots), chatgpt: pad(run.chatgpt, slots) };
  const shipped = shippedIn(data, inside).map(t => ({ label: t.title, href: workHref(t), at: t.liveAt, shots: t.shots })).sort((a, b) => b.at.localeCompare(a.at));
  const events = eventsOf(data, inside), width = Math.max(1, slots / 28);
  const lanes = run.lanes.map(lane => {
    const person = staff.find(p => p.id === lane.staff);
    return { staff: person.id, name: person.name, provider: providerOf(person), start: iso(lane.start), end: lane.end ? iso(lane.end) : null, active: !lane.end };
  });
  const working = provider => sum(lanes.filter(lane => lane.provider === provider).map(lane => Date.parse(lane.end || iso(to)) - Date.parse(lane.start))) / minute;
  return {
    id: run.id, title: run.title, state: live ? "live" : "done", day: date(run.start), start: iso(run.start), end: run.end && iso(run.end), at: iso(to), duration: to - run.start,
    series, lanes, shipped, events, incidents: [],
    spark: Array.from({ length: Math.min(28, slots) }, (_, i) => sum(["claude", "chatgpt"].flatMap(key => series[key].slice(Math.floor(i * width), Math.max(Math.floor(i * width) + 1, Math.floor((i + 1) * width)))))),
    counts: { shipped: shipped.length, mail: lanes.length + events.filter(row => row.kind === "Mail").length, commits: shipped.length },
    costs: ["claude", "chatgpt"].map(provider => ({ provider, value: sum(run[provider]), messages: Math.round(working(provider) * 1.7) })).filter(row => row.messages),
    workers: staff.map(p => ({ id: p.id, name: p.name, picture: p.picture, model: p.brain.model, models: [p.brain.model], helpers: [], active: live && p.working, tokens: p.tokens, compactions: p.compactions })),
    moved: events.filter(row => row.kind === "Requested"),
    next: data.tickets.filter(t => ["line", "needs"].includes(t.stage)).map(t => ({ title: t.title, href: workHref(t), owner: t.owner.name, waiting: t.stage === "needs" && "Waiting for your answer", next: "Next" })),
  };
}

const longest = 30 * minute;

// One person’s stretch in one session, from first turn to last.
function stretches(data) {
  return data.runs.flatMap(run => {
    const spent = costs(data, run);
    return data.people.flatMap(person => {
      const lanes = run.lanes.filter(lane => lane.staff === person.id);
      if (!lanes.length) return [];
      const start = lanes[0].start, active = !run.end && person.working, end = active ? data.now : Math.max(...lanes.map(lane => lane.end)), inside = between(start, end + 60_000);
      if (end - start < longest) return [];
      const brief = t => ({ id: t.id, title: t.title }), mine = data.tickets.filter(t => t.owner === person);
      const shipped = mine.filter(t => t.liveAt && inside(Date.parse(t.liveAt))).map(brief), usd = spent.get(person.id) || 0;
      const worked = sum(lanes.map(lane => (lane.end ?? data.now) - lane.start));
      return [{
        id: `${run.id.replace("run-", "lr-")}-${person.id}`, name: person.name, staff: person.id, picture: true, model: person.brain.model, effort: person.brain.effort,
        ms: end - start, start: iso(start), end: active ? null : iso(end), active, ended: active ? "running" : shipped.length ? "shipped" : "done", shipped,
        tickets: mine.filter(t => t.history.some(row => row.kind === "working" && inside(Date.parse(row.at)))).map(brief),
        usd, usdPerShip: shipped.length ? usd / shipped.length : null, turns: lanes.length, tokens: Math.round(usd * 410_000), compactions: Math.floor(worked / (55 * minute)),
      }];
    });
  });
}

export function longRuns(data) {
  const records = stretches(data), done = records.filter(row => !row.active), shipping = done.filter(row => row.shipped.length);
  const boards = {
    longest: done.toSorted((a, b) => b.ms - a.ms).slice(0, 12),
    mostShipped: shipping.toSorted((a, b) => b.shipped.length - a.shipped.length || a.ms - b.ms).slice(0, 12),
    cheapestPerShip: shipping.toSorted((a, b) => a.usdPerShip - b.usdPerShip).slice(0, 12),
  };
  boards.longest.forEach((row, i) => { row.rank = i + 1; });
  return { at: iso(data.now), runs: records.length, records, running: records.filter(row => row.active), boards };
}

function span(data, from, to) {
  const inside = between(from, to), runs = data.runs.filter(run => inside(run.start));
  const spent = new Map();
  for (const run of runs) for (const [staff, usd] of costs(data, run)) spent.set(staff, (spent.get(staff) || 0) + usd);
  const releases = data.releases.filter(row => inside(row.at));
  return { inside, runs, spent, releases, shipped: shippedIn(data, inside), usd: sum(runs.map(spentOf)), failed: releases.filter(row => row.outcome !== "shipped") };
}

export const weekSpend = data => span(data, data.now - 7 * day, data.now + 1).spent;

const joined = { builder: "Builds", designer: "Looks after layout and type in", reviewer: "Tries to break", researcher: "Measures before anyone builds" };

function weekOf(data, from, to) {
  const { inside, runs, spent, shipped, failed } = span(data, from, to), dayStart = lane => new Date(lane.start).setHours(0, 0, 0, 0);
  const lanes = runs.flatMap(run => run.lanes), partial = to > data.now, first = person => Math.min(...data.runs.flatMap(run => run.lanes).filter(lane => lane.staff === person.id).map(lane => lane.start));
  const stuck = [
    ...failed.map(({ at, tickets: [ticket], outcome }) => ({ id: ticket.id, title: ticket.title, day: date(at), why: !ticket.liveAt ? outcome : outcome === "rolled back" ? "Rolled back by the line, then fixed" : "The release stopped in the tests, then went out" })),
    ...handovers.flatMap(([id, why]) => {
      const letter = letters.get(id), ticket = data.tickets.find(t => t.slug === letter.ticket), at = Date.parse(ticket?.liveAt);
      const name = staff => data.people.find(p => p.id === staff).name;
      return inside(at) ? [{ id: ticket.id, title: ticket.title, day: date(at), from: name(letter.from), to: name(letter.to), why }] : [];
    }),
  ];
  const team = data.people.filter(p => first(p) < to);
  const people = team.map(person => {
    const usd = spent.get(person.id) || 0, claude = providerOf(person) === "claude";
    return { ...person, role: person.id === "S59" ? "ceo" : roleName(person.role), shipped: shipped.filter(t => t.owner === person), stuck: stuck.filter(row => row.from === person.name).length,
      claudeUsd: claude ? usd : 0, codexUsd: claude ? 0 : usd };
  });
  const days = Math.max(1, Math.ceil((Math.min(to, data.now) - from) / day));
  return {
    week: date(from), from: date(from), to: date(to - day), partial, costKnown: true, people, stuck,
    snapshot: { people: team.map(person => {
      const open = data.tickets.filter(t => t.owner === person && ["line", "working", "needs", "planning"].includes(t.stage)), hours = open.map(t => (data.now - Date.parse(t.asked)) / 3_600_000);
      return { id: person.id, name: person.name, model: `${person.brain.model} ${person.brain.effort}`, daysOnStaff: days,
        idleDays: Math.max(0, days - new Set(lanes.filter(lane => lane.staff === person.id).map(dayStart)).size),
        queue: { open: partial ? open.length : 0, oldestH: Math.round(Math.max(0, ...hours)), overADay: partial ? hours.filter(age => age > 24).length : 0 } };
    }) },
    totals: { shipped: shipped.length, onStaff: people.length, claudeUsd: total(people, "claudeUsd"), codexUsd: total(people, "codexUsd"), otherClaudeUsd: 0, otherCodexUsd: 0 },
    hires: team.filter(person => inside(first(person))).map(person => ({ ...person, role: roleName(person.role), at: iso(first(person)), reason: person.role === "researcher" ? joined.researcher : `${joined[person.role]} ${person.project}` })), retirements: [],
    notes: runs.flatMap(run => {
      const mine = between(run.start, endOf(data, run) + 1), lines = lessons.filter(row => shipped.some(t => t.slug === row.ticket && mine(Date.parse(t.liveAt)))).map(row => row.lesson);
      return lines.length ? [{ date: date(run.start), label: run.title, lines }] : [];
    }),
  };
}

const mondays = (now, count) => Array.from({ length: count + 1 }, (_, i) => {
  const monday = new Date(now);
  monday.setHours(0, 0, 0, 0);
  return monday.setDate(monday.getDate() - (monday.getDay() + 6) % 7 + 7 * (1 - i));
});

export function review(data) {
  const starts = mondays(data.start, 6), weeks = starts.slice(1).map((from, i) => weekOf(data, from, starts[i])).filter(week => week.people.length);
  return { weeks, trend: weeks.toReversed().map(week => ({ ...week.totals, week: week.week, partial: week.partial, stuck: week.stuck.length })) };
}

export function efficiency(data) {
  const since = data.now - 7 * day, { inside, runs, spent, releases, shipped, usd, failed } = span(data, since, data.now + 1);
  const upkeep = sum(runs.filter(run => run.end && !shippedIn(data, between(run.start, run.end + 1)).length).map(spentOf));
  const cost = value => ({ usd: value, share: usd ? value / usd : null });
  const pairs = data.people.flatMap(p => data.chats.get(p.id).filter(item => item.kind === "compacted" && inside(Date.parse(item.at))).slice(-1)
    .map(item => ({ afterThread: p.threadId, name: p.name, beforeInput: item.before, afterInput: item.after, reduction: 1 - item.after / item.before })));
  return {
    since: iso(since), until: iso(data.now), basis: "Ticket receipts and model usage in the sample workspace.", spending: { usd, records: runs.length },
    shippedTickets: shipped.length, perShippedTicket: shipped.length ? usd / shipped.length : null,
    breakdown: { company: cost(upkeep), building: cost(usd - upkeep), unknown: cost(0) },
    releases: { attempts: releases.length, failed: failed.length, failureRate: releases.length ? failed.length / releases.length : null },
    topThreads: [...spent].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([id, value]) => {
      const person = data.people.find(p => p.id === id);
      return { threadId: person.threadId, staff: id, name: person.name, picture: true, usd: value, href: "/apps/company/" + id, records: data.chats.get(id).length,
        shipped: shipped.filter(t => t.owner === person).map(t => ({ title: t.title, href: workHref(t) })) };
    }),
    handovers: { basis: "Context size before and after the notes were saved.", pairs },
  };
}

function progress(data, from, to) {
  const { shipped, releases, usd } = span(data, from, to), inside = between(from, to);
  const asked = data.tickets.filter(t => inside(Date.parse(t.asked))), company = asked.filter(t => found.has(t.slug)).length;
  const hours = shipped.map(t => (Date.parse(t.liveAt) - Date.parse(t.asked)) / 3_600_000), ships = releases.filter(row => row.outcome === "shipped").length;
  return { label: date(from), company, kaush: asked.length - company, unknown: 0, companyShare: asked.length ? Math.round(100 * company / asked.length) : null,
    resolveHours: hours.length ? sum(hours) / hours.length : null, repeats: 0, ships, pricedShips: ships, costPerShip: ships ? usd / ships : null };
}

export function improvement(data) {
  const today = new Date(data.now).setHours(0, 0, 0, 0), starts = mondays(data.now, 5);
  return {
    summary: progress(data, data.now - 7 * day, data.now + 1), basis: "Release receipts and ticket history.", since: data.runs.at(-1).start,
    daily: Array.from({ length: 7 }, (_, i) => progress(data, today - (6 - i) * day, today - (5 - i) * day)),
    weekly: starts.slice(1).map((from, i) => progress(data, from, starts[i])).toReversed(),
    lessons: lessons.filter(row => data.tickets.some(t => t.slug === row.ticket && t.liveAt)).toReversed(),
    open: data.tickets.filter(t => t.stage === "needs").map(t => ({ ticket: t.id, title: t.title, ownerName: t.owner.name })),
  };
}

export function models(data) {
  const names = { "gpt-6.1-sol": "GPT-6.1 Sol", "claude-opus-4-7": "Claude Opus 4.7", "claude-sonnet-4-6": "Claude Sonnet 4.6" };
  const { inside, runs, spent, releases, shipped } = span(data, data.now - 30 * day, data.now + 1);
  return {
    source: { ok: true, importedAt: data.start, catalogFetchedAt: data.start }, credit: { text: "Sample usage from this demo.", links: [] },
    models: Object.entries(names).map(([model, name], i) => {
      const staff = data.people.filter(p => p.brain.model === model), mine = row => staff.includes(row.owner || row.from), tried = releases.filter(mine), tickets = shipped.filter(mine).length;
      const usd = sum(staff.map(p => spent.get(p.id) || 0));
      return { name, lab: model.startsWith("gpt") ? "OpenAI" : "Anthropic", usageTurns30d: runs.flatMap(run => run.lanes).filter(lane => inside(lane.start) && staff.some(p => p.id === lane.staff)).length,
        picks: { smartest: "high", value: "medium" },
        efforts: [{ effort: "medium", intelligence: [74, 77, 69][i], costPerTask: [0.58, 0.94, 0.47][i], tokensPerTask: [14_300, 17_900, 15_200][i] },
          { effort: "high", intelligence: [87, 91, 80][i], costPerTask: [1.14, 1.83, 0.96][i], tokensPerTask: [28_600, 34_100, 30_700][i],
            ours: { tickets, shipRate: Math.round(100 * tried.filter(row => row.outcome === "shipped").length / tried.length), usdPerShip: usd / tickets } }] };
    }),
  };
}
