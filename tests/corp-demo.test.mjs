import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { createSampleData, respond, updateSampleData } from "../public/company-demo/sample-data.js";
import { sampleFetch } from "../public/company-demo/sample-api.js";

function workspace() {
  const data = createSampleData();
  const notify = () => {};
  const request = sampleFetch(() => data, notify, (...args) => respond(data, ...args, notify), "https://sample.invalid");
  let seconds = 0;
  async function api(route, body, headers) {
    const path = route.startsWith("/") ? route : "/api/company/" + route;
    const response = await request(path, body ? { method: "POST", headers, body: JSON.stringify(body) } : {});
    assert.equal(response.status, 200, path);
    return response.json();
  }
  // Plays the show until something is true, and hands back what made it true.
  async function until(what, check, limit = 700) {
    for (const end = seconds + limit; seconds <= end; updateSampleData(data, data.start + (seconds += 2) * 1000)) {
      const found = await check();
      if (found) return found;
    }
    assert.fail(`Waited ${limit} s for ${what}`);
  }
  const play = length => updateSampleData(data, data.start + (seconds += length) * 1000);
  const chat = async id => (await api(`people/${id}/chat`)).items;
  const openAsk = async id => (await api("people/" + id + "/chat")).asks.find(ask => !ask.closed);
  return { api, until, play, chat, openAsk };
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
  const { api, until } = workspace();
  await until("a release in the line", async () => (await api("ships")).running);
  const { items, flow } = await api("work");
  for (const stage of ["needs", "working", "line", "shipped"]) {
    assert.ok(flow[stage].total > 0);
    const ticket = await api("work/" + items.find(t => t.stage === stage && (stage !== "shipped" || t.shipments.length)).id);
    assert.ok(ticket.ask && ticket.history.length);
    if (stage === "needs") assert.ok(ticket.journey.some(entry => entry.kind === "note"));
    if (stage !== "shipped") continue;
    assert.ok(ticket.comments.length && ticket.checks.length && ticket.verified);
    assert.ok(ticket.shipments[0].commit);
  }
  const picture = await api("picture");
  assert.ok(picture.threads.rows.every(r => r.ticket.id && (r.tasks.length || r.children.length)));
  assert.ok(picture.line.every(r => r.carries[0].ticket.id));
  for (const rows of [picture.threads.rows, picture.line, picture.slots.rows, picture.flags]) assert.ok(rows.length);
  const { conversations } = await api("conversations");
  assert.ok(conversations.some(thread => thread.cc.length > 1 && new Set(thread.messages.map(m => m.sender.id)).size > 1));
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
  assert.ok((await api("ships")).incidents.some(row => row.repair?.id));
  assert.ok((await api("improvement")).lessons[0].lesson);
  const { folders } = await api("/api/library");
  const entries = folders.flatMap(f => f.items);
  assert.ok(entries.some(e => e.type === "image") && entries.some(e => e.type === "link"));
  const docs = entries.filter(e => e.type === "doc");
  assert.ok(docs.length >= 5);
  for (const doc of docs) assert.ok((await api("/api/library/file?p=" + encodeURIComponent(doc.path))).text.length > 200, doc.path);
});

test("past sessions differ in length, spend, provider mix and what they shipped", async () => {
  const { api } = workspace();
  const { runs, efficiency } = await api("runs");
  const past = runs.filter(run => run.end);
  assert.ok(past.length >= 12);
  assert.ok(efficiency.topThreads.every(thread => thread.records));
  const spread = values => new Set(values).size;
  const lengths = past.map(run => run.duration);
  assert.ok(Math.max(...lengths) > 5 * Math.min(...lengths));
  assert.ok(spread(lengths) > past.length * 0.8);
  assert.ok(spread(past.map(run => run.counts.shipped)) >= 4);
  assert.ok(past.some(run => !run.counts.shipped), "some sessions only review");
  const share = past.map(run => (run.costs.find(cost => cost.provider === "claude")?.value || 0) / run.costs.reduce((sum, cost) => sum + cost.value, 0));
  assert.ok(Math.max(...share) - Math.min(...share) > 0.3, "neither provider always does half the work");
  for (const run of past) {
    const detail = await api("runs/" + run.id);
    assert.ok(detail.lanes.length);
    assert.ok(detail.lanes.every(lane => lane.start >= run.start && lane.end <= run.end && lane.end > lane.start));
  }
  assert.ok(past.some(run => run.lanes.length > new Set(run.lanes.map(lane => lane.staff)).size), "people come and go within a session");
});

