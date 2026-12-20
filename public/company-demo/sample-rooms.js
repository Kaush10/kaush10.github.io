import { releaseBoard, scheduler } from "./sample-data.js";

const day = 86_400_000;
const date = time => new Date(time).toISOString().slice(0, 10);

export const note = {
  path: "projects/company/OPERATING-MODEL.md", title: "Working in Corp", type: "doc",
  what: "How a ticket goes from request to release.",
};

export function operatingModel(data) {
  const teamRows = data.people.slice(0, 6).map(p => `| ${p.role} | ${p.name} (${p.id}) | ${p.brain.model} |`);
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
  return {
    at: state.at, clear: false, counts: { working: state.seats.length, waiting: releases.waiting.length, blocked: 0, flagged: 0 },
    unread: [], flags: [], holds: [], jobs: [],
    line: [releases.running, ...releases.waiting].map((release, i) => ({
      key: release.commit, commit: release.commit, who: release.from, tickets: release.tickets, carries: [],
      state: i ? "waiting" : "running", doing: "Checking candidate", reason: "Waiting for the release slot",
    })),
    threads: { rows: state.seats.map(seat => ({ who: seat.person, state: "working", word: "Building", ticket: seat.ticket, tasks: [], children: [] })), resting: state.idle.length },
  };
}

export function longRuns(data) {
  const records = data.runs.map((run, i) => {
    const agent = run.workers[0];
    const shipped = run.shipped.map(item => ({ id: item.href.split("/").at(-1), title: item.label }));
    const usd = 1.12 + i * 0.21;
    return {
      id: `lr-demo-${i}`, name: agent.name, staff: agent.id, picture: false, model: agent.brain.model, effort: "high",
      ms: run.duration, start: run.start, end: run.end, active: i === 0, ended: i === 0 ? "running" : "shipped",
      shipped, tickets: shipped, usd, usdPerShip: usd / Math.max(1, shipped.length), turns: 8 + i, tokens: 32000 + i * 4150, compactions: i % 3,
    };
  });
  const completed = records.slice(1);
  return {
    at: new Date().toISOString(), runs: records.length, records, running: records.slice(0, 1),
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
    const shipped = data.tickets.filter(t => t.stage === "shipped").slice(i, i + 9);
    return {
      week: from, from, to, partial: i === 0, costKnown: true,
      people: data.people.map((person, j) => ({ ...person, role: j === 0 ? "ceo" : person.role,
        shipped: shipped.filter(t => t.owner?.id === person.id), claudeUsd: j % 2 ? j * 1.2 : 0, codexUsd: j % 2 ? 0 : j * 1.4 })),
      totals: { shipped: shipped.length, onStaff: data.people.length, claudeUsd: 38 - i * 3.1, codexUsd: 47 - i * 2.7, otherClaudeUsd: 0, otherCodexUsd: 0 },
      stuck: [], hires: [], retirements: [], notes: [{ date: from, lines: ["Keep checking offline drafts before the next notebook release.", "The station list needs one more pass on narrow screens."] }],
    };
  });
  return { weeks, trend: weeks.toReversed().map(w => ({ ...w.totals, week: w.week, partial: w.partial, stuck: 0 })) };
}

export function models(data) {
  const unique = new Map(data.people.map(p => [p.brain.model, p.brain.instanceId]));
  const labels = { "gpt-6.1-sol": "GPT-6.1 Sol", "claude-opus-4-7": "Claude Opus 4.7", "claude-sonnet-4-6": "Claude Sonnet 4.6" };
  return {
    credit: { text: "Sample usage from this demo.", links: [] },
    models: [...unique].map(([model, provider], i) => ({ name: labels[model], lab: provider === "codex" ? "OpenAI" : "Anthropic",
      usageTurns30d: 84 - i * 19, efforts: [{ effort: "high", ours: { tickets: 16 - i * 3, shipRate: 90 - i * 6, usdPerShip: 1.2 + i * 0.56 } }],
    })),
  };
}

export function health(data) {
  return { at: new Date().toISOString(), checks: [
    { id: "stall", name: "Stalled agents", ok: true, value: 0, budget: 0, unit: "count" },
    { id: "request:/api/company/people", name: "Agent list", ok: true, value: 120 + data.phase, budget: 300, unit: "ms" },
    { id: "request:/api/company/work", name: "Work list", ok: true, value: 165 + data.phase, budget: 350, unit: "ms" },
    { id: "request:/api/company/ships", name: "Release status", ok: true, value: 204, budget: 350, unit: "ms" },
  ] };
}
