import { releaseBoard, scheduler } from "./sample-data.js";

const day = 86_400_000;
const date = time => new Date(time).toISOString().slice(0, 10);

export const note = {
  path: "handbook/Operating-Model.md", title: "Operating Model", type: "doc",
  what: "How a ticket goes from request to release.",
};

export function operatingModel(data) {
  const teamRows = data.people.map(p => `| ${p.role} | ${p.name} (${p.id}) | ${p.brain.model} |`);
  return ["# Working in Corp", "", "## The team", "", "| Role | Agent | Model |", "| --- | --- | --- |", ...teamRows,
    "", "## The rules", "", "1. **Keep the request on the ticket.** Use chat to work through the details.",
    "2. **Write down what you checked.** Leave the next person enough detail to pick it up.",
    "3. **Check what went live.** A passing test and a live release are two different steps."].join("\n");
}

export function flowMap() {
  const stages = [
    ["kaush", "New request", "input", "Write down what needs to change.", "Request"],
    ["ticket", "Ticket", "store", "Keep the request and its history together.", "Work"],
    ["router", "Assign", "code", "Put the work in an agent’s queue.", "Work"],
    ["owners", "Build", "agent", "Make the change and leave a note for the reviewer.", "Build"],
    ["checks", "Check", "guard", "Run tests and review the change.", "Build"],
    ["release", "Release", "code", "Put the candidate through the release line.", "Delivery"],
    ["package", "Live version", "store", "Record the version that went live.", "Delivery"],
  ];
  return {
    lanes: [...new Set(stages.map(stage => stage[4]))].map(label => ({ id: label, label })),
    nodes: stages.map(([id, label, kind, what, lane]) => ({ id, label, kind, what, lane })),
    edges: stages.slice(1).map(([to], i) => ({ from: stages[i][0], to, label: "Next" })),
  };
}

export function picture(data) {
  const releases = releaseBoard(data);
  const state = scheduler(data);
  const flags = state.waiting.map(w => ({ key: w.ticket.id, what: w.on, who: w.person, href: w.href, detail: w.ticket.title }));
  return {
    at: state.at, clear: false, counts: { working: state.seats.length, waiting: releases.waiting.length, blocked: 1, flagged: flags.length },
    unread: ["the offline tablet"], flags, slots: releases.waits,
    holds: [{ what: "Northline · weekend import", effect: "Keep the published timetable until the feed resumes.", untilAt: data.start + 3600000 }],
    jobs: [{ name: "Rebuild the Reading Room index", ms: 12000 + data.elapsed * 1000 }, { name: "Check station feed freshness", ms: 15000 }],
    line: [releases.running, ...releases.waiting].map((release, i) => ({
      key: release.commit, commit: release.commit, who: release.from, tickets: release.tickets,
      carries: release.tickets.map(ticket => ({ commit: release.commit, ticket, subject: ticket.project, who: ticket.owner })),
      state: i ? "waiting" : "running", doing: releases.running.trail.at(-1).text, reason: "Waiting for the release slot",
    })),
    threads: { rows: state.seats.map(({ person, ticket, since }) => {
      const turn = data.chats.get(person.id).findLast(item => item.active);
      return {
        who: person, state: "working", word: turn.compacting ? "Compacting" : person.last.text, ticket, sinceMs: data.now - since,
        tasks: turn.steps.filter(item => !item.agent).slice(-3).map(item => ({ title: item.label, state: item.error ? "failed" : item === turn.steps.at(-1) ? "working" : "done", ms: data.now - Date.parse(item.at) })),
        children: [{ title: person.project + " · fixture runner", state: "working", sinceMs: data.now - since },
          ...turn.steps.filter(item => item.agent).map(item => ({ title: item.agent.task, state: "working", sinceMs: data.now - Date.parse(item.at) }))],
      };
    }), resting: state.idle.length },
  };
}