test("a turn grows step by step, sends out helpers, and settles into a release", async () => {
  const { api, until, chat } = workspace();
  const working = async id => (await chat(id)).findLast(item => item.kind === "work");
  const first = await working("S59");
  assert.ok(first.active && first.steps.length);
  await until("more steps", async () => (await working("S59")).steps.length > first.steps.length);

  const turn = await until("helpers", async () => { const now = await working("S59"); return now.subagents.length > 1 && now; });
  assert.ok(turn.subagents.every(helper => helper.state === "working"));
  assert.equal((await api("people")).people.find(p => p.id === "S59").helpers.count, turn.subagents.length);
  const transcript = child => api(`people/S59/subagents/${encodeURIComponent(child)}`);
  const { child } = turn.subagents[0], early = await until("a helper’s first step", async () => { const now = await transcript(child); return now.items[1].steps.length && now; });
  assert.ok(early.items[0].text && early.items[1].active);
  const done = await until("the helper’s answer", async () => { const now = await transcript(child); return now.subagent.state === "done" && now; });
  assert.ok(done.items[1].steps.length > early.items[1].steps.length);
  assert.equal(done.items.at(-1).text, done.subagent.result);
  await until("the finished card", async () => (await chat("S59")).some(item => item.kind === "subagent-finished" && item.subagent.child === child));

  const before = await api("ships"), shipped = (await api("runs")).runs[0].counts.shipped;
  const candidate = await until("Mara’s release", async () => { const { running } = await api("ships"); return running?.from.id === "S59" && running; });
  const seen = [];
  await until("the release to finish", async () => {
    const { running } = await api("ships");
    if (running?.commit !== candidate.commit) return true;
    if (seen.at(-1) !== running.step) seen.push(running.step);
  });
  assert.deepEqual(seen, ["build", "tests", "going live"]);
  const after = await api("ships");
  assert.equal(after.live.commit, candidate.commit);
  assert.notEqual(after.live.commit, before.live.commit);
  const card = await until("the shipped card", async () => (await chat("S59")).findLast(item => item.kind === "shipped" && item.request === candidate.tickets[0].id));
  assert.equal((await api("work/" + card.request)).stage, "shipped");
  assert.ok((await api("runs")).runs[0].counts.shipped > shipped);
  const settled = await working("S59");
  assert.ok(!settled.active && settled.duration > 0 && settled.files.count);
});

test("the show keeps to its seats, delivers its mail, compacts, rolls back once and starts over", async () => {
  const { api, until, play, chat } = workspace();
  const seen = { sending: false, compacted: false, rolledBack: null };
  const rounds = new Set();
  await until("a second round", async () => {
    const { seats, crew } = await api("scheduler");
    assert.ok(seats.length <= crew, "nobody works without a seat");
    const mail = (await Promise.all(["S59", "S62", "S65"].map(chat))).flat().filter(item => item.kind === "mail-out");
    seen.sending ||= mail.some(item => item.delivery === "sending");
    seen.compacted ||= (await chat("S59")).some(item => item.kind === "compacted");
    seen.rolledBack ||= (await api("ships")).history.find(row => row.outcome === "rolled back");
    rounds.add((await api("runs")).runs[0].id);
    return rounds.size > 1;
  }, 900);
  assert.ok(seen.sending && seen.compacted);
  const { history, live, incidents } = await api("ships");
  assert.equal(new Set(history.map(row => row.releaseId)).size, history.length, "retrying a commit keeps both attempts in history");
  const { restored, commit, tickets: [{ project }] } = seen.rolledBack;
  const earlier = history.slice(history.findIndex(row => row.commit === commit) + 1);
  assert.equal(earlier.find(row => row.tickets[0].project === project).commit, restored, "that product’s previous version came back");
  assert.ok(incidents.find(row => row.attempts.some(attempt => attempt.commit === commit)).repair);
  assert.notEqual(live.commit, commit);
  play(30);
  assert.ok((await api("scheduler")).seats.length > 0, "work starts again");
  for (const { id } of (await api("people")).people) assert.ok((await chat(id)).every((item, i, all) => !i || item.at >= all[i - 1].at), id);
});

