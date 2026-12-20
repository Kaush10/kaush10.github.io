const minute = 60_000;
const iso = (millis) => new Date(millis).toISOString();

const roster = [
  ["Mara Ellis", "builder", "Field Notes", "gpt-6.1-sol"],
  ["Inez Park", "designer", "Field Notes", "claude-opus-4-7"],
  ["Jules Reed", "reviewer", "Northline", "gpt-6.1-sol"],
  ["Eli Santos", "builder", "Northline", "gpt-6.1-sol"],
  ["Remy Hale", "builder", "Reading Room", "claude-sonnet-4-6"],
  ["Ari Nolan", "researcher", "Field Notes", "claude-opus-4-7"],
  ["Sofia Voss", "builder", "Reading Room", "gpt-6.1-sol"],
  ["June Kim", "reviewer", "Field Notes", "claude-sonnet-4-6"],
  ["Nico Vale", "builder", "Northline", "gpt-6.1-sol"],
  ["Ada Rowan", "designer", "Reading Room", "claude-opus-4-7"],
  ["Sam Idris", "builder", "Field Notes", "gpt-6.1-sol"],
  ["Wren Moss", "reviewer", "Northline", "claude-sonnet-4-6"],
];

const briefs = [
  ["Keep the last open notebook", "Reopen the same notebook after a refresh, including the scroll position in its entry list."],
  ["Make saved places easier to scan", "Group saved places by region and keep the latest one at the top of each group."],
  ["Check the offline draft flow", "Turn off the network halfway through a draft, then check that reconnecting keeps the original text."],
  ["Show the next departure in a station row", "Use the next usable departure. Keep a separate label for stations with no more service today."],
  ["Show notes in their original order", "Use the date the note was written. Edits should leave its place in the list alone."],
  ["Pick an empty state for a new notebook", "Put the new-entry action where the entries will go. Keep the rest of the notebook quiet."],
  ["Make highlights searchable", "Include the highlighted passage and its book title in the search results."],
  ["Review the narrow notebook layout", "Read and edit an entry at 360 pixels. Check that the keyboard leaves the save action visible."],
  ["Keep the map position when going back", "Return to the same map center and zoom after opening a stop from the map."],
  ["Tighten the reading list spacing", "Keep title and author together so an extra-long title doesn’t look like a second row."],
  ["Add a keyboard shortcut for a new entry", "Use the existing shortcut sheet to show it. Leave text fields alone when a person is typing."],
  ["Verify the date shown for overnight service", "Test the last train before midnight and the first one after it with the same service timetable."],
  ["Restore folded sections after reload", "Remember open sections per notebook and keep the default for newly created ones."],
  ["Keep track of imported bookmarks", "Show how many rows were added and which rows already existed."],
  ["Compare quiet-hour departure times", "Check downtown and suburban routes against the weekend timetable."],
  ["Make export filenames readable", "Include the notebook title and save date. Keep duplicate export names distinct."],
  ["Let a reader undo a removed highlight", "Keep the undo action available while the list settles."],
  ["Review the loading state for stop details", "Check that the stops stay in place while the timetable loads."],
  ["Carry the filter into a shared notebook link", "Open the link in a clean session and verify the same entry selection."],
  ["Use the next service date after midnight", "Keep the day label in sync with the timetable query."],
  ["Keep page counts out of short book titles", "Give the reading progress its own line on narrow screens."],
  ["Add a plain text export", "Share an entry with headings and line breaks intact."],
  ["Show renamed folders in search", "Refresh the search result label after a folder is renamed."],
  ["Catch duplicate arrival announcements", "Read a delayed route with a screen reader and listen for repeated updates."],
];

const replies = [
  "The first pass is in place. I’m checking a refresh in the middle of a long notebook now, where the old behavior was easiest to see.",
  "I made a small comparison with two real list lengths. The grouping works better when the region label stays on one line.",
  "The draft came back after reconnecting. I’m running the same check while switching notebooks, since that uses a different save path.",
  "I added fixtures for a normal stop, an empty timetable, and the last departure after midnight. They’re all passing locally.",
];

