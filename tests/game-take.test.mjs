import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import { createServer, request } from "node:http";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { buildOf, gamesFolder, hasGame, serveTakes } from "../scripts/game-take/serve.mjs";
import { append, drift, inputs, lengthOf, parseTake } from "../scripts/game-take/tape.mjs";
import { follow, render, replay } from "../scripts/game-take/render.mjs";
import { launchChrome } from "../scripts/launch-chrome.mjs";
import { play } from "./wirt-dash-game.mjs";
import { goldLine } from "./wirt-dash-line.mjs";

const folder = gamesFolder(process.env.GAME_BUILDS);
const sample = () => ({
  format: "kaush-take/1", game: "wirt-dash", build: "abc", at: "2026-12-31T00:00:00.000Z", outcome: "fell",
  start: { track: 1, section: 0, gold: true }, save: { "night-shift.set.3": "{}" },
  rows: [[2, 1, 0, 0, 0, 0, 0], [1, 1, 0, 1, 0, 1, 0]], marks: [[0, 1, 2], [2, 3, 4]], cues: [],
});

describe("take format", () => {
  test("keeps every step in order", () => {
    const held = [[0, .1], [0, .1], [1, .1], [1, .3], [1, .3], [0, .1]], rows = [];
    for (const step of held) append(rows, step);
    assert.equal(rows.length, 4);
    assert.equal(lengthOf(rows), held.length);
    assert.deepEqual([...inputs(JSON.parse(JSON.stringify(rows)))], held);
  });

  test("forgives the last digits and nothing more", () => {
    assert.ok(drift([1000, .5], [1000.0000001, .5]) < 1e-6);
    assert.ok(drift([1000, .5], [1000.1, .5]) > 1e-6);
    assert.equal(drift([1], [NaN]), Infinity);
    assert.equal(drift([1], [1, 2]), Infinity);
  });

  test("accepts a whole take and refuses a damaged one", () => {
    assert.equal(parseTake(JSON.stringify(sample())).game, "wirt-dash");
    const broken = {
      "another format": { format: "x" }, "an unknown game": { game: "constructor" }, "no steps": { rows: [] },
      "a short step": { rows: [[3, 1]] }, "a count of zero": { rows: [[0, 1, 0, 0, 0, 0, 0]] },
      "no last checkpoint": { marks: [[0, 1, 2]] }, "a checkpoint past the end": { marks: [[0, 1, 2], [9, 3, 4]] },
      "a save that is not text": { save: { a: 1 } }, "no setup": { start: null },
    };
    for (const [name, change] of Object.entries(broken)) assert.throws(() => parseTake(JSON.stringify({ ...sample(), ...change })), undefined, name);
  });

  test("keeps the runner in the middle and the crop on the canvas", () => {
    const path = Array.from({ length: 200 }, (_, i) => [i / 199, .5]);
    const crops = follow(path, 0, 200, [3840, 2160], { width: 1920, height: 1792 });
    assert.ok(crops.every(([x, y, width, height]) => x >= 0 && y >= 0 && x + width <= 3840 && y + height <= 2160));
    assert.ok(Math.abs(crops[100][0] + 960 - path[100][0] * 3840) < 8);
  });
});

describe("recorder server", () => {
  let served;
  before(async () => (served = await serveTakes({ folder })));
  after(() => served.server.close());
  const ask = (path, options = {}) => new Promise((done, fail) => request(served.origin + path, options, answer => {
    let text = "";
    answer.setEncoding("utf8").on("data", part => (text += part)).on("end", () => done({ status: answer.statusCode, headers: answer.headers, text }));
  }).on("error", fail).end());

  test("answers this computer only, under its own name", async () => {
    assert.equal(served.server.address().address, "127.0.0.1");
    assert.equal((await ask("/")).status, 200);
    assert.equal((await ask("/", { headers: { host: "example.com" } })).status, 403);
  });

  test("gives the page nowhere to send anything", async () => {
    for (const path of ["/", ...served.games]) {
      const { headers } = await ask(path);
      assert.match(headers["content-security-policy"], /^default-src 'self' blob: data:/);
      assert.doesNotMatch(headers["content-security-policy"], /https?:|\*/);
    }
    assert.equal((await ask("/take/frame", { method: "POST" })).status, 405);
  });

  test("tells how to race a ghost, show the Gold Line and boost", async () => {
    const { text } = await ask("/");
    for (const words of ["Gold Line", "Race best must say Ghost", "Race your best", "<kbd>Shift</kbd>"]) assert.ok(text.includes(words), words);
  });
});