test("an answer to an ask resumes the agent, in every form the card offers", async () => {
  const answers = [
    ["S65", { act: "approve" }, "Approve"],
    ["S65", { act: "decline" }, "Not now"],
    ["S65", { act: "own", text: "Only on the test copy, please." }, "Only on the test copy, please."],
    ["S68", { act: "choose", choice: 0 }, null],
  ];
  for (const [id, body, text] of answers) {
    const { api, until, chat, openAsk } = workspace();
    const ask = await until("the question", () => openAsk(id));
    assert.ok((await api("scheduler")).waiting.some(row => row.ticket.id === ask.ticket.id && row.wake === "kaush"));
    await api(`/api/inbox/${ask.id}/act`, { action: "reply", ...body });
    const settled = (await api("people/" + id + "/chat")).asks.find(row => row.id === ask.id);
    assert.equal(settled.blocked.answered.text, text ?? ask.blocked.options[0].label);
    assert.ok(!(await api("scheduler")).waiting.some(row => row.on === ask.blocked.question));
    const length = (await chat(id)).length;
    await until("the agent to pick it up", async () => (await chat(id)).length > length || (await chat(id)).at(-1).active, 60);
    assert.ok((await api("work/" + ask.ticket.id)).comments.some(note => note.text === settled.blocked.answered.text));
  }
});

test("an ask nobody answers doesn’t stop the show", async () => {
  const { until, openAsk, api } = workspace();
  const ask = await until("the question", () => openAsk("S65"));
  await until("the agent to go on alone", async () => (await api("people/S65/chat")).asks.find(row => row.id === ask.id).closed, 200);
});

test("visitor seat, priority, wake, pin, stop and proposal actions persist while the show runs", async () => {
  const { api, play, until, chat } = workspace();
  await api("speed", { crew: 6 });
  await api("pins/chat", { id: "S67", on: true });
  const [first, second] = (await api("scheduler")).next;
  await api("work/" + second.ticket.id + "/place", { before: first.ticket.id });
  assert.equal((await api("scheduler")).next[0].ticket.id, second.ticket.id);
  await api("work/" + second.ticket.id + "/wake", {});
  assert.equal((await api("work/" + second.ticket.id)).stage, "working");
  const stopped = (await api("scheduler")).seats.find(seat => seat.person.id !== second.to.id).person;
  await api("threads/" + stopped.threadId + "/stop", {});
  const quiet = (await chat(stopped.id)).findLast(item => item.kind === "work").steps.length;
  play(40);
  assert.ok(!(await api("scheduler")).seats.some(seat => seat.person.id === stopped.id));
  assert.equal((await chat(stopped.id)).findLast(item => item.kind === "work").steps.length, quiet);
  assert.equal((await api("scheduler")).crew, 6);
  assert.ok((await api("people/S67/chat")).pinnedChat);

  const { person, proposal } = await until("a proposal", async () => {
    const person = (await api("people")).people.find(p => p.proposals?.length);
    return person && { person, proposal: person.proposals[0] };
  });
  await api("people/" + person.id + "/proposal-viewed", { url: proposal.url });
  assert.ok(!(await api("people")).people.find(p => p.id === person.id).proposals.length);
  assert.ok((await chat(person.id)).flatMap(item => item.proposals || []).find(row => row.url === proposal.url).viewed);
});

test("a new request is picked up, and a question from the board goes back in the line", async () => {
  const { api, until } = workspace();
  const { id } = await api("work", { ask: "Let me print a notebook on paper.", owner: "S66" });
  assert.equal((await api("work/" + id)).stage, "line");
  await until("someone to pick it up", async () => (await api("work/" + id)).stage !== "line");
  const { questions } = await api("people/S75/chat");
  await api("people/S75/questions/" + questions[0].id + "/answer", { answers: { decision: ["Approve"] } });
  const ticket = await api("work/" + questions[0].id);
  assert.equal(ticket.stage, "line");
  assert.equal(ticket.comments.at(-1).text, "Approve");
});

test("every picture and page the show mentions is in the export", async () => {
  const { api, until, chat } = workspace();
  await until("a second round", async () => (await api("runs")).runs[0].id !== (await api("runs")).runs.at(-1).id && (await api("runs")).runs.filter(run => run.title === "Live now").length > 1, 900);
  const files = name => new Set(readdirSync(new URL(`../public/company-demo/recorded/${name}/`, import.meta.url)));
  const shots = files("shots"), pages = files("artifacts");
  const { people } = await api("people"), items = (await Promise.all(people.map(p => chat(p.id)))).flat();
  const mentioned = new Set(items.flatMap(item => [...(item.text || "").matchAll(/_shots\/([\w-]+)\.png/g)].map(([, key]) => key)));
  assert.ok(mentioned.size > 20);
  for (const key of mentioned) assert.ok(shots.has(key + ".svg"), key);
  const shown = new Set(items.filter(item => item.artifact).map(item => item.artifact.attachmentId));
  assert.ok(shown.size > 1);
  for (const id of shown) assert.ok(pages.has(id + ".html"), id);
});