export function longRuns(data) {
  const records = data.runs.map((run, i) => {
    const agent = run.workers[0];
    const shipped = run.shipped.map(item => ({ id: item.href.split("/").at(-1), title: item.label }));
    const usd = run.costs.reduce((sum, cost) => sum + cost.value, 0);
    return {
      id: run.id.replace("run-", "lr-"), name: agent.name, staff: agent.id, picture: true, model: agent.brain.model, effort: "high",
      ms: run.duration, start: run.start, end: run.end, active: i === 0, ended: i === 0 ? "running" : "shipped",
      shipped, tickets: shipped, usd, usdPerShip: usd / Math.max(1, shipped.length), turns: 8 + i, tokens: agent.tokens, compactions: agent.compactions ?? 0,
    };
  });
  const completed = records.slice(1);
  return {
    at: new Date(data.now).toISOString(), runs: records.length, records, running: records.slice(0, 1),
    boards: {
      longest: completed.toSorted((a, b) => b.ms - a.ms),
      mostShipped: completed.toSorted((a, b) => b.shipped.length - a.shipped.length),
      cheapestPerShip: completed.toSorted((a, b) => a.usdPerShip - b.usdPerShip),
    },
  };
}

export function review(data) {
  const monday = data.start - ((new Date(data.start).getUTCDay() + 6) % 7) * day;
  const weeks = Array.from({ length: 5 }, (_, i) => {
    const from = date(monday - i * 7 * day);
    const to = date(monday - (i * 7 - 6) * day);
    const shipped = i ? data.tickets.filter(t => t.liveAt && Date.parse(t.liveAt) < data.start).slice(i, i + 9) : data.tickets.filter(t => t.liveAt);
    const people = data.people.map((person, j) => {
      const cost = (12 + j * 4 + (i ? i : Math.floor(data.elapsed / 60))) / 10;
      return { ...person, role: j === 0 ? "ceo" : person.role, shipped: shipped.filter(t => t.owner === person),
        claudeUsd: person.brain.instanceId === "claudeAgent" ? cost : 0, codexUsd: person.brain.instanceId === "codex" ? cost : 0 };
    });
    return {
      week: from, from, to, partial: i === 0, costKnown: true,
      snapshot: { people: people.map(p => {
        const pending = data.tickets.filter(t => t.owner.id === p.id && !t.liveAt && t.stage !== "closed");
        const oldest = Math.min(data.now, ...pending.map(t => Date.parse(t.asked)));
        return { id: p.id, name: p.name, model: p.brain.model + " " + p.brain.effort, daysOnStaff: 7, idleDays: p.shipped.length ? 1 : 2,
          queue: { open: pending.length, oldestH: Math.round((data.now - oldest) / 3600000) } };
      }) },
      people, totals: { shipped: shipped.length, onStaff: people.length,
        claudeUsd: people.reduce((sum, p) => sum + p.claudeUsd, 0), codexUsd: people.reduce((sum, p) => sum + p.codexUsd, 0),
        otherClaudeUsd: 0, otherCodexUsd: 0 },
      stuck: [{ ...data.storyTickets[7], day: from, from: people[1].name, to: people[7].name, why: "Independent keyboard review" }],
      hires: [{ ...people.at(-1 - i), at: from, reason: "Cover narrow screens and offline checks" }], retirements: [],
      notes: [{ date: from, lines: ["Keep checking offline drafts before the next notebook release.", "The station list needs one more pass on narrow screens.",
        ...(!i ? data.lessons.map(l => l.lesson) : [])] }],
    };
  });
  return { weeks, trend: weeks.toReversed().map(w => ({ ...w.totals, week: w.week, partial: w.partial, stuck: w.stuck.length })) };
}

