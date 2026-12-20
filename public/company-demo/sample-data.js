const minute = 60_000;
const iso = (millis) => new Date(millis).toISOString();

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

const briefs = [
  [0, "working", "Keep the last open notebook",
    "Reopen the same notebook after a refresh, including the scroll position in its entry list.",
    "A cold start restores the notebook but loses the row after the second page loads."],
  [1, "working", "Make saved places easier to scan",
    "Group saved places by region and keep the latest one at the top of each group.",
    "At 360 px the pin and region fit on one line. The long place name wraps below."],
  [2, "working", "Check the offline draft flow",
    "Turn off the network halfway through a draft, then check that reconnecting keeps the original text.",
    "The reconnect test kept the draft. Checking keyboard focus after sync next."],
  [3, "working", "Show the next departure in a station row",
    "Use the next usable departure. Keep a separate label for stations with no more service today.",
    "Central has departures at 23:52 and 00:08. The latter needs tomorrow’s date."],
  [4, "line", "Show notes in their original order",
    "Use the date the note was written. Edits should leave its place in the list alone.",
    "The editor writes updatedAt on every save. Use createdAt as the primary sort key."],
  [5, "planning", "Pick an empty state for a new notebook",
    "Put the new-entry action where the entries will go. Keep the rest of the notebook quiet.",
    "Try the Create entry button in the space the first entry will occupy."],
  [6, "line", "Make highlights searchable",
    "Include the highlighted passage and its book title in the search results.",
    "Index the title alongside each passage so two editions can be told apart."],
  [7, "line", "Review the narrow notebook layout",
    "Read and edit an entry at 360 pixels. Check that the keyboard leaves the save action visible.",
    "Save stays visible with the keyboard open if the action bar follows the visual viewport."],
  [8, "line", "Keep the map position when going back",
    "Return to the same map center and zoom after opening a stop from the map.",
    "Store the camera in history state before opening a stop."],
  [9, "needs", "Tighten the reading list spacing",
    "Keep title and author together so an extra-long title doesn’t look like a second row.",
    "Should long titles wrap to two lines before the author?"],
  [10, "needs", "Add a keyboard shortcut for a new entry",
    "Use the existing shortcut sheet to show it. Leave text fields alone when a person is typing.",
    "Can I use Alt + N outside text fields?"],
  [11, "shipped", "Verify the date shown for overnight service",
    "Test the last train before midnight and the first one after it with the same service timetable.",
    "Both departures now use the service calendar. Checked the midnight rollover."],
  [0, "shipped", "Restore folded sections after reload",
    "Remember open sections per notebook and keep the default for newly created ones.",
    "Fold state survives a cold reload and stays separate for each notebook."],
  [4, "shipped", "Keep track of imported bookmarks",
    "Show how many rows were added and which rows already existed.",
    "A second import of the same file adds zero rows and reports all 12 duplicates."],
  [3, "shipped", "Compare quiet-hour departure times",
    "Check downtown and suburban routes against the weekend timetable.",
    "All 18 weekend fixtures match the published first and last trips."],
  [10, "shipped", "Make export filenames readable",
    "Include the notebook title and save date. Keep duplicate export names distinct.",
    "Duplicate exports get a numeric suffix. Titles with slashes work too."],
  [6, "shipped", "Let a reader undo a removed highlight",
    "Keep the undo action available while the list settles.",
    "Undo restores the passage and its original page anchor."],
  [8, "shipped", "Review the loading state for stop details",
    "Check that the stops stay in place while the timetable loads.",
    "The placeholder and the loaded stop use the same row height."],
  [7, "shipped", "Carry the filter into a shared notebook link",
    "Open the link in a clean session and verify the same entry selection.",
    "A clean session opens the shared view with both tags selected."],
  [11, "shipped", "Use the next service date after midnight",
    "Keep the day label in sync with the timetable query.",
    "The clock and the timetable now advance together at the service boundary."],
  [9, "shipped", "Keep page counts out of short book titles",
    "Give the reading progress its own line on narrow screens.",
    "At 320 px the page counter stays on the progress line."],
  [5, "shipped", "Add a plain text export",
    "Share an entry with headings and line breaks intact.",
    "Plain text keeps headings and blank lines in the round-trip check."],
  [4, "shipped", "Show renamed folders in search",
    "Refresh the search result label after a folder is renamed.",
    "Renaming invalidates the search index for just that folder."],
  [8, "shipped", "Catch duplicate arrival announcements",
    "Read a delayed route with a screen reader and listen for repeated updates.",
    "Only a change to the arrival minute triggers a new announcement."],
];