export function createSampleData(start = Date.now()) {
  const people = roster.map(([name, role, project, model], index) => {
    const id = `S${12 + index}`;
    const brain = { instanceId: model.startsWith("gpt") ? "codex" : "claudeAgent", model, effort: "high" };
    return {
      id, name, role, project, brain, picture: false, status: "active",
      threadId: `10000000-0000-4000-8000-${String(12 + index).padStart(12, "0")}`,
      at: iso(start - minute * index), unread: index === 2 ? 1 : 0, mailSent: index + 4,
    };
  });

  const tickets = briefs.map(([title, ask], index) => {
    const owner = people[index % people.length];
    const stage = index < 3 ? "working" : index < 9 ? "line" : index < 11 ? "needs" : "shipped";
    const time = start - minute * (5 + index * 9);
    const at = iso(time);
    return {
      id: `2026-10-12-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
      title, ask, body: ask, project: owner.project, owner,
      stage, state: stage === "line" ? "queued" : stage,
      area: index % 4 ? "App" : "Company", kind: index % 5 ? "feature" : "fix",
      level: index === 0 || index === 4 ? "urgent" : "normal",
      source: { kind: "you", name: "You", label: "You" },
      at, asked: at, movedAt: time, since: at, liveAt: stage === "shipped" ? at : null,
      ownerNote: replies[index % replies.length], workedMs: (5 + index * 3) * minute,
      comments: [], history: [], updates: [], shipments: [], images: [], shots: [],
    };
  });

  const chats = new Map(people.map((person, index) => {
    const ticket = tickets[index];
    const at = offset => iso(start - offset * minute - index * 37_000);
    const intro = index === 0 ? "I’ll save the notebook and its list position separately. It should still open at the top when you choose a different notebook." : `I’ll take a look at ${ticket.project} and start with the shortest path through the change.`;
    return [person.id, [
      { id: `${person.id}-1`, kind: "kaush", at: at(43), text: `${ticket.title}. ${ticket.ask}` },
      { id: `${person.id}-2`, kind: "them", at: at(39), text: intro },
      { id: `${person.id}-3`, kind: "kaush", at: at(12), text: index === 0 ? "Check it with a long list too. I want to get back to the entry I was reading." : "Could you check the smaller layout while you’re there?" },
      { id: `${person.id}-4`, kind: "them", at: at(5), text: replies[index % replies.length] },
    ]];
  }));

  const conversations = people.flatMap((person, index) => [tickets[index], tickets[index + people.length]].map((ticket, letter) => {
    const at = iso(start - (22 + index * 3 + letter * 81) * minute);
    const updatedAt = iso(Date.parse(at) + 8 * minute);
    const id = `sample-mail-${person.id}-${letter}`;
    return {
      id, owner: person.id, ownerName: person.name, cc: [], topic: ticket.title, at, updatedAt,
      work: { owner: person.id, ownerName: person.name, state: letter ? "done" : "accepted", result: letter ? "Notes are on the ticket." : "" },
      messages: [
        { id: `${id}-request`, from: "You", at, text: ticket.ask },
        { id: `${id}-reply`, from: person.name, at: updatedAt, text: ticket.ownerNote },
      ],
    };
  }));

  const model = { instanceId: "codex", model: "gpt-6.1-sol", effort: "high" };
  const releases = tickets.slice(11).map((ticket, index) => {
    const at = start - minute * (28 + 54 * index);
    return {
      at, startedAt: at - 82_000, queuedAt: at - 125_000, ms: 82_000,
      commit: (0xcaf618b0 + index * 731).toString(16), outcome: "shipped",
      from: ticket.owner, tickets: [ticket], model: model.model, releaseId: `sample-release-${index}`,
      phases: { build: 27_000, tests: 44_000, verify: 7_000, restart: 4000, health: 2000 },
      checks: { status: "passed" }, trail: [{ at: at - 42000, text: "Checks passed" }, { at, text: "Release is live", tone: "done" }],
    };
  });

  const runs = Array.from({ length: 14 }, (_, index) => {
    const duration = (83 + index * 19) * minute;
    const at = start - index * 12 * 60 * minute;
    const workers = people.slice(index % 4, index % 4 + 6).map((person, seat) => ({
      ...person, models: [person.brain.model], active: index === 0 && seat < 3,
    }));
    const shipped = tickets.slice(11 + index % 7, 14 + index % 7).map(ticket => ({
      label: ticket.title, href: `/apps/company/work/${ticket.id}`, at: iso(at - minute * 15), shots: [],
    }));
    const costs = [{ provider: "chatgpt", messages: 42 + index, value: 2.3 + index / 8 }, { provider: "claude", messages: 24 + index, value: 1.75 + index / 4 }];
    return {
      id: `run-demo-${index}`, title: index ? `Build session ${14 - index}` : "Notebook and timetable updates",
      at: iso(at), start: iso(at - duration), end: index ? iso(at) : null, duration, state: index ? "done" : "live",
      counts: { shipped: shipped.length, mail: 21 + index, workers: workers.length }, workers, costs, shipped,
      events: shipped.map(row => ({ ...row, kind: "Shipped" })), next: [], moved: [], incidents: [],
    };
  });
  return { start, people, tickets, storyTickets: [...tickets], chats, conversations, releases, runs, crew: 4, phase: -1, pins: new Set(), receipts: new Map() };
}

export function updateSampleData(data, time = Date.now()) {
  const phase = Math.floor((time - data.start) / 20_000);
  if (phase === data.phase) return false;
  data.phase = phase;
  const shipped = Math.floor((time - data.start) / 120_000);
  for (let i = 0; i < shipped; i++) {
    const ticket = data.storyTickets[i];
    if (ticket.userChanged || ticket.stage === "shipped") continue;
    const shippedAt = data.start + (i + 1) * 120_000;
    Object.assign(ticket, { stage: "shipped", state: "shipped", at: iso(shippedAt), liveAt: iso(shippedAt), movedAt: shippedAt });
  }
  const active = [phase % 8, (phase + 1) % 8, (phase + 2) % 8];
  data.people.forEach((person, index) => {
    if (person.paused) return;
    person.working = active.includes(index);
    person.workingSince = person.working ? iso(time - minute * (3 + index)) : null;
    const last = data.chats.get(person.id).at(-1);
    person.last = { at: last.at, text: last.text, mine: last.kind === "kaush" };
  });
  if (phase > 0) {
    const index = (phase - 1) % 8;
    const person = data.people[index];
    const ticket = data.storyTickets[index];
    const line = ticket.stage === "shipped" ? `“${ticket.title}” is live. The checks look good.` : [
      "I’ve worked through the first set of examples. I’m checking what happens when the list is empty next.",
      "I checked the change after a reload. The next pass is the narrow layout and the keyboard path.",
      "The edge case has a test now. I’m going through the other cases before handing it over.",
    ][phase % 3];
    data.chats.get(person.id).push({ id: `activity-${phase}`, kind: "them", at: iso(time), text: line });
    person.last = { at: iso(time), text: line, mine: false };
    ticket.ownerNote = line;
    if (!ticket.userChanged && ticket.stage !== "shipped") {
      ticket.stage = "working";
      ticket.state = "working";
      ticket.at = iso(time);
      ticket.movedAt = time;
    }
  }
  return true;
}

export function scheduler(data, now = Date.now()) {
  const active = data.people.filter(person => person.working);
  const step = 5 * minute;
  const from = Math.floor((now - 3 * 60 * minute) / step) * step;
  return {
    at: now, crew: data.crew,
    seats: active.map((person, index) => ({
      person, ticket: data.tickets.find(ticket => ticket.owner?.id === person.id),
      provider: person.brain.instanceId === "codex" ? "chatgpt" : "claude", since: now - (5 + index * 4) * minute,
      model: person.brain.model, brain: person.brain, state: "working", queue: 1 + index,
    })),
    next: data.tickets.filter(ticket => ticket.stage === "line").slice(0, 5).map(ticket => ({ ticket, to: ticket.owner, why: "seat" })),
    waiting: data.tickets.filter(ticket => ticket.stage === "needs").map(ticket => ({ person: ticket.owner, ticket, wake: "kaush", why: "answer", href: `/apps/company/work/${ticket.id}` })),
    idle: data.people.filter(person => !person.working), parked: [], event: null,
    budgets: [{ name: "ChatGPT", used: 38 + data.phase % 5, cap: 85 }, { name: "Claude", used: 59 + data.phase % 7, cap: 85 }],
    windDown: { runningTurns: active.length, estimateMs: 55_000 },
    heartbeat: {
      from, to: now, step,
      busy: Array.from({ length: 37 }, (_, i) => i % 8 === 0 ? 0 : 1 + ((i * 7 + Math.floor(i / 5)) % 4)),
      ships: releaseBoard(data, now).history.filter(row => row.at >= from).map(row => ({
        at: row.at, outcome: row.outcome, title: row.tickets[0].title, href: `/apps/company/work/${row.tickets[0].id}`,
      })),
    },
  };
}

export function releaseBoard(data, now = Date.now()) {
  const elapsed = Math.max(0, now - data.start);
  const age = elapsed % 120_000;
  const releaseNumber = Math.floor(elapsed / 120_000);
  const timer = data.start + (releaseNumber * 120_000);
  const leading = data.storyTickets[releaseNumber % 7];
  const phase = age < 28_000 ? "build" : age < 88_000 ? "tests" : "going live";
  const log = [{ at: timer, text: "Picked up the next change" }, { at: timer + 3000, text: "Building the candidate" }];
  if (phase !== "build") log.push({ at: timer + 28_000, text: "Build passed. Running checks." });
  if (phase === "going live") log.push({ at: timer + 88_000, text: "Checks passed. Verifying the new version." });
  const history = Array.from({ length: releaseNumber }, (_, index) => {
    const ticket = data.storyTickets[(releaseNumber - index - 1) % 7];
    const at = timer - index * 120_000;
    return { ...data.releases[0], releaseId: `demo-live-${releaseNumber - index}`, commit: (0x77952c + releaseNumber - index).toString(16), at, startedAt: at - 120_000, tickets: [ticket], from: ticket.owner };
  }).concat(data.releases);

  return {
    live: { commit: history[0].commit, at: history[0].at }, liveReceipt: history[0], history,
    running: {
      commit: (0x77952d + releaseNumber).toString(16), from: leading.owner, tickets: [leading],
      step: phase, startedAt: timer, queuedAt: timer - 37_000, trail: log,
      stepAt: timer + (phase === "build" ? 0 : phase === "tests" ? 28_000 : 88_000),
      phases: phase === "build" ? {} : { build: 28_000, ...(phase === "going live" ? { tests: 60_000 } : {}) },
      usual: { build: 28_000, tests: 60_000, verify: 22_000 },
      build: { files: 42, endedAt: phase === "build" ? undefined : timer + 28_000 },
      testProgress: phase === "build" ? null : {
        startedAt: timer + 28_000, finishedAt: phase === "going live" ? timer + 88_000 : undefined,
        completed: Math.min(42, Math.floor((age - 28_000) * 42 / 60_000)), total: 42, failures: 0,
      },
      verify: phase === "going live" ? { passes: [{
        mine: true, startedAt: timer + 88_000, endedAt: age >= 110_000 ? timer + 110_000 : undefined,
        total: 6, done: Math.min(6, Math.floor((age - 88_000) * 6 / 22_000)),
      }] } : undefined,
      healthProgress: age >= 110_000 ? { steps: [
        { id: "restart", state: "passed", startedAt: timer + 110_000, endedAt: timer + 114_000 },
        { id: "health", state: "running", startedAt: timer + 114_000 },
      ].filter(step => step.startedAt <= now) } : undefined,
    },
    waiting: data.tickets.filter(ticket => ticket.stage === "line").slice(0, 5).map((ticket, i) => ({
      requestId: ticket.id, from: ticket.owner, commit: (0x7ad6af + i * 63).toString(16),
      tickets: [ticket], at: data.start - 52_000 - i * 8500, priority: ticket.level,
    })),
    gates: { canSave: false, releaseTests: true }, incidents: [], waits: {
      known: true, running: 1,
      rows: [{
        key: "sample-release", lane: "Release", state: "run", job: phase, ms: age,
        usualMs: 120_000, who: leading.owner, ticket: leading, waiters: [],
      }],
    },
  };
}