export function efficiency(data) {
  const week = review(data).weeks[0];
  const usd = week.totals.claudeUsd + week.totals.codexUsd;
  const threads = week.people.map(p => ({
    threadId: p.threadId, staff: p.id, name: p.name, picture: p.picture, usd: p.claudeUsd + p.codexUsd,
    href: "/apps/company/" + p.id, records: data.chats.get(p.id).length,
    shipped: p.shipped.map(t => ({ title: t.title, href: "/apps/company/work/" + t.id })),
  }));
  const cost = share => ({ share, usd: usd * share });
  const pairs = data.people.filter(p => p.compactions).map(p => ({
    afterThread: p.threadId, name: p.name, beforeInput: 120000, afterInput: 18500, reduction: 1 - 18500 / 120000,
  }));
  return {
    since: new Date(data.now - 7 * day).toISOString(), until: new Date(data.now).toISOString(),
    basis: "Ticket receipts and model usage in the sample workspace.", spending: { usd },
    shippedTickets: week.totals.shipped, perShippedTicket: usd / week.totals.shipped,
    breakdown: { company: cost(0.18), building: cost(0.82), unknown: cost(0) },
    releases: { attempts: data.releases.length, failed: 0, failureRate: 0 },
    topThreads: threads.sort((a, b) => b.usd - a.usd).slice(0, 5),
    handovers: { basis: "Input size before and after a saved checkpoint.", pairs },
  };
}

export function models(data) {
  const unique = new Map(data.people.map(p => [p.brain.model, p.brain.instanceId]));
  const labels = { "gpt-6.1-sol": "GPT-6.1 Sol", "claude-opus-4-7": "Claude Opus 4.7", "claude-sonnet-4-6": "Claude Sonnet 4.6" };
  return {
    source: { ok: true, importedAt: data.start, catalogFetchedAt: data.start },
    credit: { text: "Sample usage from this demo.", links: [] },
    models: [...unique].map(([model, provider], i) => ({ name: labels[model], lab: provider === "codex" ? "OpenAI" : "Anthropic",
      usageTurns30d: 84 - i * 19, picks: { smartest: "high", value: "medium" },
      efforts: [{ effort: "medium", intelligence: 75 - i, costPerTask: 0.62, tokensPerTask: 14800 },
        { effort: "high", intelligence: 88 - i, costPerTask: 1.2 + i * 0.56, tokensPerTask: 29000 + i * 1000, ours: { tickets: 16 - i * 3, shipRate: 90 - i * 6, usdPerShip: 1.2 + i * 0.56 } }],
    })),
  };
}

export function health(data) {
  const at = new Date(data.now).toISOString();
  const rows = ["phone", "ipad", "desktop"].flatMap((viewport, i) => ["now", "work", "releases"].map((route, j) => ({
    at, key: viewport + "-" + route, viewport, route: "/apps/company/" + route, loadMs: 430 - i * 30 + j * 15, frameP95Ms: 16.8, longTaskMs: 0,
  })));
  const history = Object.fromEntries(rows.map(r => [r.key, [2, 1, 0].map(i => ({ ...r, at: new Date(data.start - i * day).toISOString(), day: date(data.start - i * day), loadMs: r.loadMs + i * 18 }))]));
  const largest = [{ path: "screens/field-notes.svg", growthBytes: 48000, bytes: 98000 }];
  return { at, acceptance: { products: { mail: { ok: true, at, checks: [
    { name: "Delivery", detail: "Sent a CC reply and reopened the thread.", ok: true },
    { name: "Search", detail: "Matched the latest handoff by subject.", ok: true },
  ] } } },
    smoothness: { latest: { at, rows, release: data.releases[0].commit }, history, limitation: "Sample timings.",
      baselines: Object.fromEntries(rows.map(r => [r.key, history[r.key][0]])) },
    hygiene: { at, nextAt: new Date(data.now + 7 * day).toISOString(), targets: { diskBytes: 2e9, weeklyGrowthBytes: 6e7, duplicateHelpers: 0, strayProcesses: 0, idleCpuPercent: 5, idleRamBytes: 2e9 },
      disk: { bytes: 1.42e9, complete: true, excluded: "Build cache excluded." }, growth: { weeklyBytes: 4e7, since: new Date(data.now - 7 * day).toISOString(), largest, largestFiles: largest },
      guards: { duplicateHelpers: 0, exceptions: 0 }, resources: { available: true, stray: [] }, idle: { at, cpuPercent: 1.2, ramBytes: 840e6 } },
    checks: [
    { id: "stall", name: "Stalled agents", ok: true, value: 0, budget: 0, unit: "count" },
    { id: "request:/api/company/people", name: "Agent list", ok: true, value: 120 + data.elapsed % 32, budget: 300, unit: "ms" },
    { id: "request:/api/company/work", name: "Work list", ok: true, value: 165 + data.elapsed % 32, budget: 350, unit: "ms" },
    { id: "request:/api/company/ships", name: "Release status", ok: true, value: 204, budget: 350, unit: "ms" },
  ] };
}

