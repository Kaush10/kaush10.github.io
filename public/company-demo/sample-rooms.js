import { providerNames, releaseBoard, scheduler } from "./sample-data.js";
import { changedFiles, records } from "./history.js";
import { day, iso, minute, roleName } from "./records.js";
import desks from "./recorded/desks.js";

const date = time => new Date(time).toLocaleDateString("en-CA");

function operatingModel(data) {
  const teamRows = data.people.map(p => `| ${p.name} (${p.id}) | ${roleName(p.role)} | ${p.project} | ${p.brain.model} |`);
  return ["# Working in Corp", "", "## The team", "", "| Agent | Role | Product | Model |", "| --- | --- | --- | --- |", ...teamRows,
    "", "## The rules", "", "1. **Keep the request on the ticket.** Use chat to work through the details.",
    "2. **Write the failing test first.** Run it, and see it fail for the reason you expected.",
    "3. **Look at the picture on both widths.** The tests miss what a glance catches.",
    "4. **Write down what you checked.** Leave the next person enough detail to pick it up.",
    "5. **Check what went live.** A passing test and a live release are two different steps."].join("\n");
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

const childrenOf = (data, person) => [...data.helpers.values()].filter(helper => helper.p === person && data.now - Date.parse(helper.row.end || iso(data.now)) < 2 * minute)
  .map(({ row }) => ({ title: row.title, state: row.state, sinceMs: (Date.parse(row.end) || data.now) - Date.parse(row.start) }));

export function picture(data) {
  const { running, waiting, waits } = releaseBoard(data), state = scheduler(data);
  const flags = state.waiting.map(w => ({ key: w.ticket.id, what: w.on, who: w.person, href: w.href, detail: w.ticket.title }));
  const rows = state.seats.map(({ person, ticket, since }) => {
    const turn = data.chats.get(person.id).findLast(item => item.active), last = turn.steps.at(-1);
    return {
      who: person, state: "working", word: turn.compacting ? "Compacting" : last.kind === "think" ? "Thinking it through" : last.label, ticket, sinceMs: data.now - since, children: childrenOf(data, person),
      tasks: turn.steps.filter(item => !item.agent && item.kind !== "think").slice(-3).map(item => ({ title: item.label, state: item.error ? "failed" : item === last ? "working" : "done", ms: data.now - Date.parse(item.at) })),
    };
  });
  for (const person of data.people.filter(p => p.helpers && !p.working)) {
    rows.push({ who: person, state: "waiting", word: "Waiting for helpers", ticket: data.tickets.find(t => t.owner === person && t.stage === "working"), sinceMs: data.now - Date.parse(person.helpers.since), tasks: [], children: childrenOf(data, person) });
  }
  const proposed = data.people.filter(p => p.proposals?.length);
  return {
    at: state.at, clear: !rows.length && !flags.length && !running, unread: [], flags, slots: waits,
    counts: { working: rows.length, waiting: waiting.length + state.next.length, blocked: state.waiting.length, flagged: flags.length },
    holds: proposed.map(p => ({ what: `${p.project} · ${p.proposals[0].title}`, effect: `${p.name}’s proposal waits for your answer before anyone builds it.` })),
    jobs: running?.step === "tests" ? [{ name: `Browser tests for ${running.commit}`, ms: data.now - running.testProgress.startedAt }] : [],
    line: [running, ...waiting].filter(Boolean).map(release => ({
      key: release.commit, commit: release.commit, who: release.from, tickets: release.tickets,
      carries: release.tickets.map(ticket => ({ commit: release.commit, ticket, subject: records.get(ticket.slug).subject, who: ticket.owner })),
      state: release === running ? "running" : "waiting", doing: running?.trail.at(-1).text, reason: "Waiting for the release slot", ms: data.now - (release.startedAt || release.at),
    })),
    threads: { rows, resting: data.people.length - rows.length },
  };
}

// The build machine works hardest while a release runs its browser tests.
export function machine(data) {
  const { running } = releaseBoard(data), wave = (at, span) => Math.sin(at / 7300) * span + Math.sin(at / 3100) * span / 2;
  const load = at => Math.max(4, Math.min(99, Math.round((running?.step === "tests" && at >= running.testProgress?.startedAt ? 74 : running && at >= running.startedAt ? 41 : 17) + wave(at, 9))));
  const spark = Array.from({ length: 40 }, (_, i) => load(data.now - (39 - i) * 3000));
  const helpers = [...data.helpers.values()].filter(({ row }) => row.state === "working");
  return {
    at: data.now, ageMs: 0, connected: true, cpu: spark.at(-1), mem: Math.round(52 + wave(data.now / 4, 4)), disk: 31, spark,
    top: [running && { name: running.step === "tests" ? "Browser tests" : "Build", cpu: Math.round(spark.at(-1) * 0.7), why: running.commit }, { name: "Test server", cpu: 3 }].filter(Boolean),
    lanes: [{ tone: running ? "run" : "idle", label: "Release", who: running ? running.from.name : "Free" },
      ...helpers.map(({ row, p }) => ({ tone: "run", label: row.title, who: p.name }))],
  };
}

export function health(data) {
  const at = iso(data.now), uneven = (seed, span) => Math.round((Math.sin(seed * 12.9) + 1) * span);
  const rows = ["phone", "ipad", "desktop"].flatMap((viewport, i) => ["now", "work", "releases"].map((route, j) => ({
    at, key: viewport + "-" + route, viewport, route: "/apps/company/" + route, loadMs: 340 - i * 45 + uneven(i * 3 + j + 1, 90), frameP95Ms: 16.6 + uneven(i + j * 5, 4) / 10, longTaskMs: 0,
  })));
  const history = Object.fromEntries(rows.map((r, i) => [r.key, [4, 3, 2, 1, 0].map(ago => ({ ...r, at: iso(data.start - ago * day), day: date(data.start - ago * day), loadMs: r.loadMs + (ago && uneven(i + ago * 7, 46)) }))]));
  const largest = [{ path: "screens/trains-past-four-desktop.svg", growthBytes: 16_109, bytes: 16_109 }];
  return { at, acceptance: { products: { mail: { ok: true, at, checks: [
    { name: "Delivery", detail: "Sent a CC reply and reopened the thread.", ok: true },
    { name: "Search", detail: "Matched the latest handoff by subject.", ok: true },
  ] } } },
    smoothness: { latest: { at, rows, release: releaseBoard(data).live.commit }, history, limitation: "Sample timings.",
      baselines: Object.fromEntries(rows.map(r => [r.key, history[r.key][0]])) },
    hygiene: { at, nextAt: iso(data.now + 7 * day), targets: { diskBytes: 2e9, weeklyGrowthBytes: 6e7, duplicateHelpers: 0, strayProcesses: 0, idleCpuPercent: 5, idleRamBytes: 2e9 },
      disk: { bytes: 1.417e9, complete: true, excluded: "Build cache excluded." }, growth: { weeklyBytes: 3.87e7, since: iso(data.now - 7 * day), largest, largestFiles: largest },
      guards: { duplicateHelpers: 0, exceptions: 0 }, resources: { available: true, stray: [] }, idle: { at, cpuPercent: 1.3, ramBytes: 843e6 } },
    checks: [
    { id: "stall", name: "Stalled agents", ok: true, value: 0, budget: 0, unit: "count" },
    { id: "request:/api/company/people", name: "Agent list", ok: true, value: 118 + uneven(data.elapsed, 21), budget: 300, unit: "ms" },
    { id: "request:/api/company/work", name: "Work list", ok: true, value: 163 + uneven(data.elapsed + 5, 27), budget: 350, unit: "ms" },
    { id: "request:/api/company/ships", name: "Release status", ok: true, value: 197 + uneven(data.elapsed + 9, 18), budget: 350, unit: "ms" },
  ] };
}

export const roles = {
  builder: "Write the test that fails before changing the code, and check that it fails for the reason you expected. Make the smallest change, run the whole suite, then follow the release until the health check answers.",
  designer: "Check the smallest screen first. Measure the longest title, the largest text and an open keyboard before moving anything. Send the measurements and a picture to the builder.",
  reviewer: "Try to break what just went live. Check the keyboard in both directions, slow connections and links that no longer fit. Report the shortest steps that show the problem.",
  researcher: "Measure before anyone builds. Change one thing at a time, repeat every case, and say what the numbers can’t show. End with what you would do first.",
};

const guides = {
  "Release playbook": ["From a commit to a live version.", `## Before joining the line

Run the whole suite on the newest shared version, not only your own file. Take a picture on the width that shows the change best, and look at it.

## The five steps

1. **Build** the commit from a clean copy.
2. **Tests.** Every unit and browser test, on desktop and a 360 px phone.
3. **Pages.** Every page has to answer.
4. **Switch over** to the new version.
5. **Health.** A returning reader opens the app and has to find their own work.

## When it stops

The version that was live stays live. Read why first. If two older tests ran out of time and no value was wrong, release the same commit again before touching the code.

## When it goes back

The line restores the previous version by itself, about 30 seconds after the returning reader misses something. Going back returns the code and not the data.`],
  "Postmortem": ["A release went live with 22 checks instead of 56.", `## Impact

None that a reader saw. **Rename folders and still find the book** was live with only its unit tests behind it.

## What happened

- The browser tests never started. The line counted 22 passing unit tests and carried on.
- The release before it had 45 checks, so the drop was there to see.
- You noticed the number and asked.
- The same commit was released again with all of its tests: **56 of 56** passed.

## Follow-up

Stop a release that runs fewer tests than the version that is live. That is its own ticket, in Planning.`],
  "Restore drill": ["What happens when a bad version goes live on purpose.", `## The mistake

One changed word in a published page. All 108 checks passed, because nothing compared the words. A highlight is drawn only when its words still match, so it disappeared.

## What the line did

The health check waited 30 seconds for a returning reader’s highlight, then put \`2331603f\` back. The same reader saw the mark again, and their note was untouched.

## What changed

Every published page now has a fingerprint, so the same mistake stops in the tests and names the page.

## What it doesn’t cover

A version that overwrites saved notes. Going back wouldn’t return them.`],
  "Design notes": ["Measurements the three products share.", `## Text

| Size | Wide, 960 px | Characters a line | Phone, 360 px | Characters a line |
| --- | --- | --- | --- | --- |
| Regular | 19 px | 69 | 18 px | 38 |
| Large | 22 px | 59 | 21 px | 33 |
| Largest | 26 px | 50 | 24 px | 28 |

26 px on a phone leaves about 26 characters a line, and the eye loses its place.

## Rows

A control is at least 44 px each way, so a row with a pin is 51 px tall. Smaller text won’t make it shorter.

## Before moving anything

Measure between printed words, not between boxes. A row can look wrong because of alignment and not spacing.`],
};

export function library(data) {
  const updated = iso(data.start - 190 * minute), doc = (folder, title, what, text) => ({ path: `${folder}/${title.replaceAll(" ", "-")}.md`, title, type: "doc", what, text, updated });
  const pictures = data.tickets.filter(t => t.liveAt && t.shots.length).slice(0, 24);
  const folders = [
    { id: "team", label: "How we work", items: [doc("handbook", "Operating Model", "How a ticket goes from request to release.", operatingModel(data)),
      ...Object.entries(guides).map(([title, [what, text]]) => doc("handbook", title, what, text)),
      { type: "link", path: "handbook/release.link", title: "Release line", url: "/apps/company/releases", site: "Corp", what: "Open the release that’s running.", updated }] },
    { id: "memory", label: "What each agent remembers", items: data.people.filter(p => desks[p.id]?.memory).map(p => doc("memory", p.name, `${p.project} · ${p.role}`, desks[p.id].memory)) },
    { id: "pictures", label: "Pictures from releases", items: pictures.map(t => ({ path: `screens/${t.shots[0]}.svg`, type: "image", title: t.title, what: `${t.project} · ${t.owner.name}`, updated: t.liveAt })) },
    { id: "roles", label: "Role cards", items: Object.entries(roles).map(([role, duties]) => doc("roles", roleName(role), duties.split(".")[0] + ".",
      `## Responsibilities\n\n${duties}\n\n## Team\n\n${data.people.filter(p => p.role === role).map(p => `- ${p.name} · ${p.project}`).join("\n")}`)) },
  ];
  return { folders, pins: [folders[0].items[0]] };
}

// Changes with a number before and after.
const measured = [["saved-places-by-region", "places", 6, 8], ["larger-type", "characters", 21, 48]];

export function upgrades(data) {
  const entries = measured.map(([slug, metric, before, after]) => {
    const ticket = data.tickets.find(t => t.slug === slug), liveAt = Date.parse(ticket.liveAt), values = value => ({ values: { [metric]: value } });
    return { title: ticket.title, at: liveAt, liveAt, dueAt: liveAt + 3 * day, intent: ticket.what, authorName: ticket.owner.name, targets: [metric], before: values(before), verdict: "improved", commit: ticket.shipments.at(-1).commit,
      checks: [1, 3].filter(n => liveAt + n * day < data.now).map(n => ({ day: n, verdict: "improved", after: values(after) })) };
  });
  return { entries, metrics: { places: { label: "Saved places on the first screen" }, characters: { label: "Characters a line at 641 px, largest text" } },
    summary: { improved: entries.length, worse: 0, "no-effect": 0 }, at: data.start, nextRunAt: data.start + day, schedule: "Daily at 09:00" };
}

export function tools(at) {
  return [["Playwright", "browser_snapshot", "browser_click"], ["Paper", "get_artboard", "get_screenshot"],
    ["Linear", "list_issues", "get_issue"], ["GitHub", "list_commits", "get_file_contents"]].map(([name, ...tools]) => ({
    id: name.toLowerCase(), name, group: "builders", enabled: true, state: "connected", at, kind: "MCP", tools,
    providers: Object.values(providerNames), source: "Sample workspace", evidence: "Tool check passed", access: "Local preview",
    accessDetail: "Recorded examples only", calls: tools.map(tool => ({ tool, ok: true })),
  }));
}

export function github(data) {
  const repos = ["field-notes", "northline-transit", "reading-room"].map(name => ({ name, branch: "main", visibility: "private", url: "https://example.invalid/" + name }));
  const last = data.releases[0], open = data.tickets.find(t => t.stage === "working" && records.get(t.slug)), record = records.get(open?.slug), files = open ? changedFiles(open.slug).list.map(file => file.path) : [];
  return { checkedAt: data.now, account: { state: "signed-in", login: "demo-studio" }, repository: repos[0], repos,
    attempt: { state: "passed", at: last.at }, lastPush: { at: last.at, hash: last.commit, url: repos[0].url },
    pending: { ahead: open ? 1 : 0, behind: 0, fileCount: files.length, comparisonSource: "main", files, commits: open ? [{ subject: record.subject, hash: record.commit, at: open.movedAt }] : [] },
    scope: { description: repos.map(r => r.name).join(", "), excluded: "Build output and local settings stay out of backups." },
  };
}