describe("launcher", { concurrency: true }, () => {
  const record = port => new Promise((done, fail) => {
    const child = spawn(process.execPath, [join(import.meta.dirname, "../scripts/game-take/record.mjs"), "--no-open", ...(port ? ["--port", String(port)] : [])], { windowsHide: true });
    let text = "";
    child.stdout.on("data", part => /Close this window/.test(text += part) && done({ child, text, address: /http:\S+/.exec(text)[0] }));
    child.on("error", fail).on("exit", code => fail(new Error(`The launcher stopped with ${code}`)));
  });

  test("starts on a port that browsers agree to open", async () => {
    const { child, address } = await record();
    assert.match(await (await fetch(address)).text(), /Record a run/);
    child.kill();
  });

  test("never opens another app that has its port", async () => {
    const other = createServer((_, answer) => answer.end("another app")).listen(0, "127.0.0.1");
    await once(other, "listening");
    const { port } = other.address(), { child, text, address } = await record(port);
    assert.match(text, /Something else uses port/);
    assert.notEqual(new URL(address).port, String(port));
    assert.match(await (await fetch(address)).text(), /Record a run/);
    child.kill();
    other.close();
  });

  test("opens the recorder that is already running", async () => {
    const running = await serveTakes({ folder }), { port } = running.server.address();
    const { child, text, address } = await record(port);
    assert.match(text, /already running/);
    assert.equal(address, `${running.origin}/`);
    child.kill();
    running.server.closeAllConnections();
    running.server.close();
  });
});

const saveTake = async page => {
  await page.locator("#take summary").click();
  const [file] = await Promise.all([page.waitForEvent("download"), page.locator("#take li button").first().click()]);
  return parseTake(readFileSync(await file.path(), "utf8"));
};
const shifted = take => {
  const changed = structuredClone(take);
  changed.marks.at(-1)[2] += .01;
  return changed;
};
const pictures = async (browser, take) => {
  const frames = [], [view, crop] = take.game === "wirt-dash" ? [[1920, 1080, 2], [700, 200, 1920, 1792]] : [[1920, 1792, 1], [0, 0, 1920, 1792]];
  await replay(browser, folder, take, { view, from: 60, to: 64, crops: Array(4).fill(crop), onFrame: async parts => frames.push(Buffer.concat(parts)) });
  return frames;
};
const apart = (one, other) => {
  let count = 0, most = 0;
  for (let i = 0; i < one.length; i++) if (one[i] !== other[i]) {
    count++;
    most = Math.max(most, Math.abs(one[i] - other[i]));
  }
  return { count, most };
};
async function proves(browser, take) {
  assert.equal(take.build, buildOf(folder, take.game));
  assert.equal((await render(browser, folder, take, {})).worst, 0);
  await assert.rejects(render(browser, folder, shifted(take), {}), /drifted/);
  await assert.rejects(render(browser, folder, { ...take, build: "old" }, {}), /build/);
  const first = await pictures(browser, take), again = await pictures(browser, take);
  assert.equal(first.length, 4);
  for (const [i, frame] of first.entries()) {
    const { count, most } = apart(frame, again[i]);
    assert.ok(most <= 4 && count < 200, `Frame ${i} came out different in ${count} values, by up to ${most}`);
    if (i) assert.ok(apart(frame, first[i - 1]).count > 10_000, `Frame ${i} did not move`);
  }
}