export const roles = {
  builder: "Reproduce a reported failure with a small fixture. Keep the change focused, share the diff and attach a passing regression check. Follow the candidate through the health check.",
  designer: "Check the smallest screen first. Record how the layout behaves with long labels, an open keyboard and larger type. Send the measurements and a screen to the builder.",
  reviewer: "Replay the original failure on the candidate. Check keyboard navigation in both directions, slow connections and cold starts. Report the first step where the result differs.",
  researcher: "Compare the request with the last release and recent reports. Identify a repeatable example, list the assumptions and ask for a decision when the evidence is split.",
};

export function library(data) {
  const doc = (title, what, text) => ({ path: "handbook/" + title.replaceAll(" ", "-") + ".md", title, type: "doc", what, text });
  const folders = [
    { id: "team", label: "How we work", items: [
      { ...note, text: operatingModel(data) },
      doc("Architecture", "How a notebook survives a reload.", `## One key per notebook

Store the notebook ID and first visible entry ID together. A scroll offset alone drifts when a row wraps or a new note arrives.

## Cold start

1. Open the last notebook from local storage.
2. Load pages of 50 entries until the anchor appears or the cursor ends.
3. Reveal the anchor once. If it was deleted, focus the first surviving entry.

## Offline writes

Keep the draft in a separate queue keyed by notebook and entry. A reconnect acknowledges only the revision it saved.`),
      doc("Release Playbook", "From a green build to a healthy service.", `## Before joining the line

Include a ticket, a reproducible example and a screen from the smallest supported width. The reviewer should be able to repeat the check without the author.

## Promote one candidate

Build a clean bundle, run all 42 checks and verify the six entry routes. Restart only after all three stages pass.

## Recovery

Compare the reported commit with the candidate. On a mismatch keep the previous bundle live, pause the line and send the trace to the owner. Record the repair on the same ticket.`),
    ] },
    { id: "evidence", label: "Design and incidents", items: [
      doc("Postmortem", "Northline announced the same train twice.", `## Impact

After a connection dropped, screen readers announced the last arrival again. The schedule on screen stayed correct.

## Timeline

- 09:12 · A reviewer reproduced the duplicate at Central.
- 09:19 · The builder traced it to the cached response replay.
- 09:26 · A regression test confirmed one announcement per departure minute.

## Follow-up

Keep both reconnect and genuine delay fixtures. A changed minute must still trigger the live region.`),
      doc("Design Tokens", "Shared dimensions across the three apps.", `## Rhythm

Use 4 px for the smallest gap, 8 px between related controls and 16 px between groups. A tap target occupies at least 44 px even when the icon is smaller.

## Type

Set body text at 16 px with a 24 px line height. Use tabular digits for station times. Keep the author below a long book title.

## Keyboard

Keep a 2 px focus ring and an 8 px gap above the keyboard. Verify both tab directions at 360 px.`),
      { type: "link", path: "handbook/release.link", title: "Release train", url: "/apps/company/releases", site: "Corp", what: "Open the active build." },
      ...["field-notes", "northline", "reading-room"].map(key => ({ path: `screens/${key}.svg`, type: "image", title: key.replace("-", " ") + " · layout proof", what: "Screen attached to the release review." })),
    ] },
    { id: "roles", label: "Role cards", items: Object.entries(roles).map(([role, duties]) => ({
      type: "doc", title: role[0].toUpperCase() + role.slice(1), path: `roles/${role}.md`,
      what: duties.split(".")[0] + ".", text: `## Responsibilities\n\n${duties}\n\n## Team\n\n${data.people.filter(p => p.role === role).map(p => `- ${p.name} · ${p.project}`).join("\n")}`,
    })) },
  ];
  for (const folder of folders) for (const item of folder.items) {
    item.updated = new Date(data.start - 3600000).toISOString();
  }
  return { folders, pins: [folders[0].items[0]] };
}