test("stopping an opening turn frees the seat and releases colleagues waiting on it", async () => {
  for (const id of ["S59", "S60"]) {
    const { api, play } = workspace();
    const { person } = await api("people/" + id + "/chat");
    const first = (await api("runs")).runs[0].id;
    await api("threads/" + person.threadId + "/stop", {});
    play(900);
    assert.notEqual((await api("runs")).runs[0].id, first, person.name);
  }
});

test("cancelling a ticket retires its question before the next round", async () => {
  const { api, until, play, openAsk } = workspace();
  const ask = await until("Jules's question", () => openAsk("S61"));
  await api("work/" + ask.ticket.id + "/cancel", {});
  assert.equal(await openAsk("S61"), undefined);
  play(900);
  assert.ok((await api("/api/inbox")).needsYou.every(row => row.id !== ask.ticket.id));
});

test("a visitor reply just before dispatch leaves the helpers attached to the new turn", async t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { api, play, chat } = workspace();
  play(14);
  await api("people/S59/say", { text: "Check the phone", eventId: "phone" });
  for (let i = 0; i < 3; i++) t.mock.timers.tick(1400);
  play(6);
  const turn = (await chat("S59")).findLast(item => item.active);
  assert.equal(turn.subagents.length, 2);
});

test("chat and ticket mail retries keep one copy of each visitor message", async t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { api, chat } = workspace();
  const { id } = await api("work", { ask: "Check the map", owner: "S62" });
  for (const eventId of ["first", "first", "second"]) {
    await api("conversations", { to: "S62", text: eventId, eventId, conversation: id + "-ticket" }, { "X-KaushOS-Action": crypto.randomUUID() });
    await api("people/S62/say", { eventId, text: eventId }, { "X-KaushOS-Action": crypto.randomUUID() });
  }
  const sent = (await chat("S62")).filter(m => m.eventId);
  assert.deepEqual(sent.map(m => m.eventId), ["first", "second"]);
  const thread = (await api("conversations")).conversations.find(c => c.id === id + "-ticket");
  assert.deepEqual(thread.messages.map(m => m.text), ["first", "second"]);
  assert.deepEqual((await api("work/" + id)).comments.map(c => c.text), ["first", "second"]);
});

test("setting a question aside removes it from Needs You until Undo", async () => {
  const { api, until, openAsk } = workspace();
  const ask = await until("the question", () => openAsk("S65"));
  const act = action => api("/api/inbox/" + ask.id + "/act", { action, questionId: ask.id });
  const visible = async () => (await api("/api/inbox")).needsYou.some(row => row.id === ask.ticket.id);
  assert.ok(await visible());
  const { undo } = await act("set-aside");
  assert.equal(await visible(), false);
  assert.ok(undo);
  await act("reopen");
  assert.ok(await visible());
});

test("health uses the live release through a rollback and repair", async () => {
  const { api, until } = workspace();
  const failed = await until("rollback", async () => {
    const { history } = await api("ships");
    return history[0].outcome === "rolled back" && history[0];
  });
  const live = async () => assert.equal((await api("health")).smoothness.latest.release, (await api("ships")).live.commit);
  const status = async () => (await api("review")).weeks.flatMap(week => week.stuck).find(row => row.id === failed.tickets[0].id).why;
  assert.doesNotMatch(await status(), /then fixed/);
  await live();
  await until("repair", async () => (await api("ships")).incidents.find(row => row.since === failed.at)?.repair);
  await live();
  assert.match(await status(), /then fixed/);
});

test("invalid history queries and missing helper links stay inside the sample API", async () => {
  const data = createSampleData();
  const request = sampleFetch(() => data, undefined, undefined, "https://sample.invalid");
  for (const path of ["heartbeat?before=bad&days=7", "heartbeat?before=1&days=Infinity", "people/S59/subagents/%ZZ"]) {
    assert.equal((await request("/api/company/" + path)).status, 404);
  }
});

test("a ticket keeps the route, kind and priority selected on the form", async () => {
  const { api } = workspace();
  const picks = { owner: "S62", project: "kaushos", kind: "fix" };
  const route = await api("work/route?" + new URLSearchParams(picks));
  const { id } = await api("work", { ...picks, ask: "Check the map", next: true });
  const ticket = await api("work/" + id);
  assert.deepEqual([ticket.area, ticket.owner.id, ticket.kind, ticket.priority], [route.area, route.owner.id, "fix", "next"]);
  assert.equal(ticket.state, "next");
  await api("work", { ask: "Read the report", next: true });
  assert.equal((await api("work/" + id)).state, "queued");
});