const shotKey = project => project.toLowerCase().replace(" ", "-");
const file = project => ({ "Field Notes": "notebook.ts", Northline: "station.ts", "Reading Room": "shelf.ts" })[project];

export function makeTicket(title, ask, project, owner, stage, time, note, suffix = "") {
  const at = iso(time), asked = iso(time - 18 * minute);
  const id = `${at.slice(0, 10)}-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}${suffix}`;
  return {
    id, title, ask, body: ask, project, owner, stage, state: stage === "line" ? "queued" : stage,
    area: project, kind: "feature", cls: "feature", level: "normal", modelLabel: owner.brain.model, effort: owner.brain.effort,
    source: { kind: "you", name: "You", label: "You" }, at, asked, movedAt: time, since: asked,
    liveAt: stage === "shipped" ? at : null, workedMs: 18 * minute, ownerNote: note,
    history: [{ kind: "asked", text: "Request opened", at: asked }, { kind: "assigned", who: owner, text: `Assigned to ${owner.name}`, at: iso(time - 17 * minute) }],
    comments: note ? [{ who: owner, at, text: note }] : [],
    updates: [{ at, text: note || ask }], shipments: [], shots: note ? [shotKey(project)] : [],
  };
}

export function comment(ticket, who, text, at) {
  ticket.comments.push({ who, text, at });
  ticket.updates.push({ at, text });
  Object.assign(ticket, { at, ownerNote: text });
}

export function move(ticket, stage, now) {
  const at = iso(now);
  Object.assign(ticket, { stage, state: stage === "line" ? "queued" : stage, at, movedAt: now });
  ticket.history.push({ at, kind: stage, text: { working: "Started work", line: "Added to Next", needs: "Waiting for your answer", shipped: "Released" }[stage] || stage });
}

function message(data, p, text, kind = "them", eventId) {
  const items = data.chats.get(p.id), at = iso(data.now);
  items.push({ id: eventId || `${p.id}-${items.length}`, at, kind, text, eventId });
  p.at = at;
  p.last = { at, text, mine: kind === "kaush" };
}

export function step(data, p, kind, label, detail, extra) {
  const at = iso(data.now), items = data.chats.get(p.id);
  let turn = items.findLast(i => i.active);
  if (!turn) {
    turn = { id: `${p.id}-work-${items.length}`, kind: "work", at, active: true, model: p.brain.model, effort: p.brain.effort };
    items.push(turn);
    p.workingSince = at;
  }
  const item = { kind, at, label, detail, ...extra };
  if (turn.steps) turn.steps.push(item);
  else turn.steps = [item];
  turn.tokens = 480 * turn.steps.length;
  turn.usd = turn.tokens / 24000;
  Object.assign(p, { at, working: true, last: { at, text: label, mine: false } });
  return turn;
}

export function finish(data, p, text) {
  const turn = data.chats.get(p.id).findLast(i => i.active);
  if (turn) Object.assign(turn, { active: false, compacting: null, end: iso(data.now), duration: data.now - Date.parse(turn.at) });
  p.working = false;
  p.workingSince = null;
  if (text) message(data, p, text);
}

export function mail(thread, sender, text, at) {
  thread.messages.push({ id: `${thread.id}-${thread.messages.length}`, sender, from: sender.name, at, text });
  thread.updatedAt = at;
}