export function improvement(data) {
  const summary = { companyShare: 75, company: 6, kaush: 2, unknown: 0, resolveHours: 0.45, repeats: 1,
    ships: data.releases.length, pricedShips: data.releases.length, costPerShip: 1.36 };
  const series = interval => Array.from({ length: 7 }, (_, i) => ({
    ...summary, label: date(data.now - (6 - i) * day * interval), resolveHours: 0.45 + (6 - i) / 10,
    ships: 3 + i, pricedShips: 3 + i, costPerShip: 1.96 - i / 10,
  }));
  return { summary, daily: series(1), weekly: series(7), basis: "Release receipts and ticket handoffs", since: data.start - 49 * day,
    lessons: [...data.lessons,
      { lesson: "Reconnect can repeat an arrival announcement.", guard: "Replay the same minute twice and count live-region updates." },
      { lesson: "An edit must preserve reading order.", guard: "Change a title and verify the adjacent notes." }],
    open: data.tickets.filter(t => t.stage === "needs").map(t => ({ ticket: t.id, title: t.title, ownerName: t.owner.name })),
  };
}

export function upgrades(data) {
  const entries = ["Cache notebook pages by cursor", "Share a timetable index"].map((title, i) => {
    const liveAt = data.start - (5 + i) * day;
    return { title, at: liveAt, liveAt, intent: "Reduce row latency after a cold start.", authorName: data.people[i * 3].name,
      targets: ["latency"], before: { values: { latency: 280 + i * 20 } }, verdict: "improved", commit: (0xade473 + i).toString(16),
      checks: [1, 3].map(day => ({ day, verdict: "improved", after: { values: { latency: 180 + 10 * i - day * 12 } } })),
    };
  });
  return { entries, metrics: { latency: { label: "List response", unit: "ms" } }, summary: { improved: 2, worse: 0, "no-effect": 0 },
    at: data.start, nextRunAt: data.start + day, schedule: "Daily at 09:00" };
}

export function tools(at) {
  return [["Playwright", "browser_snapshot", "browser_click"], ["Paper", "get_artboard", "get_screenshot"],
    ["Linear", "list_issues", "get_issue"], ["GitHub", "list_commits", "get_file_contents"]].map(([name, ...tools]) => ({
    id: name.toLowerCase(), name, group: "builders", enabled: true, state: "connected", at, kind: "MCP", tools,
    providers: ["ChatGPT", "Claude"], source: "Sample workspace", evidence: "Tool check passed", access: "Local preview",
    accessDetail: "Recorded examples only", calls: tools.map(tool => ({ tool, ok: true })),
  }));
}

export function github(data) {
  const repos = ["field-notes", "northline-transit", "reading-room"].map(name => ({ name, branch: "main", visibility: "private", url: "https://example.invalid/" + name }));
  const last = data.releases[0], pending = releaseBoard(data).running;
  return { checkedAt: data.now, account: { state: "signed-in", login: "demo-studio" }, repository: repos[0], repos,
    attempt: { state: "passed", at: last.at }, lastPush: { at: last.at, hash: last.commit, url: repos[0].url },
    pending: { ahead: 1, behind: 0, fileCount: 2, comparisonSource: "main", files: ["src/notebook.ts", "tests/restore.spec.ts"],
      commits: [{ subject: pending.tickets[0].title, hash: pending.commit, at: pending.startedAt }] },
    scope: { description: repos.map(r => r.name).join(", "), excluded: "Build output and local settings stay out of backups." },
  };
}
