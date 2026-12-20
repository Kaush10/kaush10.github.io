import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { createSampleData, updateSampleData } from "../public/company-demo/sample-data.js";
import { sampleFetch } from "../public/company-demo/sample-api.js";

function workspace() {
  const data = createSampleData();
  const request = sampleFetch(() => data, () => {}, undefined, "https://sample.invalid");
  async function api(route, body) {
    const path = route.startsWith("/") ? route : "/api/company/" + route;
    const response = await request(path, body ? { method: "POST", body: JSON.stringify(body) } : {});
    assert.equal(response.status, 200, path);
    return response.json();
  }
  return { api, at: seconds => updateSampleData(data, data.start + seconds * 1000) };
}

test("the roster uses reviewed circular WebP portraits with generic titles and no local metadata", async () => {
  const staff = new URL("../public/staff/", import.meta.url);
  const names = readdirSync(staff).sort();
  assert.equal(names.length, 26);
  const digest = createHash("sha256");
  for (const name of names) {
    assert.match(name, /^S(59|6[0125-9]|7\d|8[0-6])\.sm\.svg$/);
    const svg = readFileSync(new URL(name, staff), "utf8");
    digest.update(svg.replaceAll("\r\n", "\n"));
    assert.deepEqual(svg.match(/<title>.*?<\/title>/g), ["<title>Agent portrait</title>"]);
    assert.ok(svg.includes('<circle cx="96" cy="96" r="96"'));
    assert.ok(!/projects\/|[a-z]:\\|@|\.md\b|<script|<!--/i.test(svg), name);
    const [, image] = svg.match(/href="data:image\/webp;base64,([^"]+)"/);
    assert.equal(Buffer.from(image, "base64").toString("ascii", 8, 12), "WEBP");
  }
  assert.equal(digest.digest("hex"), "c5aa31c2b691ec001c3734c7bd1d1672f7824ea6555b3594b2320270fef4034f");
  const { api } = workspace();
  for (const person of (await api("people")).people) {
    assert.ok(person.picture && names.includes(person.id + ".sm.svg"));
    const { items } = await api("people/" + person.id + "/chat");
    const work = items.filter(item => item.kind === "work");
    assert.ok(work.length >= 2 && work.every(turn => turn.steps.length));
  }
});