export function createSampleData(start = Date.now()) {
  const people = roster.map(([id, name, role, project, model], i) => ({
    id, name, role, project, area: project,
    brain: { instanceId: model.startsWith("gpt") ? "codex" : "claudeAgent", model, effort: "high" },
    picture: true, status: "active", threadId: `10000000-0000-4000-8000-${String(i + 1).padStart(12, "0")}`,
    unread: i === 2 ? 1 : 0, mailSent: i + 4, working: false, tokens: i === 0 ? 94000 : 24000 + 4700 * i,
  }));
  const tickets = briefs.map(([index, stage, title, ask, note], i) => {
    const owner = people[index];
    const t = makeTicket(title, ask, owner.project, owner, stage, start - minute * (5 + i * 4), note);
    if (i === 0 || i === 4) t.level = "urgent";
    return t;
  });
  const chats = new Map(), conversations = [];
  // Keep story references independent of the visitor’s queue order.
  const data = { start, now: start, people, tickets, storyTickets: [...tickets], chats, conversations, crew: 4, priorities: [],
    receipts: new Map(), elapsed: 0, lessons: [], replies: new Map() };
  people.forEach((p, i) => {
    const t = tickets[i], path = file(t.project);
    chats.set(p.id, []);
    data.now = Date.parse(t.asked);
    message(data, p, t.title + ". " + t.ask, "kaush");
    data.now += minute;
    step(data, p, "search", `Find references in ${path}`, `rg -n "${path.split(".")[0]}" src`);
    step(data, p, "read", `Read src/${path}`, t.ask);
    step(data, p, "run", "Run the baseline suite", `npm test -- ${path.split(".")[0]}`);
    data.now += minute;
    finish(data, p, i === 0 ? "I’ll save the notebook and the first visible entry separately. A different notebook should still open at the top." : `I traced the ${t.project} flow through ${path}. The baseline suite passed.`);
    data.now += minute;
    message(data, p, i === 0 ? "Check a long notebook too. I want to get back to the entry I was reading." : "What would you check before shipping?", "kaush");
    data.now += minute;
    step(data, p, "check", "Replay on a phone", "playwright test --project=mobile");
    data.now = Date.parse(t.at);
    finish(data, p, t.ownerNote);
    if (t.stage === "shipped") chats.get(p.id).push({ kind: "shipped", request: t.id, title: t.title, at: t.at });
  });
  const replies = [
    "I’ll try a deleted entry and a slow page fetch. Send the row key when you have it.",
    "Try a two-line region with the largest text setting. The pins should stay aligned.",
    "I’ll switch networks twice during sync and check the editor focus.",
    "I’ll compare the last service tonight with the first one tomorrow at Central.",
    "Try editing yesterday’s note after midnight. It should stay below today’s entries.",
    "I’ll check that the empty folder and the empty notebook use different actions.",
    "Please include a passage that appears in both editions of the same book.",
    "Try the landscape keyboard too. That leaves only four lines above Save.",
    "I’ll open two stops from different zoom levels and go back twice.",
    "I’ll send a comparison using the longest title in the collection.",
    "I’ll make sure the shortcut leaves the search box alone.",
  ];
  tickets.forEach((t, i) => {
    const owner = t.owner;
    const cc = people.filter(p => p.project === t.project && p !== owner).slice(0, 2);
    const thread = { id: `${t.id}-ticket`, topic: t.title, owner: owner.id, ownerName: owner.name, cc, at: t.asked,
      work: { owner: owner.id, ownerName: owner.name, state: t.liveAt ? "done" : "accepted", result: t.liveAt ? t.ownerNote : "" }, messages: [] };
    mail(thread, cc[0], t.ask, t.asked);
    mail(thread, owner, t.ownerNote, t.at);
    mail(thread, cc[1], replies[i] || `Verified in ${t.project}. I’ve attached the screen to the ticket.`, t.at);
    conversations.push(thread);
  });
  data.now = start;
  data.releases = tickets.slice(11).map((ticket, i) => receipt(ticket, Date.parse(ticket.at), 80_000, (0xcaf618b0 + 731 * i).toString(16)));
  data.runs = Array.from({ length: 14 }, (_, i) => makeRun(data, i));
  data.handoff = conversations[0];
  data.train = [tickets[3], tickets[0], tickets[2], tickets[1]];
  data.trainStart = start;
  data.trainEnd = start + 140000;
  begin(data);
  return data;
}