describe("Wirt Dash", { concurrency: true }, () => {
  let browser, served;
  before(async () => {
    [browser, served] = await Promise.all([launchChrome(["--enable-gpu", "--ignore-gpu-blocklist"]), serveTakes({ folder })]);
  });
  after(async () => {
    await browser.close();
    served.server.close();
  });

  test("a whole track beside the Gold Line replays to the same finish", async () => {
    const game = await play(browser, `${served.origin}/wirt-dash/`);
    await game.page.waitForFunction(() => window.take.deck, null, { polling: 50 });
    await game.page.evaluate(() => take.engine.start(1, 0));
    do await game.step(4); while (await game.page.evaluate(() => take.engine.S.held));
    assert.ok(await game.page.evaluate(() => take.engine.S.expert.name === "Gold Line"));
    for (const section of goldLine) await game.run(section);
    await game.page.waitForFunction(() => window.take.deck.takes.length, null, { polling: 50 });
    const take = await saveTake(game.page);
    await game.context.close();
    assert.equal(take.outcome, "finished");
    assert.deepEqual(take.start, { track: 1, section: 0, gold: true });
    assert.equal((lengthOf(take.rows) / 120).toFixed(3), "42.158");
    assert.equal((await render(browser, folder, take, {})).worst, 0);
  });

  test("a live run holds only the controls and films the same twice", async () => {
    const page = await browser.newPage();
    await page.goto(`${served.origin}/wirt-dash/`);
    await page.waitForFunction(() => window.take.deck);
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => take.engine.S.mode === "play" && !take.engine.S.held);
    await page.keyboard.down("ArrowRight");
    await page.keyboard.type("hunter2", { delay: 20 });
    for (let i = 0; i < 4; i++) {
      await page.keyboard.press("Space", { delay: 90 });
      await page.keyboard.press("KeyX", { delay: 60 });
    }
    await page.waitForTimeout(600);
    await page.keyboard.up("ArrowRight");
    await page.keyboard.press("KeyR");
    await page.waitForFunction(() => window.take.deck.takes.length);
    const take = await saveTake(page);
    await page.close();
    assert.deepEqual(Object.keys(take).sort(), ["at", "build", "cues", "format", "game", "marks", "outcome", "rows", "save", "start"]);
    assert.ok(take.rows.flat().every(Number.isFinite));
    assert.doesNotMatch(JSON.stringify(take), /hunter/);
    await proves(browser, take);
  });
});

describe("NIGHTLINE 90", { skip: !hasGame(folder, "nightline-90") && "set GAME_BUILDS to a folder with a nightline-90 build" }, () => {
  let browser, served;
  before(async () => {
    [browser, served] = await Promise.all([launchChrome(["--enable-gpu", "--ignore-gpu-blocklist"]), serveTakes({ folder })]);
  });
  after(async () => {
    await browser.close();
    served.server.close();
  });

  test("a second run with boost, flashes and a camera change replays exactly", async () => {
    const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
    await page.goto(`${served.origin}/nightline-90/?qa=held`);
    await page.waitForFunction(() => window.take.deck, null, { timeout: 60_000 });
    const drive = () => page.waitForFunction(() => qa.game.phase === "drive");
    await page.click("#play");
    await drive();
    await page.keyboard.down("KeyW");
    await page.waitForTimeout(1500);
    await page.keyboard.press("KeyR");
    await page.waitForFunction(() => window.take.deck.takes.length === 1);
    await drive();
    await page.keyboard.down("KeyW");
    await page.keyboard.press("KeyH");
    await page.keyboard.down("ShiftLeft");
    for (const key of ["KeyA", "KeyD", "KeyD", "KeyA"]) await page.keyboard.press(key, { delay: 180 });
    await page.keyboard.press("KeyC");
    await page.waitForTimeout(1200);
    await page.keyboard.up("ShiftLeft");
    await page.keyboard.press("KeyR");
    await page.waitForFunction(() => window.take.deck.takes.length === 2);
    const take = await saveTake(page);
    await page.close();
    assert.ok(take.rows.some(row => row[4] === 1), "boost");
    assert.ok(take.rows.some(row => row[1] < 0) && take.rows.some(row => row[1] > 0), "steering");
    assert.deepEqual(take.cues.map(([, name]) => name), ["flash", "camera"]);
    await proves(browser, take);
  });
});