test("rooms serve linked records, tool evidence and readable documents through the demo fetch boundary", async () => {
  const { api } = workspace();
  const { items, flow } = await api("work");
  for (const stage of ["needs", "working", "line", "shipped"]) {
    assert.ok(flow[stage].count > 0);
    const ticket = await api("work/" + items.find(t => t.stage === stage).id);
    assert.ok(ticket.comments.length && ticket.updates.length && ticket.history.length && ticket.shots.length);
    assert.ok(ticket.journey.some(entry => entry.kind === "note"));
    if (stage === "shipped") assert.ok(ticket.shipments[0].commit);
  }
  const picture = await api("picture");
  assert.ok(picture.threads.rows.every(r => r.tasks.length && r.children.length));
  assert.ok(picture.line.every(r => r.carries[0].ticket.id));
  for (const rows of [picture.threads.rows, picture.line, picture.holds, picture.jobs, picture.slots.rows, picture.flags, picture.unread]) assert.ok(rows.length);
  const thread = (await api("conversations")).conversations[0];
  assert.equal(thread.cc.length, 2);
  assert.equal(new Set(thread.messages.map(m => m.sender.id)).size, 3);
  assert.ok((await api("mail")).mail.some(m => m.fromId === "S60"));
  const files = await api("people/S59/files");
  assert.deepEqual(files.map(file => file.key), ["memory", "briefing", "startup"]);
  assert.ok(files.every(file => file.text && file.bytes));
  assert.ok((await api("people/S59/notes"))[0].text);
  assert.ok((await api("people/S59/schedules")).items[0].nextRun);
  assert.ok((await api("controls")).providers[0].health.fresh);
  assert.ok((await api("controls/models")).workers[0].current.model);
  assert.ok((await api("controls/compaction")).providers[0].models[0].windowMax);
  const employees = (await api("controls/compaction/employees")).employees;
  assert.equal(employees.length, (await api("staff")).staff.length);
  assert.ok(employees.every(e => e.tokens > 0));
  assert.deepEqual((await api("github")).repos.map(r => r.name), ["field-notes", "northline-transit", "reading-room"]);
  assert.deepEqual((await api("mcp")).servers.map(s => s.name), ["Playwright", "Paper", "Linear", "GitHub"]);
  assert.equal((await api("google")).state, "connected");
  assert.ok((await api("models")).models[0].usageTurns30d);
  assert.ok((await api("health")).smoothness.latest.rows.length);
  assert.ok((await api("recovery-health")).history[0].event);
  assert.ok((await api("events")).recent[0].result.summary);
  assert.ok((await api("upgrades")).entries[0].checks.length);
  assert.ok((await api("ships")).incidents[0].repair.id);
  const { runs, efficiency } = await api("runs");
  const run = runs[0];
  assert.equal(efficiency.shippedTickets, flow.shipped.count);
  assert.ok(efficiency.topThreads.every(thread => thread.records));
  assert.ok((await api("runs/" + run.id)).lanes.length);
  const { folders } = await api("/api/library");
  assert.ok(folders.length >= 2);
  const entries = folders.flatMap(f => f.items);
  assert.ok(entries.some(e => e.type === "image") && entries.some(e => e.type === "link"));
  const docs = entries.filter(e => e.type === "doc");
  assert.ok(docs.length >= 5);
  for (const doc of docs) assert.match((await api("/api/library/file?p=" + doc.path)).text, /## /);
});

test("the six-minute story connects the live chat, handoff, train, fan-out and next run", async () => {
  const { api, at } = workspace();
  const chat = async () => (await api("people/S59/chat")).items;
  const release = async () => (await api("ships")).running;
  const seats = (await api("scheduler")).seats;
  assert.equal(seats[0].person.id, "S59");
  assert.ok(seats.length >= 3);
  const initial = await api("review");
  const initialBudget = (await api("scheduler")).budgets[0].used;
  at(22);
  assert.ok((await chat()).at(-1).steps.at(-1).error);
  at(34);
  assert.match((await chat()).at(-1).steps.at(-1).detail, /\+ await loadThrough/);
  at(68);
  assert.match((await chat()).at(-1).text, /42 checks passed/);
  at(84);
  const handoff = (await api("conversations")).conversations[0];
  assert.match(handoff.messages.at(-2).text, /360 px/);
  assert.match(handoff.messages.at(-1).text, /focus trap/);
  assert.equal((await api("work/" + seats[0].ticket.id)).comments.at(-1).text, handoff.messages.at(-1).text);
  at(104);
  const ask = (await api("people/S68/chat")).questions[0];
  assert.match(ask.questions[0].question, /Save bar/);
  await api("people/S68/questions/" + ask.id + "/answer", { answers: { decision: ["Approve"] } });
  assert.equal((await api("work/" + ask.id)).stage, "line");
  assert.ok(!(await api("scheduler")).waiting.some(row => row.ticket.id === ask.id));
  at(140);
  const candidate = await release();
  assert.equal(candidate.step, "build");
  assert.equal(candidate.from.id, "S59");
  at(156);
  assert.equal((await release()).testProgress.completed, 0);
  at(172);
  assert.equal((await release()).testProgress.completed, 21);
  at(188);
  assert.equal((await release()).verify.passes[0].done, 0);
  at(204);
  assert.equal((await release()).healthProgress.steps[0].id, "restart");
  at(218);
  assert.equal((await release()).healthProgress.steps.at(-1).state, "passed");
  at(220);
  assert.equal((await api("ships")).live.commit, candidate.commit);
  assert.equal((await release()).from.id, "S61");
  assert.equal((await api("heartbeat")).ships[0].title, seats[0].ticket.title);
  assert.equal((await api("runs")).runs[0].shipped[0].label, seats[0].ticket.title);
  at(248);
  const lead = (await api("picture")).threads.rows.find(row => row.who.id === "S59");
  assert.equal(lead.word, "Compacting");
  assert.ok(lead.children.some(child => child.title.includes("keyboard")));
  at(258);
  assert.ok((await api("controls/compaction/employees")).employees[0].tokens < lead.who.tokens);
  at(288);
  assert.equal((await api("people/S61/chat")).items.at(-1).kind, "shipped");
  at(302);
  const week = (await api("review")).weeks[0];
  assert.equal(week.totals.shipped, initial.weeks[0].totals.shipped + 3);
  assert.equal(week.notes[0].lines.at(-1), (await api("improvement")).lessons[0].lesson);
  assert.ok((await api("long-runs")).boards.mostShipped[0].compactions);
  assert.ok((await api("scheduler")).budgets[0].used > initialBudget);
  at(326);
  const urgent = (await api("scheduler")).next[0].ticket;
  assert.equal(urgent.level, "urgent");
  at(342);
  assert.equal((await api("work/" + urgent.id)).stage, "working");
  for (const seconds of [360, 720]) {
    at(seconds);
    assert.ok((await chat()).at(-1).active);
    assert.equal((await api("people/S68/chat")).questions.length, 0);
    assert.equal((await api("work/" + ask.id)).comments.at(-1).text, "Approve");
    assert.ok((await api("ships")).history.some(row => row.commit === candidate.commit));
  }
  assert.equal((await api("work/" + urgent.id)).stage, "shipped");
});

test("visitor seat, priority, wake and pin actions persist across the next pass", async () => {
  const { api, at } = workspace();
  await api("speed", { crew: 6 });
  await api("pins/chat", { id: "S67", on: true });
  const [first, second] = (await api("scheduler")).next;
  await api("work/" + second.ticket.id + "/place", { before: first.ticket.id });
  assert.equal((await api("scheduler")).next[0].ticket.id, second.ticket.id);
  await api("work/" + second.ticket.id + "/wake", {});
  at(360);
  assert.equal((await api("scheduler")).crew, 6);
  const detail = await api("people/S67/chat");
  assert.ok(detail.pinnedChat && detail.items.at(-1).steps.length);
  assert.equal((await api("work/" + second.ticket.id)).stage, "working");
});