function makeRun(data, i) {
  const duration = (83 + i * 19) * minute, at = data.start - i * 12 * 60 * minute;
  const workers = data.people.slice(i % 4, i % 4 + 6).map(p => ({ ...p, models: [p.brain.model], compactions: i % 3 }));
  const shipped = data.storyTickets.slice(11 + i % 7, 14 + i % 7).map(t => delivery(t, iso(at - minute * 55)));
  return {
    id: `run-demo-${i}`, title: i ? `${workers[0].project} · Build session ${14 - i}` : "Notebook and timetable updates",
    at: iso(at), start: iso(at - duration), end: i ? iso(at) : null, duration, state: i ? "done" : "live",
    counts: { shipped: shipped.length, mail: 21 + i, workers: workers.length }, workers, shipped,
    costs: [{ provider: "chatgpt", messages: 42 + i, value: 2.3 + i / 8 }, { provider: "claude", messages: 24 + i, value: 1.75 + i / 4 }],
    events: shipped.map(row => ({ ...row, kind: "Shipped" })), next: data.tickets.slice(4, 6).map(t => ({ ...delivery(t, t.at), title: t.title, owner: t.owner.name, next: "Waiting for a seat" })),
    moved: [delivery(data.tickets[7], iso(at - minute * 18))],
    incidents: [{ kind: "Reconnected", at: iso(at - minute * 38), label: "Station feed recovered after a retry" }],
  };
}
const delivery = (t, at) => ({ label: t.title, href: "/apps/company/work/" + t.id, at, shots: t.shots });

function begin(data) {
  const [lead, design, review] = data.people;
  if (!lead.paused && !data.replies.has(lead.id)) {
    step(data, lead, "search", "Find scroll restoration hooks", "rg -n restoreScroll src");
    step(data, lead, "read", "Read src/notebook.ts", "openNotebook → loadPage → restoreScroll");
    step(data, lead, "read", "Read tests/restore.spec.ts", "One short list fixture. No pagination coverage.");
  }
  if (!design.paused && !data.replies.has(design.id)) step(data, design, "look", "Measure saved places at 360 px", "Check pin, title and region labels");
  if (!review.paused && !data.replies.has(review.id)) step(data, review, "run", "Replay offline drafts", "npm test -- reconnect");
}

const leadSteps = [
  [2, "read", "Read src/pages.ts", "fetchPage appends 50 entries"],
  [6, "search", "Trace the entry key", "rg -n 'entryId|scrollTop' src"],
  [10, "edit", "Add a 120-entry fixture", "+ await openEntry(84)\n+ await page.reload()"],
  [14, "run", "Run restore.spec.ts", "npx playwright test restore.spec.ts"],
  [18, "check", "Short notebook passed", "Entry 12 is visible after reload"],
  [22, "check", "Failed · entry 84 is missing", "Expected row 84, got row 1. Only page one mounted.", { error: true }],
  [26, "read", "Inspect the failing trace", "restoreScroll fires 92 ms before page two arrives"],
  [30, "search", "Locate the page-ready event", "rg -n 'pageReady' src/pages.ts"],
  [34, "edit", "Wait for the anchor in notebook.ts", "- list.scrollTop = saved.offset\n+ await loadThrough(saved.entryId)\n+ reveal(saved.entryId)"],
  [38, "edit", "Handle a deleted anchor", "+ if (!entries.has(id)) return revealFirst()"],
  [42, "run", "Replay the failed test", "npx playwright test restore.spec.ts --repeat-each=3"],
  [48, "check", "3 of 3 reloads passed", "Entry 84 restored with 400 ms latency"],
  [52, "check", "Check the deleted entry fallback", "First surviving row selected"],
  [56, "run", "Run notebook regression tests", "npm test -- notebook"],
  [62, "check", "42 checks passed", "0 failures · 0 skipped"],
  [66, "mail", "Send the trace to design", "Please verify the same row on a narrow screen."],
];

const handoff = [
  [70, 1, "At 360 px, entry 84 stays visible. With the keyboard open the Save bar covers the bottom 48 px."],
  [84, 2, "I found a focus trap. Pressing Shift + Tab after reconnect lands on the hidden retry button."],
  [94, 0, "I’ll remove the retry control from the tab order as soon as the draft syncs."],
  [108, 1, "The sticky bar fits above the keyboard with an 8 px gap. I’ve sent the layout choice for approval."],
  [122, 2, "Retested in both directions. Focus now returns to the editor and the draft survives reconnect."],
  [136, 0, "Ready for release. The anchor fix can ship independently of the optional shortcut."],
];

// Each pass keeps earlier tickets, receipts and visitor edits in place.
function followUp(data, i) {
  const old = data.storyTickets[i];
  const next = makeTicket(old.title, old.ask, old.project, old.owner, "working", data.now, old.updates[0].text, "-" + data.elapsed);
  data.storyTickets[i] = next;
  data.tickets.unshift(next);
  return next;
}

function act(data, s) {
  const { people, storyTickets: tickets, now } = data;
  const [lead, design, reviewer, , builder] = people;
  const available = p => !p.paused && !data.replies.has(p.id);
  const work = (p, ...args) => available(p) && step(data, p, ...args);
  const say = (p, text) => available(p) && finish(data, p, text);
  if (s === 0) {
    begin(data);
    return;
  }
  const event = leadSteps.find(([at]) => at === s);
  if (event) work(lead, ...event.slice(1));
  if (s === 12 && data.urgent && !data.urgent.userChanged) work(data.urgent.owner, "edit", "Scope draft keys by notebook", "+ draftKey(notebookId, entryId)");
  if (s === 36 && data.urgent && !data.urgent.userChanged) work(data.urgent.owner, "check", "Reopen two notebooks offline", "Both drafts restored");
  if (s === 16) work(design, "look", "Compare 320 and 360 px", "The longest region wraps once");
  if (s === 28) work(reviewer, "check", "Reconnect with a dirty draft", "Simulate a 4 second outage");
  if (s === 40) work(design, "edit", "Adjust the saved row grid", "+ grid-template-columns: auto 1fr");
  if (s === 54) work(reviewer, "run", "Trace the retry button", "playwright test --grep focus");
  if (s === 68) say(lead, "All 42 checks passed. Entry 84 now waits for page two, and a deleted entry falls back to the first row. I’ve asked Inez to check the phone layout.");
  const letter = handoff.find(([at]) => at === s);
  if (letter) {
    const [, i, text] = letter;
    mail(data.handoff, people[i], text, iso(now));
    comment(tickets[0], people[i], text, iso(now));
    work(people[i], "mail", "Reply to the notebook handoff", text);
    data.runs[0].counts.mail++;
  }
  if (s === 88) work(lead, "edit", "Remove the hidden retry target", "- hidden = true\n+ retry.remove()");
  if (s === 104 && tickets[7].stage === "line" && !tickets[7].userChanged) {
    const decision = tickets[7];
    move(decision, "needs", now);
    const ask = "Approve the sticky Save bar above the keyboard at 360 px?";
    comment(decision, decision.owner, ask, iso(now));
    message(data, decision.owner, ask);
    decision.owner.unread++;
  }
  if (s === 114) work(reviewer, "check", "Tab through reconnect", "Editor → Save → back to editor");
  if (s === 132) say(design, "Phone comparison posted. The Save bar has 8 px of breathing room.");
  if (s === 140) work(lead, "ship", "Build the release candidate", "Bundle the notebook and focus changes");
  if (s === 156) work(lead, "run", "Run release checks", "npm run test:release");
  if (s === 188) work(lead, "check", "Verify six production routes", "Check saved notebooks and drafts");
  if (s === 204) work(lead, "ship", "Restart and check health", "Compare the release ID with the candidate");
  if (s === 220) {
    if (tickets[4].liveAt) followUp(data, 4);
    if (!tickets[4].userChanged && tickets[4].stage !== "working") move(tickets[4], "working", now);
    data.train.push(tickets[4]);
    work(builder, "read", "Inspect the reading list sort", "src/shelf.ts");
    work(lead, "read", "Audit the release trace", "Compare phone and desktop recordings");
  }
  if (s === 226 || s === 236) {
    const task = s === 226 ? "Replay slow pagination" : "Audit keyboard focus";
    if (work(lead, "agent", task, "Parallel replay", { agent: { model: "GPT-6.1 Sol", task } })) {
      const worker = data.runs[0].workers.find(w => w.id === lead.id);
      (worker.helpers ??= []).push({ model: lead.brain.model, usd: 0.12 });
    }
  }
  if (s === 248 && available(lead)) {
    const turn = step(data, lead, "save", "Save the release checkpoint", "Keep the anchor key, failing trace and release ID");
    turn.compacting = iso(now);
    lead.tokens = 120000;
  }
  if (s === 258 && available(lead)) {
    const turn = step(data, lead, "read", "Resume from the checkpoint", "Both replays are still running");
    delete turn.compacting;
    lead.tokens = 18500;
    lead.compactions = (lead.compactions || 0) + 1;
  }
  if (s === 268) work(builder, "edit", "Sort by original date", "- updatedAt\n+ createdAt");
  if (s === 276) {
    const turn = data.chats.get(lead.id).at(-1);
    for (const item of turn.steps || []) if (item.agent) Object.assign(item.agent, { result: "Passed on both viewports.", tokens: 3200, ms: now - Date.parse(item.at), usd: 0.12 });
    say(lead, "Both replays passed after the restart. I saved the slow-load trace with the ticket.");
  }
  if (s === 284) work(reviewer, "check", "Confirm the offline fix", "Retry control removed, 42 checks green");
  if (s === 294) work(builder, "check", "Edit a note from last week", "The row stayed between its original neighbours");
  if (s === 302) {
    if (!data.lessons.length) data.lessons.unshift({ lesson: "A saved offset is unreliable while pages are loading.", guard: "Reload at row 84 with page two delayed by 400 ms." });
    const run = data.runs[0];
    run.end = iso(now);
    run.state = "done";
    run.workers.forEach(w => w.active = false);
    const next = makeRun(data, 0);
    data.runs.unshift({ ...next, id: "run-live-" + data.elapsed, title: "Reading Room and notebook follow-up",
      start: iso(now), at: iso(now), duration: 0, shipped: [], events: [], counts: { ...next.counts, shipped: 0, mail: 0 },
      costs: next.costs.map(c => ({ ...c, messages: 0, value: 0 })) });
  }
  if (s === 314) work(builder, "mail", "Send the stable sort fixture", "Cover a second edit after midnight");
  if (s === 326) {
    const urgent = makeTicket("Recover a draft after switching notebooks", "Reopen a draft saved offline in a second notebook.", "Field Notes", people[10], "line", now, "A second notebook overwrites the local draft key.", "-" + data.elapsed);
    urgent.level = "urgent";
    data.tickets.unshift(urgent);
    data.urgent = urgent;
  }
  if (s === 342) {
    data.train.splice(1, 0, data.urgent);
    if (data.urgent.userChanged) return;
    move(data.urgent, "working", now);
    work(data.urgent.owner, "search", "Find shared draft keys", "rg -n draftKey src");
  }
  if (s === 356) {
    say(builder, "The original creation date now survives edits. I’ve sent the fixture to review.");
    for (const i of [0, 1, 2]) {
      const next = followUp(data, i);
      if (i === 0) {
        data.handoff = { ...data.handoff, id: next.id + "-ticket", messages: [], at: iso(now) };
        mail(data.handoff, lead, "Regression pass on the next notebook build. Please recheck pagination and focus.", iso(now));
        data.conversations.unshift(data.handoff);
        message(data, lead, "Please check the long list again on the next build.", "kaush");
      }
    }
    data.train.push(tickets[0], tickets[2], tickets[1]);
  }
}

export function updateSampleData(data, time = Date.now()) {
  const until = Math.floor((time - data.start) / 2000) * 2;
  while (data.elapsed < until) {
    data.elapsed += 2;
    data.now = data.start + data.elapsed * 1000;
    const run = data.runs[0];
    run.duration = data.now - Date.parse(run.start);
    run.at = iso(data.now);
    if (data.now === data.trainEnd) ship(data);
    act(data, data.elapsed % 360);
    for (const p of data.people) if (p.working) p.tokens += 160;
    for (const w of data.runs[0].workers) {
      const p = data.people.find(p => p.id === w.id);
      Object.assign(w, { active: p.working, tokens: p.tokens, compactions: p.compactions });
    }
    if (data.elapsed % 10 === 0) {
      for (const cost of data.runs[0].costs) {
        cost.value += 0.04;
        cost.messages++;
      }
    }
  }
}

export function respond(data, person, text, eventId, notify) {
  const ticket = data.tickets.find(t => t.owner === person && t.stage !== "shipped") || data.tickets.find(t => t.owner === person);
  const subject = text.trim().slice(0, 90);
  const check = /phone|mobile|width|layout/i.test(text) ? ["Compare the narrow layout", "The 360 px check keeps the action in view."] :
    /test|check|fail/i.test(text) ? ["Replay the regression suite", "The regression suite passed with the slow-load fixture."] :
    ["Read the latest ticket update", ticket.ownerNote || ticket.ask];
  person.paused = false;
  finish(data, person);
  message(data, person, text, "kaush", eventId);
  step(data, person, "search", "Find the matching ticket", subject);
  const actions = [
    () => step(data, person, "read", "Read " + file(ticket.project), ticket.ask),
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

function receipt(ticket, at, ms, commit) {
  ticket.shipments.push({ at: iso(at), commit, text: "Health check passed" });
  return {
    at, startedAt: at - ms, queuedAt: at - ms - 37000, ms, commit, outcome: "shipped",
    from: ticket.owner, tickets: [ticket], model: ticket.owner.brain.model, releaseId: "release-" + commit,
    phases: { build: 16000, tests: ms - 48000, verify: 16000, restart: 8000, health: 8000 },
    checks: { status: "passed", testCount: 42 }, trail: [{ at: at - 32000, text: "42 checks passed" }, { at, text: "Release is live", tone: "done" }],
  };
}

const commitAt = (data, offset) => (0x77952d + data.releases.length + offset).toString(16);

function ship(data) {
  const { now, train, runs } = data, ticket = train.shift();
  const p = ticket.owner;
  if (ticket.stage === "working") {
    move(ticket, "shipped", now);
    ticket.liveAt = iso(now);
    const release = receipt(ticket, now, now - data.trainStart, commitAt(data, 0));
    data.releases.unshift(release);
    const row = delivery(ticket, iso(now));
    runs[0].shipped.unshift(row);
    runs[0].counts.shipped++;
    runs[0].events.push({ ...row, kind: "Shipped" });
    if (!data.replies.has(p.id) && !p.paused) {
      step(data, p, "ship", "Health check passed", release.commit);
      finish(data, p, `**${ticket.title}** is live. All 42 checks passed and the server confirmed ${release.commit}.`);
      data.chats.get(p.id).push({ kind: "shipped", request: ticket.id, title: ticket.title, at: iso(now) });
    }
  }
  data.trainStart = now;
  const s = data.elapsed % 360;
  // The overnight service change leads the first pass. Later passes
  // make room for the urgent draft fix before the next notebook release.
  const next = { 52: 140, 140: 220, 220: 288, 288: 354, 354: 412 }[s];
  data.trainEnd = now + (next - s) * 1000;
}

export function releaseBoard(data, now = data.now) {
  const { releases: history, train, trainStart: start, trainEnd: end } = data;
  const [ticket, ...queue] = train;
  const step = now < start + 16000 ? "build" : now < end - 32000 ? "tests" : "going live";
  const trail = [[start, "Building " + ticket.project], [start + 16000, "Running 42 test files"],
    [end - 32000, "Verifying the bundle"], [end - 16000, "Restarting the service"],
    [end - 8000, "Checking release identity"], [end - 2000, "Health passed"]]
    .filter(([at]) => at <= now).map(([at, text]) => ({ at, text }));
  const waiting = queue.map((t, i) => ({ requestId: t.id, from: t.owner, commit: commitAt(data, i + 1), tickets: [t], at: t.movedAt, priority: t.level }));
  const running = {
    commit: commitAt(data, 0), from: ticket.owner, tickets: [ticket], model: ticket.owner.brain.model,
    step, startedAt: start, queuedAt: start - 37000, trail, stepAt: trail.at(-1).at,
    usual: { build: 16000, tests: end - start - 48000, verify: 16000, restart: 8000, health: 8000 },
    build: { files: 42, endedAt: step === "build" ? undefined : start + 16000 },
    testProgress: step === "build" ? null : {
      startedAt: start + 16000, finishedAt: step === "going live" ? end - 32000 : undefined,
      completed: Math.min(42, Math.floor((now - start - 16000) * 42 / (end - start - 48000))), total: 42, failures: 0,
    },
    verify: step === "going live" ? { passes: [{
      mine: true, startedAt: end - 32000, endedAt: now >= end - 16000 ? end - 16000 : undefined,
      total: 6, done: Math.min(6, Math.floor((now - end + 32000) * 6 / 16000)),
    }] } : undefined,
    restart: { stages: ["validate selection/imports", "verify selected snapshot", "link server imports", "read managed release history", "hand over beside the serving release", "wait for selected health"].map((stage, i) => {
      const startedAt = end - 16000 + i * 1300;
      return { stage, startedAt, endedAt: now >= startedAt + 1300 ? startedAt + 1300 : undefined };
    }).filter(row => row.startedAt <= now) },
    healthProgress: { steps: ["restart", "health"].map((id, i) => {
      const startedAt = end - (i ? 8000 : 16000), endedAt = end - (i ? 2000 : 8000);
      return { id, startedAt, endedAt: now >= endedAt ? endedAt : undefined, state: now >= endedAt ? "passed" : "running" };
    }).filter(row => row.startedAt <= now) },
  };
  const fixed = history.at(-1);
  return {
    at: now, live: { commit: history[0].commit, at: history[0].at }, liveReceipt: history[0], history, running, waiting,
    gates: { canSave: false, releaseTests: true },
    incidents: [{ id: "duplicate-alert", title: "An arrival was announced twice", since: fixed.at - 420000,
      resolvedAt: fixed.at, detail: "A reconnect replayed a stale arrival. The repair compares departure minutes before announcing.",
      changes: fixed.tickets, repair: fixed.tickets[0], attempts: [fixed] }],
    afterTests: { status: "passed", completed: 42, total: 42, lastFinishedAt: history[0].at },
    waits: { known: true, running: 1, rows: [{
      key: "sample-release", lane: "Release", state: "run", job: step, ms: now - start, usualMs: end - start,
      who: ticket.owner, ticket, waiters: waiting.map(w => ({ who: w.from, ticket: w.tickets[0], job: "Build" })),
    }] },
  };
}

export function events(data) {
  const current = { id: "archive", title: "Archive reviewed screenshots", action: { kind: "screenshots", href: "/apps/company/settings/storage" },
    status: "scheduled", startAt: data.start + 3600000, readAt: data.now, finishing: [] };
  const recent = [{ ...current, id: "last-archive", startAt: data.start - 86400000, status: "done",
    result: { summary: "Archived 16 reviewed screens", at: iso(data.start - 86340000) } }];
  return { current, recent, events: [current, ...recent], canSave: false };
}

export function scheduler(data) {
  const { now, crew, tickets } = data;
  const active = data.people.filter(p => p.working);
  const step = 5 * minute;
  const from = Math.floor((now - 3 * 60 * minute) / step) * step;
  return {
    at: now, crew,
    seats: active.map(person => ({
      person, ticket: tickets.find(t => t.owner === person && t.stage === "working") || tickets.find(t => t.owner === person),
      provider: person.brain.instanceId === "codex" ? "chatgpt" : "claude", since: Date.parse(person.workingSince),
      model: person.brain.model, brain: person.brain, state: "working",
    })),
    next: tickets.filter(t => t.stage === "line").slice(0, 5).map(ticket => ({ ticket, to: ticket.owner, why: "seat", readySince: ticket.movedAt })),
    waiting: tickets.filter(t => t.stage === "needs").map(ticket => ({ person: ticket.owner, ticket, wake: "kaush",
      on: ticket.ownerNote, at: ticket.movedAt, href: "/apps/company/" + ticket.owner.id })),
    idle: data.people.filter(p => !p.working), parked: [], event: events(data).current,
    budgets: ["ChatGPT", "Claude"].map((name, i) => ({ name, used: Math.min(85, (i ? 59 : 38) + Math.floor(data.elapsed / (i ? 78 : 60))), cap: 85, resets: data.start + 3 * 86400000 })),
    windDown: { runningTurns: active.length, estimateMs: 55000 },
    heartbeat: {
      from, to: now, step,
      busy: Array.from({ length: 37 }, (_, i) => i === 36 ? active.length : (i * 7 + Math.floor(i / 5)) % 5),
      ships: data.releases.filter(row => row.at >= from).map(row => ({
        at: row.at, outcome: row.outcome, title: row.tickets[0].title, href: "/apps/company/work/" + row.tickets[0].id,
      })),
    },
  };
}
