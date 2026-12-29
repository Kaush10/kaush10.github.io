import assert from "node:assert/strict";
import { statSync } from "node:fs";
import { resolve } from "node:path";
import { after, before, describe, test } from "node:test";
import { launchChrome, launchWebKit } from "../scripts/launch-chrome.mjs";
import { serve } from "../scripts/serve-export.mjs";
import { play, saveKey, screens } from "./wirt-dash-game.mjs";
import { goldLine } from "./wirt-dash-line.mjs";

const engines = { Chrome: launchChrome, WebKit: launchWebKit };
const running = {};
// Every track cleared slowly, with nothing else earned.
const all = value => Object.fromEntries(Array.from({ length: 10 }, (_, i) => [i + 1, value]));
const cleared = { last: 1, best: all(99), scores: all(50) };
// Names of keys, which mean nothing to a thumb.
const keyHint = /^(ESC|ENTER|TAB|SPACE( \/ Z)?|SHIFT( \/ X)?|↑ ↓|← →|A D|[A-Z])$/m;
let server;

before(async () => {
  server = await serve(resolve(import.meta.dirname, "../out"));
  await Promise.all(Object.entries(engines).map(async ([engine, launch]) => (running[engine] = await launch())));
});
after(async () => {
  await Promise.all(Object.values(running).map(browser => browser.close()));
  server?.close();
});

// Open the published game. Any failed file or console error fails the test.
// The kslop API answers as it does to someone with no account, unless the test brings one.
async function open(t, engine, settings = {}, api = { signedIn: false }) {
  const origin = `http://127.0.0.1:${server.address().port}`;
  const problems = [];
  const account = context => context.route("https://kslop-api.kaushrajesh.com/**", async route => {
    const request = route.request();
    const { pathname, origin: host } = new URL(request.url());
    const headers = {
      "Access-Control-Allow-Origin": origin, "Access-Control-Allow-Credentials": "true",
      "Access-Control-Allow-Headers": "Content-Type, If-Match", "Access-Control-Allow-Methods": "GET, PUT, POST",
    };
    const answer = (status, json) => route.fulfill({ status, headers, ...(json && { contentType: "application/json", body: JSON.stringify(json) }) });
    if (request.method() === "OPTIONS") return answer(204);
    if (pathname === "/auth/session") return answer(200, api.signedIn ? { authenticated: true, user: { id: "1", name: "Player One", email: "player@example.com", avatarUrl: null } } : { authenticated: false });
    if (pathname === "/api/stats/wirt-dash") return answer(200, request.postDataJSON());
    assert.equal(host + pathname, "https://kslop-api.kaushrajesh.com/api/saves/wirt-dash");
    if (request.method() === "GET") await api.download;
    if (request.method() === "PUT") api.save = { ...request.postDataJSON(), etag: `v${(api.sent = (api.sent ?? 0) + 1)}`, updatedAt: Date.now(), bytes: request.postData().length };
    return api.save ? answer(200, api.save) : answer(204);
  });
  const routes = async context => {
    await account(context);
    await settings.routes?.(context);
  };
  const game = await play(running[engine], `${origin}/wirt-dash/`, { ...settings, routes, problems });
  t.after(async () => {
    await game.context.close();
    assert.deepEqual(problems, []);
  });
  // The page she leaves stays up while a track is painted. The thumb controls show once it is ready.
  game.arrives = async () => {
    const waiting = game.page.locator("#controls:not([hidden]).unseen");
    for (let i = 0; await waiting.count(); i++) {
      assert.ok(i < 100, "The track never arrived");
      await game.step(4);
    }
  };
  const { tap } = game;
  game.tap = async name => {
    await tap(name);
    await game.arrives();
  };
  return game;
}

// The offline clock stays at zero. Count scheduled notes until their source is stopped.
function listenForNotes() {
  const source = AudioBufferSourceNode.prototype;
  const { start, stop } = source;
  const pending = new Map();
  window.pendingNotes = () => pending.size;
  window.stopListening = () => { source.start = start; };
  source.start = function (when, ...args) {
    if (when > 0 && !this.loop) pending.set(this, when);
    return start.call(this, when, ...args);
  };
  source.stop = function (end) {
    if (end <= pending.get(this)) pending.delete(this);
    return stop.call(this, end);
  };
}

// Runs the four recorded sections and checks what the player is shown for it.
async function clearTrack(game) {
  await game.seen();
  for (const section of goldLine) await game.run(section);
  await game.step(60);
  const seen = await game.seen();
  for (const word of ["RUSH 1", "RUSH 2", "RUSH 3", "FLOW", "×98"]) assert.ok(seen.includes(word), `${word} was never shown`);
  assert.doesNotMatch(seen, /REWINDING/);
  const screen = await game.screen();
  assert.match(screen, /CLEAR/);
  assert.match(screen, /^00:42\.158$/m);
  assert.match(screen, /98 \/ 98/);
  // She waves from the finish. Nothing there is pure black unless the lighting has failed on her.
  const dark = await game.page.evaluate(() => {
    const stage = document.querySelector("main canvas"), scale = stage.width / 1280;
    const { data } = stage.getContext("2d").getImageData(880 * scale, 240 * scale, 100 * scale, 250 * scale);
    return data.reduce((count, red, i) => count + (i % 4 === 0 && red + data[i + 1] + data[i + 2] === 0), 0);
  });
  assert.ok(dark < 50, `${dark} pixels of her are black on Results`);
  return { seen, screen };
}

// Two browsers with two pages each is as much as a small machine can take.
describe("Wirt Dash", { concurrency: 2 }, () => Object.keys(engines).forEach(engine => describe(engine, { concurrency: 2 }, () => {
  test("opens on Play and one key starts the first track", async t => {
    const game = await open(t, engine, { stepped: false });
    await game.sees("PLAY", "01 AFTER HOURS", "TRACK SELECT", "LESSONS", "SETTINGS");
    await game.press("Enter");
    await game.sees("After Hours", "00:00.00");
    await game.press("Escape");
    await game.sees("PAUSED", "RESUME", "RESTART TRACK", "TRACK SELECT", "LESSONS", "SETTINGS");
    await game.press("ArrowDown", "ArrowDown", "Enter");
    await game.sees("GOLD LINE", "00:42.158", "AFTER HOURS");
    await game.press("Escape");
    await game.sees("PLAY", "01 AFTER HOURS");
  });

  test("Track select loads the music and art for all ten tracks", async t => {
    const scores = Object.fromEntries(Array.from({ length: 9 }, (_, i) => [i + 1, 50]));
    const game = await open(t, engine, { records: { last: 1, scores } });
    await game.sees("CONTINUE", "10 DAYBREAK");
    await game.press("ArrowDown", "Enter");
    // Track 01 plays from inside the page. The other nine are files, which WebKit on Windows has no way to play.
    const plays = engine !== "WebKit" || process.platform !== "win32";
    for (let id = 2; id <= 10; id++) {
      const music = plays && game.page.waitForResponse(response => response.url().includes(`/wirt-dash/music/${String(id).padStart(2, "0")}.mp3`));
      await game.press("ArrowDown");
      if (plays) assert.equal((await music).status(), 200);
    }
    await game.sees("DAYBREAK", "GOLD LINE");
  });

  test("menus work on an upright phone and Play asks for landscape", async t => {
    const { page } = await open(t, engine, { screen: "upright", stepped: false });
    const button = name => page.getByRole("button", { name });
    for (const door of ["Lessons", "Settings", "Track select"]) {
      await button(door).tap();
      await page.getByRole("heading", { name: door }).waitFor();
      await button("‹ Back").tap();
    }
    await button("Play. 01 After Hours").tap();
    const turn = page.getByRole("heading", { name: "Turn sideways" });
    await turn.waitFor();
    assert.equal(await turn.evaluate(node => node === document.activeElement), true);
    await page.setViewportSize(screens.iphone.viewport);
    await turn.waitFor({ state: "hidden" });
  });

  test("records go to a kslop account and come down to another device", async t => {
    const records = { last: 2, best: { 1: 61.5 }, scores: { 1: 30 }, mute: true };
    const api = { signedIn: false };
    const guest = await open(t, engine, { stepped: false, records }, api);
    await guest.page.getByRole("button", { name: "Sign in" }).waitFor();
    assert.equal(api.save, undefined);

    api.signedIn = true;
    const laptop = await open(t, engine, { stepped: false, records }, api);
    await laptop.page.getByRole("button", { name: "Player One" }).waitFor();
    await laptop.page.waitForFunction(() => localStorage.getItem("kslop.sync.night-shift.set.3"));
    assert.deepEqual(api.save.payload, { best: { 1: 61.5 }, scores: { 1: 30 } });

    const phone = await open(t, engine, { screen: "iphone", stepped: false }, api);
    await phone.page.waitForFunction(() => JSON.parse(localStorage.getItem("night-shift.set.3") ?? "{}").best?.[1] === 61.5);
    assert.notEqual((await phone.saved()).mute, true);
    await phone.page.getByRole("button", { name: "Player One" }).tap();
    await phone.page.getByText("Signed in as").or(phone.page.getByRole("button", { name: "Sign out" })).first().waitFor();
  });

  test("a faster cloud record updates the personal best during a run", async t => {
    const { promise: download, resolve: deliver } = Promise.withResolvers();
    const api = { signedIn: true, download, save: { schemaVersion: 3, payload: { best: { 1: 55 } }, etag: "v1", updatedAt: Date.now() } };
    const game = await open(t, engine, { records: { ...cleared, best: { 1: 61.5 } } }, api);
    await game.press("Enter");
    await game.run(goldLine[0].slice(0, 2));
    await game.sees("Personal best", "01:01.500");
    deliver();
    await game.page.waitForFunction(key => JSON.parse(localStorage.getItem(key)).best[1] === 55, saveKey, { polling: 25 });
    await game.step(2);
    assert.match(await game.screen(), /PERSONAL BEST\n00:55\.000/);
  });

  test("a recorded run clears After Hours with keys, saves it and opens the next track", async t => {
    const game = await open(t, engine);
    await game.press("Enter");
    assert.match((await clearTrack(game)).screen, /TRACK 02 UNLOCKED/);
    const { best, scores, last } = await game.saved();
    assert.equal(best[1].toFixed(3), "42.158");
    assert.deepEqual({ scores, last }, { scores: { 1: 98 }, last: 2 });

    // One section on its own has its own clock, and leaves the track's best alone.
    await game.press("Escape", "ArrowUp", "KeyT", "Enter");
    await game.run(goldLine[0]);
    await game.sees("SECTION CLEAR", "00:07.86");
    assert.equal((await game.saved()).best[1], best[1]);

    await game.load();
    await game.sees("CONTINUE", "02 OVERDRIVE");
  });

  for (const screen of ["ipad", "iphone"]) test(`two thumbs clear a section and the whole track on ${screen}`, async t => {
    const records = { last: 3, best: { 1: 61.5, 2: 70.25 }, scores: { 1: 30, 2: 41 } };
    // The lighter graphics give the smaller screen its own way of drawing.
    if (screen === "iphone") records.graphics = "Performance";
    const game = await open(t, engine, { screen, records });
    await game.sees("CONTINUE", "03 INERTIA");
    await game.tap("Track select");
    await game.tap("After Hours");
    // A time saved before marks existed has already earned one.
    await game.page.getByRole("button", { name: "01 After Hours, cleared, best 01:01.500, Bronze" }).waitFor();
    await game.sees("Silver 00:57.000");
    await game.tap("Sections");
    await game.tap("Section 01");
    await game.run(goldLine[0]);
    await game.sees("SECTION CLEAR", "00:07.86");

    await game.tap("Track select");
    await game.tap("Play");
    const { seen, screen: result } = await clearTrack(game);
    assert.match(result, /BEST −19\.34 S/);
    assert.doesNotMatch(seen + result, keyHint);
    // The iPad's older save had only three fields. Its track 02 record has to survive.
    const { best, scores } = await game.saved();
    assert.equal(best[1].toFixed(3), "42.158");
    assert.equal(best[2], 70.25);
    assert.deepEqual(scores, { 1: 98, 2: 41 });
  });

  for (const screen of ["ipad", "iphone", "iphoneSmall"]) test(`nothing is cut off the title, Pause or the results on ${screen}`, async t => {
    const game = await open(t, engine, { screen });
    const whole = async (page, word) => {
      // Its arrival can be reported a frame after it is drawn.
      await game.page.evaluate(() => wirt.settle());
      const { arrivals, words, faults } = await game.page.evaluate(() => wirt.cut());
      assert.ok(arrivals && words.includes(word), `${page} was not measured`);
      assert.deepEqual(faults, [], page);
    };
    await whole("Title", "Play");
    await game.tap("Play");
    await game.run(goldLine[0].slice(0, 6));
    await game.pause();
    await whole("Pause", "Paused");
    await game.tap("Restart track");
    await clearTrack(game);
    await whole("Results", "Track 02 unlocked");
    // The sleeve's inner stripe runs from (647, 0) to (491, 720) on the stage.
    const clear = async () => {
      const stage = await game.page.locator("main canvas").boundingBox();
      for (const selector of [".clock .tier", ".summary"]) {
        const box = await game.page.locator("#phone " + selector).boundingBox();
        const bottom = (box.y + box.height - stage.y) / stage.height;
        const stripe = stage.x + (647 - 156 * bottom) * stage.width / 1280;
        assert.ok(box.x + box.width < stripe, selector + " overlaps the sleeve stripe");
      }
    };
    await clear();
    if (screen !== "iphone") {
      const sizes = screen === "ipad" ? [[1024, 768]] : [[568, 320], [844, 260]];
      for (const [width, height] of sizes) {
        await game.page.setViewportSize({ width, height });
        await game.step(4);
        await game.page.evaluate(() => wirt.cut());
        await clear();
      }
    }
    if (screen === "iphone") {
      const { x, y, width, height } = await game.page.getByRole("button", { name: /Race Gold Line/ }).boundingBox();
      const spot = [x + width / 2, y + height / 2];
      await game.page.touchscreen.tap(...spot);
      await game.step(2);
      await game.page.touchscreen.tap(...spot);
      await game.step(2);
      await game.arrives();
      const race = await game.screen();
      assert.match(race, /00:42\.158/);
      assert.match(race, /^00:00\.00$/m);
      const { stick } = await game.page.evaluate(() => wirt.places());
      await game.touch({ 1: stick, 2: spot });
      await game.step(24);
      assert.match(await game.screen(), /^00:00\.20$/m);
      await game.touch({});
    }
  });

  test("the finish names the mark a run earned and the gap to the next one", async t => {
    const game = await open(t, engine, { screen: "iphone" });
    await game.tap("Play");
    await game.run([[1, 0, 0, 1, 0], [1781, 0, 0, 0, 0]]);
    for (const section of goldLine) await game.run(section);
    await game.step(60);
    await game.sees("Clear", "Bronze", "Silver in 0.01 s", "All records");
    assert.match(await game.screen(), /^00:57\.008$/m);
    await game.tap("Track select");
    await game.tap("After Hours");
    await game.sees("Silver 00:57.000");
  });

  test("Pause points to Practice after five falls, and not before", async t => {
    const game = await open(t, engine, { screen: "iphone" });
    await game.tap("Play");
    const hint = /PRACTICE RUNS AT 75%/;
    const { stick, reach } = await game.page.evaluate(() => wirt.places());
    for (let fall = 1; fall <= 5; fall++) {
      await game.touch({ 1: stick });
      await game.touch({ 1: [stick[0] + reach, stick[1]] });
      await game.seen();
      let fell = false;
      for (let i = 0; i < 40 && !fell; i++) {
        await game.step(20);
        fell = /REWINDING/.test(await game.seen());
      }
      assert.ok(fell, `Fall ${fall} never came`);
      await game.touch({});
      await game.step(60);
      await game.pause();
      await game.sees("Paused");
      assert.equal(hint.test(await game.screen()), fall === 5, `After ${fall} falls`);
      await game.tap("Resume");
    }
  });

  for (const screen of ["ipad", "iphone"]) test(`the bars beside the stage carry its light on ${screen}`, async t => {
    const game = await open(t, engine, { screen, records: { ...cleared, last: 4 } });
    // The strongest colour on the glass just outside the stage: how bright it is and how far from grey.
    const bar = async () => {
      // The light changes slowly. Give it time to follow the stage.
      await game.step(480);
      const { x, y } = await game.page.locator("main canvas").boundingBox();
      const { width, height } = screens[screen].viewport;
      const clip = x > 4 ? { x: x - 4, y: 0, width: 4, height } : { x: 0, y: y - 4, width, height: 4 };
      const png = (await game.page.screenshot({ clip })).toString("base64");
      return game.page.evaluate(async png => {
        const image = new Image();
        image.src = `data:image/png;base64,${png}`;
        await image.decode();
        const c = Object.assign(document.createElement("canvas"), { width: image.width, height: image.height }).getContext("2d");
        c.drawImage(image, 0, 0);
        const { data } = c.getImageData(0, 0, image.width, image.height);
        let light = 0, colour = 0;
        for (let i = 0; i < data.length; i += 4) {
          const [r, g, b] = data.subarray(i, i + 3);
          light = Math.max(light, r, g, b);
          colour = Math.max(colour, Math.max(r, g, b) - Math.min(r, g, b));
        }
        return { light, colour };
      }, png);
    };
    const title = await bar();
    assert.ok(title.light > 40 && title.colour > 25, `The title's bars are flat: ${JSON.stringify(title)}`);
    await game.tap("Play");
    const print = await bar();
    assert.ok(print.light > 40 && print.colour <= 8, `Carbon is printed in black and white: ${JSON.stringify(print)}`);
  });

  test("Carbon retries an interrupted photo decode while the notes stay open", async t => {
    const game = await open(t, engine, { screen: "iphone", records: cleared });
    await game.tap("Track select");
    const photo = statSync(resolve(import.meta.dirname, "../out/wirt-dash/carbon/1b.webp"));
    await game.page.evaluate(size => {
      const decode = window.createImageBitmap;
      window.createImageBitmap = async blob => {
        if (blob.size !== size) return decode(blob);
        window.interrupted = true;
        window.createImageBitmap = decode;
        throw new DOMException("Interrupted", "AbortError");
      };
      window.leftPanel = () => document.querySelector("#phone .book canvas")
        .getContext("2d").getImageData(25, 80, 128, 64).data.join();
    }, photo.size);
    await game.tap("Carbon");
    await game.tap("Liner notes");
    await game.sees("Liner notes");
    await game.page.waitForFunction(() => window.interrupted, null, { polling: 25 });
    const preview = await game.page.evaluate(() => window.leftPanel());
    await game.page.waitForFunction(before => {
      wirt.step(2);
      return window.leftPanel() !== before;
    }, preview, { polling: 100, timeout: 5000 });
  });

  test("touch Settings follows WebGL context recovery", async t => {
    const game = await open(t, engine, { screen: "iphone", options: { viewport: { width: 568, height: 320 } } });
    await game.page.addInitScript(() => {
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...args) {
        const context = get.call(this, type, ...args);
        if (type === "webgl2" && context) window.loss ??= context.getExtension("WEBGL_lose_context");
        return context;
      };
    });
    await game.load();
    if (!await game.page.evaluate(() => !!window.loss)) return t.skip("WebGL context loss unavailable");
    await game.tap("Settings");
    await game.sees("Performance uses simpler lighting");
    await game.page.evaluate(() => window.loss.loseContext());
    await game.sees("Using Performance until WebGL 2 is available");
    const fits = await game.page.locator("#phone .setting-name").filter({ hasText: "Using Performance" }).evaluate(name => {
      const row = name.parentElement.getBoundingClientRect(), text = name.getBoundingClientRect();
      return text.top >= row.top && text.bottom <= row.bottom;
    });
    assert.ok(fits, "The WebGL fallback message runs into the next row");
    await game.page.evaluate(() => window.loss.restoreContext());
    await game.sees("Performance uses simpler lighting");
  });

  test("Low motion and Performance graphics run at the same speed", async t => {
    const game = await open(t, engine, { options: { reducedMotion: "reduce" }, records: { last: 1, best: {}, scores: {}, graphics: "Performance" } });
    await game.press("ArrowUp", "Enter");
    await game.sees("Settings", "Low", "Performance");
    await game.press("Escape", "ArrowDown", "Enter");
    await clearTrack(game);
  });

  for (const screen of ["ipad", "ipadPro", "iphone", "iphoneSmall", "upright"]) test(`every button fits a thumb on ${screen}`, async t => {
    const game = await open(t, engine, { screen, records: cleared });
    const check = async (page, ...rows) => {
      const { count, faults } = await game.page.evaluate(() => wirt.targets());
      assert.ok(count, `${page} has no buttons`);
      assert.deepEqual(faults, [], page);
      const places = await game.page.evaluate(rows => rows.map(wirt.find).filter(Boolean).map(([, y]) => y), rows);
      places.slice(1).forEach((y, i) => assert.ok(y - places[i] >= 44, `${page}: ${rows[i]} and ${rows[i + 1]} are ${y - places[i]} apart`));
      assert.doesNotMatch(await game.screen(), keyHint, `${page} names a key`);
    };
    const back = () => game.tap("Back");
    await check("Title", "Track select", "Lessons", "Settings");
    await game.tap("Track select");
    await check("Track select", "After Hours", "Overdrive", "Inertia", "Carbon", "Offbeat", "Headliner");
    await game.tap("Races");
    await check("Races", "Gold Line", "Rush · High Line", "Expert");
    await back();
    await game.tap("Sections");
    await check("Sections", "Section 01", "Section 02", "Section 03", "Section 04");
    await back();
    for (const [track, extra] of [["Carbon", "Liner notes"], ["Headliner", "Watch show"]]) {
      await game.tap(track);
      await check(track);
      await game.tap(extra);
      if (extra === "Watch show" && screen !== "upright") {
        assert.ok(await game.page.evaluate(() => !!document.activeElement.closest("#concert")));
      }
      // The show hides its buttons while nobody touches it. A tap brings them back.
      const door = game.page.locator("#concert .return");
      if (await door.isVisible() && await door.evaluate(node => getComputedStyle(node).pointerEvents) === "none") {
        const { width, height } = screens[screen].viewport;
        await game.page.touchscreen.tap(width / 2, height / 2);
      }
      await check(extra);
      await game.tap(extra === "Watch show" && screen !== "upright" ? "Track select" : "Back");
    }
    await back();
    await game.tap("Lessons");
    await check("Lessons", "Short hop", "High jump", "Air jump", "Air dash", "Two bursts", "Edge rush");
    await back();
    await game.tap("Settings");
    await check("Settings", "Music", "Effects", "Practice", "Sound", "Motion", "Graphics", "Race best");
    await back();
    await game.tap("Play");
    await check("Play");
    if (screen === "upright") return;
    await game.page.evaluate(() => wirt.places());
    await game.pause();
    await check("Pause", "Resume", "Restart track", "Track select", "Lessons", "Settings");
  });

  for (const screen of ["ipad", "ipadPro", "iphone"]) test(`a thumb rolling from Dash to Jump launches an Edge Rush on ${screen}`, async t => {
    const game = await open(t, engine, { screen });
    await game.tap("Play");
    // Run up to a gold edge.
    await game.run(goldLine[0].slice(0, 8));
    const { stick, reach, dash, jump } = await game.page.evaluate(() => wirt.places());
    const lean = [stick[0] + reach, stick[1]];
    await game.touch({ 1: stick });
    await game.touch({ 1: lean, 2: dash });
    const [ticks] = goldLine[0][8];
    await game.step(ticks - 4);
    // The gap between the buttons still belongs to Dash.
    await game.touch({ 1: lean, 2: [(dash[0] + jump[0]) / 2, (dash[1] + jump[1]) / 2] });
    await game.step(4);
    assert.doesNotMatch(await game.seen(), /RUSH \d/);
    await game.touch({ 1: lean, 2: jump });
    await game.step(8);
    assert.match(await game.seen(), /^RUSH 1$/m);
  });

  for (const screen of ["ipad", "iphone"]) test(`extra fingers and lost touches leave nothing held on ${screen}`, async t => {
    const game = await open(t, engine, { screen });
    await game.tap("Play");
    const look = () => game.page.evaluate(() => wirt.look());
    const idle = await look();
    const { stick, reach, dash, jump } = await game.page.evaluate(() => wirt.places());
    const lean = [stick[0] + reach, stick[1]];
    // Holding right from the start runs off the first roof in three seconds.
    const standsStill = async why => {
      await game.seen();
      await game.step(600);
      assert.doesNotMatch(await game.seen(), /REWINDING/, `${why}: she kept running`);
      assert.deepEqual(await look(), idle, why);
    };
    await game.touch({ 1: stick });
    await game.touch({ 1: lean });
    await game.step(8);
    await game.touch({ 1: lean, 2: dash });
    await game.step(8);
    const running = await look();
    assert.notDeepEqual(running, idle);
    await game.touch({ 1: lean, 2: dash, 3: jump });
    await game.step(8);
    assert.notDeepEqual((await look())[1], running[1], "Jump did not light up under a third finger");
    await game.touch({ 1: lean, 2: dash });
    await game.step(2);
    await game.touch({});
    await standsStill("After a third finger");

    for (const lost of ["cancel", "nothing"]) {
      await game.page.evaluate(([lost, stick, lean, jump]) => {
        wirt.pointer("down", 41, ...stick, { isPrimary: true });
        wirt.pointer("move", 41, ...lean, { isPrimary: true });
        wirt.pointer("down", 42, ...jump);
        wirt.run(8);
        if (lost === "cancel") for (const id of [41, 42]) wirt.pointer("cancel", id, ...stick);
        else for (const type of ["down", "up"]) wirt.pointer(type, 43, ...stick, { isPrimary: true });
      }, [lost, stick, lean, jump]);
      await standsStill(lost === "cancel" ? "After a cancelled touch" : "After a touch that never ended");
    }
  });

  for (const screen of ["ipad", "ipadPro", "iphone"]) test(`a tap pauses and turning upright pauses on ${screen}`, async t => {
    const game = await open(t, engine, { screen });
    await game.tap("Play");
    await game.run(goldLine[0].slice(0, 4));
    await game.pause();
    await game.sees("Paused", "Resume", "Restart track", "00:01.69");
    assert.doesNotMatch(await game.screen(), keyHint);
    await game.step(240);
    await game.sees("00:01.69");
    await game.tap("Resume");
    await game.step(60);
    assert.doesNotMatch(await game.screen(), /PAUSED|00:01\.69/);

    const { width, height } = screens[screen].viewport;
    await game.page.setViewportSize({ width: height, height: width });
    await game.sees("Paused");
    const [stopped] = (await game.screen()).match(/00:0\d\.\d\d/);
    await game.tap("Resume");
    await game.sees("Turn sideways");
    await game.step(240);
    await game.page.setViewportSize({ width, height });
    await game.sees("Paused", stopped);
    await game.tap("Resume");
    await game.step(60);
    assert.doesNotMatch(await game.screen(), /PAUSED|TURN SIDEWAYS/);
  });

  test("a Rush opens up more of the road ahead", async t => {
    // Performance paints the flag straight onto the stage, where it can be found.
    const game = await open(t, engine, { records: { last: 1, graphics: "Performance" } });
    await game.press("Enter");
    // The flag from the last try stands where she is when she passes it.
    const passing = async (...rows) => {
      await game.run([...rows, [40, 1, 0, 0, 0]]);
      await game.press("KeyR");
      await game.run(rows);
      await game.seen();
      await game.page.keyboard.down("ArrowRight");
      for (let ticks = 0; ticks < 60; ticks += 2) {
        await game.step(2);
        if (!/PAST LAST TRY/.test(await game.seen())) continue;
        await game.page.keyboard.up("ArrowRight");
        const [x] = await game.page.evaluate(() => wirt.find("LAST"));
        const stage = await game.page.locator("main canvas").boundingBox();
        await game.press("KeyR");
        return (x - stage.x) * 1280 / stage.width;
      }
      throw new Error(`Never passed the last try:\n${await game.screen()}`);
    };
    const running = await passing([150, 1, 0, 0, 0]);
    const rushing = await passing(...goldLine[0], ...goldLine[1].slice(0, 6));
    assert.ok(rushing < running - 60, `She runs at ${running.toFixed()} and Rushes at ${rushing.toFixed()} on a stage 1280 wide`);
  });

  test("a long drop shows its landing before she gets there", async t => {
    // Freefall's first section, up to a drop higher than the screen. She lands 122 ticks after the last of these rows.
    const course = [[76, 1, 0, 0, 1], [8, 1, 0, 1, 1], [44, 1, 0, 0, 1], [44, 1, 1, 0, 1], [8, 1, 1, 1, 0], [48, 1, 0, 1, 0], [100, 1, 0, 0, 0]];
    const game = await open(t, engine, { records: { last: 9, scores: all(50), graphics: "Performance" } });
    await game.press("Enter");
    // Leave the flag from the last try where she lands.
    await game.run([...course, [56, 1, 0, 0, 1], [72, 1, 1, 0, 1]]);
    await game.press("KeyR");
    await game.run([...course, [56, 1, 0, 0, 1], [44, 1, 1, 0, 1]]);
    const [, y] = await game.page.evaluate(() => wirt.find("LAST"));
    const stage = await game.page.locator("main canvas").boundingBox();
    const at = (y - stage.y) * 720 / stage.height;
    // The flag waits at the foot of the stage, 510 down, until the place it marks comes into view.
    assert.ok(at < 480, `22 ticks before she lands, the flag is ${at.toFixed()} down a stage 720 high`);
  });

  test("a lost Rush fades out of the HUD, and Low motion drops it at once", async t => {
    const lasts = async calm => {
      const game = await open(t, engine, { records: { last: 1, calm } });
      await game.press("Enter");
      // She lands a Rush and runs on, past the last moment to link another.
      await game.run([...goldLine[0].slice(0, 10), [60, 1, 0, 0, 0]]);
      await game.page.keyboard.down("ArrowRight");
      let ticks = 0;
      for (; /RUSH 1/.test(await game.screen()); ticks++) await game.step(1);
      return ticks;
    };
    const [moving, calm] = await Promise.all([false, true].map(lasts));
    assert.ok(calm > 0 && moving - calm >= 20 && moving - calm <= 24, `RUSH 1 leaves after ${moving} ticks, or ${calm} with Low motion`);
  });

  test("a Rush dims the scenery until it ends, and Low motion keeps it lit", async t => {
    // How bright the sky ahead of her is during a Rush, and once she has run on without one.
    const sky = async calm => {
      const game = await open(t, engine, { records: { last: 1, calm } });
      const level = () => game.page.evaluate(() => {
        const stage = document.querySelector("main canvas"), { width, height } = stage;
        const { data } = stage.getContext("2d").getImageData(width * 0.7, height * 0.2, width * 0.25, height * 0.2);
        return data.reduce((sum, value, i) => sum + (i % 4 === 3 ? 0 : value), 0);
      });
      await game.press("Enter");
      await game.run(goldLine[0].slice(0, 10));
      assert.match(await game.screen(), /RUSH 1/);
      const during = await level();
      await game.run([[150, 1, 0, 0, 0]]);
      assert.doesNotMatch(await game.screen(), /RUSH \d|REWINDING/);
      return [during, await level()];
    };
    const [moving, calm] = await Promise.all([false, true].map(sky));
    const [during, after] = moving.map((light, i) => light / calm[i]);
    assert.ok(during < 0.96, `${during.toFixed(2)} of the light is left during a Rush`);
    assert.ok(Math.abs(after - 1) < 0.03, `${after.toFixed(2)} of the light is back after it`);
  });

  test("dashing out of a new Rush cannot bring back an older level", async t => {
    const game = await open(t, engine, { records: cleared });
    await game.press("ArrowDown", "Enter", "KeyT", "ArrowDown", "Enter");
    await game.run([...goldLine[1].slice(0, 7), [2, -1, 0, 0, 1], [2, 1, 0, 1, 1], [2, 1, 0, 0, 0]]);
    assert.match(await game.seen(), /RUSH 3/);
    assert.match(await game.screen(), /RUSH 1/);
    await game.run([[2, 1, 0, 0, 1]]);
    assert.doesNotMatch(await game.screen(), /RUSH \d/);
  });

  test("a buffered hop after a long drop lands like a short hop", async t => {
    const game = await open(t, engine, { records: { ...cleared, last: 9, graphics: "Performance" } });
    await game.press("Enter");
    // Jump on the landing tick in Freefall. The second drop is only 16 pixels.
    await game.run([[76, 1, 0, 0, 1], [8, 1, 0, 1, 1], [75, 1, 1, 0, 1], [1, 1, 1, 1, 0], [32, 0, 0, 0, 0]]);
    const width = await game.page.evaluate(() => {
      const stage = document.querySelector("main canvas").getContext("2d");
      const draw = stage.drawImage;
      let glow;
      stage.drawImage = function (...args) {
        const [, x, y, w, h] = args;
        // The landing light is centred one pixel above her feet.
        if (x === -w / 2 && y === -1 - h / 2) glow = w;
        return draw.apply(this, args);
      };
      wirt.step(1);
      return glow;
    });
    assert.ok(width > 0 && width < 198, `Landing light is ${width}px wide`);
  });

  test("instant restart stops the pending Rush sound", async t => {
    const game = await open(t, engine, { records: { ...cleared, mute: true } });
    await game.press("ArrowDown", "Enter", "KeyT", "ArrowDown", "Enter");
    await game.run(goldLine[1].slice(0, 2));
    if (!await game.page.evaluate(() => !!window.OfflineAudioContext)) return t.skip("Web Audio unavailable");
    await game.page.evaluate(listenForNotes);
    await game.page.keyboard.press("KeyM");
    await game.run([[1, -1, 0, 0, 0]]);
    assert.equal(await game.page.evaluate(() => window.pendingNotes()), 1);
    await game.press("KeyR");
    assert.equal(await game.page.evaluate(() => window.pendingNotes()), 0);
  });

  test("replaying a section cuts off the pending finish notes", async t => {
    const game = await open(t, engine, { records: { ...cleared, mute: true } });
    if (!await game.page.evaluate(() => !!window.OfflineAudioContext)) return t.skip("Web Audio unavailable");
    await game.press("ArrowDown", "Enter", "KeyT", "Enter");
    await game.run(goldLine[0].slice(0, -1));
    await game.page.evaluate(listenForNotes);
    await game.page.keyboard.press("KeyM");
    await game.run(goldLine[0].slice(-1));
    await game.sees("Replay section");
    await game.page.evaluate(() => window.stopListening());
    assert.ok(await game.page.evaluate(() => window.pendingNotes()) > 0);
    await game.press("KeyR");
    await game.sees("00:00.00");
    assert.equal(await game.page.evaluate(() => window.pendingNotes()), 0);
  });

  test("Flow lights the sky and leaves the HUD readable", async t => {
    const game = await open(t, engine);
    await game.press("Enter");
    // The bare end of the title panel, beside After Hours.
    const panel = () => game.page.evaluate(() => {
      const stage = document.querySelector("main canvas"), scale = stage.width / 1280;
      return stage.getContext("2d").getImageData(270 * scale, 60 * scale, 1, 1).data[0];
    });
    // Two ticks after the eighth record in a row, and again once the flash is over.
    await game.run([...goldLine[0].slice(0, 6), [26, 1, 0, 0, 1]]);
    await game.sees("FLOW");
    const flash = await panel();
    await game.step(80);
    const rest = await panel();
    assert.ok(Math.abs(flash - rest) < 12, `The panel is ${flash} red in the flash and ${rest} after it`);
  });

  test("leaving full screen pauses the run", async t => {
    const game = await open(t, engine, { screen: "ipad" });
    const full = on => game.page.evaluate(on => {
      Object.defineProperty(document, "fullscreenElement", { configurable: true, value: on ? document.documentElement : null });
      document.dispatchEvent(new Event("fullscreenchange"));
    }, on);
    await game.tap("Play");
    await full(true);
    await game.run([[60, 1, 0, 0, 0]]);
    await game.sees("After Hours", "00:00.5");
    await full(false);
    await game.sees("Paused", "Resume");
    await full(true);
    await game.step(120);
    await game.sees("Paused", "00:00.50");
    await game.tap("Resume");
    await game.step(30);
    assert.match(await game.screen(), /00:01\.00/);
    await full(false);
    await game.sees("Paused", "00:01.00");
  });

  test("a held arrow browses menus and slides volumes, and any other held key presses once", async t => {
    const game = await open(t, engine, { records: cleared });
    const hold = async (code, repeats) => {
      for (let i = 0; i <= repeats; i++) await game.page.keyboard.down(code);
      await game.page.keyboard.up(code);
      await game.step();
    };
    await game.press("ArrowDown", "Enter");
    await hold("ArrowDown", 2);
    await game.sees("CARBON", "154 BPM");
    await game.press("Enter");
    await game.sees("CARBON", "00:00.00");
    await hold("Escape", 1);
    await game.sees("PAUSED", "RESUME");
    await game.load();
    await game.press("ArrowDown", "ArrowDown", "ArrowDown", "Enter");
    await game.sees("Settings");
    const { music, calm } = await game.saved();
    await hold("ArrowLeft", 3);
    assert.equal((await game.saved()).music, music - 4);
    await game.press("ArrowDown", "ArrowDown", "ArrowDown", "ArrowDown");
    await hold("ArrowRight", 1);
    assert.equal((await game.saved()).calm, !calm);
  });

  test("Settings ignores repeats from a shortcut or a window that lost focus", async t => {
    const game = await open(t, engine, { records: { ...cleared, music: 7, fx: 7 } });
    await game.press("ArrowUp", "Enter");
    const { keyboard } = game.page;
    await keyboard.down("Control");
    await keyboard.down("ArrowDown");
    await keyboard.up("Control");
    await keyboard.down("ArrowDown");
    await keyboard.up("ArrowDown");
    await keyboard.down("ArrowLeft");
    await game.page.evaluate(() => window.dispatchEvent(new Event("blur")));
    await keyboard.down("ArrowLeft");
    await keyboard.up("ArrowLeft");
    const { music, fx } = await game.saved();
    assert.deepEqual({ music, fx }, { music: 6, fx: 7 });
  });

  test("holding Enter on a focused Settings button toggles it once", async t => {
    const { page, tap, step, saved } = await open(t, engine, { screen: "iphone" });
    await tap("Settings");
    await page.getByRole("button", { name: /^Practice/ }).focus();
    await page.keyboard.down("Enter");
    await step();
    await page.keyboard.down("Enter");
    await page.keyboard.up("Enter");
    assert.equal((await saved()).slow, true);
  });

  for (const screen of ["ipad", "iphone", "iphoneSmall", "upright"]) test(`the times line up in Track select on ${screen}`, async t => {
    const best = { 1: 41.9, 2: 60.2, 3: 66.1, 4: 80.4, 5: 99.5, 6: 57.2 };
    const game = await open(t, engine, { screen, records: { last: 1, best, scores: all(50) } });
    await game.tap("Track select");
    const ends = await game.page.locator("#phone .row .best").evaluateAll(times => times.filter(time => time.textContent).map(time => time.getBoundingClientRect().right));
    assert.equal(ends.length, 10);
    assert.ok(Math.max(...ends) - Math.min(...ends) < 1, `The times end at ${ends.map(end => end.toFixed(1)).join(", ")}`);
  });

  for (const screen of ["ipad", "iphone", "iphoneSmall", "upright"]) test(`Lessons and Track select sit square on ${screen}`, async t => {
    const last = screen === "iphone" ? 10 : 5;
    const game = await open(t, engine, { screen, records: { ...cleared, last } });
    const tops = (page, name) => page.locator(name).evaluateAll(rows => rows.map(row => Math.round(row.getBoundingClientRect().top)));
    await game.tap("Lessons");
    const rows = await tops(game.page, "#phone .lesson-pick");
    assert.equal(rows.length, 12);
    assert.deepEqual(rows.slice(7), rows.slice(0, 5), "The two sides share their rows");
    await game.tap("‹ Back");
    await game.tap("Track select");
    const [list] = await tops(game.page, "#phone .track-list");
    const gaps = (await tops(game.page, "#phone .row")).map(top => Math.abs(top - list - 3));
    assert.ok(Math.min(...gaps) <= 1, `The list opens ${Math.min(...gaps)} px into a row`);
    const selected = game.page.locator('#phone .row[aria-pressed="true"]');
    assert.ok(await selected.evaluate(row => row.getBoundingClientRect().bottom <= row.parentElement.getBoundingClientRect().bottom + 1));
  });

  for (const [width, height] of [[320, 568], [568, 320]]) test(`every mark a track can hold fits on a ${width} by ${height} screen`, async t => {
    const records = { last: 1, best: all(41.9), scores: { 1: 98 }, tapes: { 1: 15 }, trials: { 1: 14.2 } };
    const { page, tap } = await open(t, engine, { screen: "iphone", options: { viewport: { width, height } }, records });
    await tap("Track select");
    const [end, ...marks] = await page.locator("#phone .stats, #phone .stats *").evaluateAll(all => all.map(node => node.getBoundingClientRect().right));
    assert.ok(marks.length > 12 && Math.max(...marks) <= end + 0.5, `The marks reach ${Math.max(...marks)} and the page ends at ${end}`);
    const clipped = await page.locator("#phone .row").evaluateAll(rows => rows
      .filter(row => row.lastElementChild.getBoundingClientRect().right > row.getBoundingClientRect().right)
      .map(row => row.ariaLabel));
    assert.deepEqual(clipped, []);
  });

  test("a 320px phone keeps both paging buttons in reach", async t => {
    const { page, tap } = await open(t, engine, { screen: "upright", options: { viewport: { width: 320, height: 568 } }, records: cleared });
    await tap("Track select");
    await tap("Carbon");
    for (const door of ["Races", "Sections", "Liner notes"]) {
      await tap(door);
      const buttons = await page.locator("#phone .pages button").evaluateAll(nodes => nodes.map(node => {
        const { left, right, width } = node.getBoundingClientRect();
        return left >= 0 && right <= innerWidth && width >= 44;
      }));
      assert.deepEqual(buttons, [true, true], door);
      await tap("Back");
    }
  });

  test("keyboard focus stays out of the hidden stage until play resumes", async t => {
    const game = await open(t, engine, { screen: "iphone" });
    const { page } = game;
    await game.tap("Play");
    await game.pause();
    const stage = page.locator("main canvas");
    await stage.focus();
    assert.equal(await page.evaluate(() => document.activeElement.textContent), "Paused");
    await game.tap("Resume");
    await stage.focus();
    assert.equal(await stage.evaluate(node => node === document.activeElement && !node.closest('[aria-hidden="true"]')), true);
  });

  test("Back restores title focus and Shift+Tab keeps the touch menu open", async t => {
    const { page, tap, step } = await open(t, engine, { screen: "iphone" });
    await tap("Lessons");
    await tap("Back");
    assert.equal(await page.locator("#phone .starter :focus").count(), 1);
    await tap("Settings");
    await page.keyboard.press("Shift+Tab");
    await step();
    assert.ok(await page.getByRole("heading", { name: "Settings" }).isVisible());
  });

  test("the full screen help returns keyboard focus to its button", async t => {
    const { page } = await open(t, engine, { screen: "iphone" });
    await page.evaluate(() => {
      Object.defineProperty(document, "fullscreenEnabled", { value: false });
      Object.defineProperty(document, "webkitFullscreenEnabled", { value: false });
    });
    const button = page.getByRole("button", { name: "Full screen" });
    await button.press("Enter");
    await page.getByRole("button", { name: "Got it" }).press("Enter");
    await page.evaluate(() => wirt.settle());
    assert.ok(await button.evaluate(node => node === document.activeElement));
  });

  test("a screen reader lands on each new page and hears the volume", async t => {
    const { page, tap, step } = await open(t, engine, { screen: "iphone" });
    const reading = () => page.evaluate(() => [document.activeElement.textContent, document.querySelector("main").ariaHidden]);
    for (const door of ["Track select", "Lessons", "Settings"]) {
      await tap(door);
      assert.deepEqual(await reading(), [door, "true"]);
      if (door !== "Settings") await tap("‹ Back");
    }
    await page.getByRole("button", { name: "Raise Music. 7 of 10" }).tap();
    await step();
    await page.getByRole("button", { name: "Raise Music. 8 of 10" }).waitFor();
    await tap("‹ Back");
    await tap("Play");
    assert.equal((await reading())[1], null);
  });

  test("backing out of an upright restart shows the new run on Pause", async t => {
    const game = await open(t, engine, { screen: "iphone" });
    await game.tap("Play");
    await game.run(goldLine[0].slice(0, 4));
    await game.page.setViewportSize(screens.upright.viewport);
    await game.sees("Paused", "00:01.69");
    await game.tap("Restart track");
    await game.sees("Turn sideways");
    await game.tap("Back");
    await game.sees("Paused");
    assert.equal(await game.page.locator("#phone .time").innerText(), "00:00.00");
  });

  test("a controller starts, plays, pauses and resumes", async t => {
    const game = await open(t, engine);
    const press = async button => {
      await game.pad(0, 0, button);
      await game.step(4);
      await game.pad(0, 0);
      await game.step();
    };
    await press(0);
    await game.sees("After Hours", "00:00.00");
    await game.seen();
    await game.run(goldLine[0], { pad: true });
    await game.sees("After Hours   /   2");
    assert.match(await game.seen(), /^FLOW$/m);
    await press(9);
    await game.sees("Paused", "Resume", "B");
    const screen = await game.screen();
    assert.doesNotMatch(screen, /^(ESC|ENTER)$/m);
    await game.step(240);
    await game.sees(screen.match(/00:\d\d\.\d\d/)[0]);
    await press(9);
    assert.doesNotMatch(await game.screen(), /PAUSED/);
  });

  test("a stick steers menus one way at a time and a held direction walks the list", async t => {
    const game = await open(t, engine, { records: { ...cleared, music: 7, fx: 7 } });
    await game.press("ArrowUp", "Enter");
    await game.sees("Settings");
    // Mostly right, and well down as well.
    await game.pad(0.9, 0.7);
    await game.step(4);
    // Roll to Down without centering. Only Down can repeat on the new row.
    await game.pad(0.7, 0.9);
    await game.step(72);
    await game.pad(0, 0);
    await game.step(4);
    const { music, fx } = await game.saved();
    assert.deepEqual({ music, fx }, { music: 8, fx: 7 });
    await game.press("ArrowUp", "ArrowUp", "ArrowLeft");
    assert.equal((await game.saved()).music, 7);

    await game.press("Escape", "ArrowUp", "ArrowUp", "Enter");
    await game.sees("After Hours", "130 BPM");
    // One press on the D-pad moves one track, even with a worn stick that rests off centre.
    await game.pad(0, 0.4, 13);
    await game.step(8);
    await game.pad(0, 0.4);
    await game.step(160);
    assert.match(await game.screen(), /^144 BPM$/m);
    // Held, it moves one for the press and three more over the next half second.
    await game.pad(0, 0, 13);
    await game.step(100);
    await game.pad(0, 0);
    await game.step(60);
    assert.match(await game.screen(), /^158 BPM$/m);
  });

  test("stick noise near the deadzone and diagonal cannot skip the repeat delay", async t => {
    const game = await open(t, engine, { records: { ...cleared, music: 7, fx: 7 } });
    await game.press("ArrowUp", "Enter");
    await game.page.evaluate(() => {
      for (const [x, y] of [[0.51, 0], [0.49, 0], [0.51, 0], [0.71, 0.70], [0.70, 0.71], [0.71, 0.70]]) {
        wirt.pad(x, y);
        wirt.step(2);
      }
      wirt.pad(0, 0);
      wirt.step(2);
    });
    await game.press("ArrowLeft");
    const { music, fx } = await game.saved();
    assert.deepEqual({ music, fx }, { music: 7, fx: 7 });
  });

  test("releasing Start on one controller cannot resume the other controller's pause", async t => {
    const game = await open(t, engine);
    await game.press("Enter");
    await game.page.evaluate(() => {
      wirt.pad(0, 0, 9);
      const second = navigator.getGamepads()[0], read = navigator.getGamepads;
      navigator.getGamepads = () => [read()[0], second];
      wirt.step(2);
      wirt.pad(0, 0);
      wirt.step(2);
    });
    await game.step(30);
    assert.match(await game.screen(), /PAUSED/);
  });

  test("only unplugging the controller driving the run pauses it", async t => {
    const game = await open(t, engine, { screen: "ipadPro" });
    await game.page.evaluate(() => {
      const read = navigator.getGamepads;
      const idle = { index: 0, connected: true, axes: [0, 0], buttons: [] };
      navigator.getGamepads = () => [idle, { ...read()[0], index: 1 }];
    });
    const unplug = (index, on = game) => on.page.evaluate(index => {
      const devices = navigator.getGamepads(), gamepad = devices[index];
      devices[index] = null;
      navigator.getGamepads = () => devices;
      dispatchEvent(Object.assign(new Event("gamepaddisconnected"), { gamepad: { ...gamepad, index, connected: false } }));
      wirt.step(4);
    }, index);
    await game.pad(0, 0, 0);
    await game.step(4);
    await game.pad(1, 0);
    await game.step(60);
    await unplug(0);
    assert.doesNotMatch(await game.screen(), /PAUSED/);
    // Let go of the stick before the battery dies.
    await game.page.evaluate(() => { navigator.getGamepads()[1].axes[0] = 0; });
    await game.step(4);
    await unplug(1);
    await game.sees("Paused", "Resume");

    // An 11-inch iPad has a page of its own for thumbs.
    const small = await open(t, engine, { screen: "ipad" });
    await small.pad(0, 0, 0);
    await small.step(4);
    await unplug(0, small);
    await small.tap("Resume");
    assert.doesNotMatch(await small.screen(), /PAUSED/, "The first tap after the controller left did nothing");

    for (const use of ["keys", "touch"]) {
      await game.load();
      await game.pad(0, 0, 0);
      await game.step(4);
      await game.pad(0, 0);
      await game.step(4);
      if (use === "keys") await game.press("ArrowRight");
      else await game.page.touchscreen.tap(250, 530);
      await unplug(0);
      assert.doesNotMatch(await game.screen(), /PAUSED/, use);
    }
  });

  test("a trigger held during play cannot restart the track on Pause", async t => {
    const game = await open(t, engine);
    await game.press("Enter");
    await game.pad(1, 0, 7);
    await game.step(60);
    await game.pad(0, 0, 7, 9);
    await game.step(30);
    assert.match(await game.screen(), /PAUSED/);
    await game.pad(0, 0);
    await game.step(4);
    await game.pad(0, 0, 7);
    await game.step(30);
    await game.sees("After Hours", "00:00.00");
  });

  test("Settings and Lessons fill an iPad", async t => {
    const { page, tap, sees } = await open(t, engine, { screen: "ipad" });
    const { width, height } = page.viewportSize();
    for (const [door, list] of [["Settings", "#phone .setting"], ["Lessons", "#phone .lesson-pick, #phone .try-lesson"]]) {
      await tap(door);
      await sees(door);
      const { right, bottom, last } = await page.locator(list).evaluateAll(nodes => {
        const all = nodes.map(node => node.getBoundingClientRect());
        return { right: Math.max(...all.map(box => box.right)), bottom: Math.max(...all.map(box => box.bottom)), last: all.at(-1).right };
      });
      assert.ok(width - right < 40 && height - bottom < 60, `${door} ends at ${right.toFixed()}, ${bottom.toFixed()} on a ${width} by ${height} screen`);
      assert.equal(last, right, `The last row of ${door} stops short`);
      await tap("Back");
    }
  });

  test("the chain and record count stay legible on a small phone", async t => {
    const game = await open(t, engine, { screen: "iphoneSmall", options: { viewport: { width: 844, height: 260 } } });
    await game.tap("Play");
    await game.page.evaluate(() => {
      const stage = document.querySelector("main canvas");
      const c = stage.getContext("2d"), draw = c.fillText;
      window.captions = {};
      c.fillText = function (word, ...args) {
        if (word === "CHAIN" || word === "01" && args[0] > 900)
          window.captions[word] = parseFloat(this.font.match(/[\d.]+px/)[0]) * stage.clientWidth / 1280;
        return draw.call(this, word, ...args);
      };
    });
    await game.run(goldLine[0].slice(0, 4));
    const captions = await game.page.evaluate(() => window.captions);
    assert.ok(captions.CHAIN >= 11 && captions["01"] >= 11, JSON.stringify(captions));
  });

  test("a finger on the largest iPad chooses when it lifts, and can slide off first", async t => {
    const game = await open(t, engine, { screen: "ipadPro", records: cleared });
    const { page } = game;
    const row = await page.evaluate(() => wirt.find("Track select"));
    const stays = async why => assert.doesNotMatch(await game.screen(), /OVERDRIVE/, why);
    await game.touch({ 1: row });
    await game.step(60);
    await stays("A resting finger opened Track select");
    await game.touch({ 1: [1000, 300] });
    await game.touch({});
    await game.step();
    await stays("Sliding off opened Track select");
    await page.evaluate(([x, y]) => ["down", "cancel"].forEach(type => wirt.pointer(type, 41, x, y, { isPrimary: true })), row);
    await game.step();
    await stays("A cancelled touch opened Track select");
    // The lift can leave the button without a final pointermove.
    await page.evaluate(at => {
      wirt.pointer("down", 42, ...at, { isPrimary: true });
      wirt.pointer("up", 42, 1000, 300);
    }, row);
    await game.step();
    await stays("Lifting outside the row opened Track select");
    await game.touch({ 1: row });
    await game.press("ArrowDown");
    await game.touch({});
    await game.step();
    await stays("Lifting opened a row the keys had left");
    await game.tap("Track select");
    assert.match(await game.screen(), /OVERDRIVE/);
    // The first tap shows a track and the next one plays it.
    await game.tap("Overdrive");
    assert.doesNotMatch(await game.screen(), /^00:00\.00$/m);
    await game.tap("Overdrive");
    assert.match(await game.screen(), /^00:00\.00$/m);
  });

  test("a double tap on the largest iPad cannot start the track behind Track select", async t => {
    const game = await open(t, engine, { screen: "ipadPro", records: { ...cleared, last: 9 } });
    await game.page.evaluate(() => {
      const [clientX, clientY] = wirt.find("Track select");
      // Timestamp both taps before painting the sleeve, even on a slow GPU.
      const taps = [11, 12].map(pointerId => ["pointerdown", "pointerup"].map(type =>
        new PointerEvent(type, { pointerType: "touch", pointerId, clientX, clientY, isPrimary: true, bubbles: true })));
      for (const tap of taps) {
        for (const event of tap) document.elementFromPoint(clientX, clientY).dispatchEvent(event);
        wirt.step(2);
      }
    });
    await game.step(120);
    assert.match(await game.screen(), /OVERDRIVE/);
  });

  test("a second finger can resume while the steering thumb rests on the glass", async t => {
    const game = await open(t, engine, { screen: "ipad" });
    await game.tap("Play");
    const { stick } = await game.page.evaluate(() => wirt.places());
    await game.touch({ 1: stick });
    const stage = await game.page.locator("main canvas").boundingBox();
    await game.touch({ 1: stick, 2: [stage.x + stage.width * 0.957, stage.y + stage.height * 0.067] });
    await game.touch({ 1: stick });
    await game.step();
    await game.page.evaluate(() => wirt.cut());
    const resume = await game.page.getByRole("button", { name: /Resume/ }).boundingBox();
    await game.touch({ 1: stick, 3: [resume.x + resume.width / 2, resume.y + resume.height / 2] });
    await game.touch({ 1: stick });
    await game.step();
    assert.doesNotMatch(await game.screen(), /PAUSED/);
  });

  test("losing focus cancels a native menu press", async t => {
    const game = await open(t, engine, { screen: "ipad" });
    await game.page.getByRole("button", { name: /Track select/i }).evaluate(button => {
      button.dispatchEvent(new PointerEvent("pointerdown", { pointerType: "touch", bubbles: true }));
      window.dispatchEvent(new Event("blur"));
      button.dispatchEvent(new MouseEvent("click", { detail: 1, bubbles: true }));
    });
    await game.step();
    assert.doesNotMatch(await game.screen(), /OVERDRIVE/);
  });

  test("a resting finger cannot undo a controller change in Settings", async t => {
    const game = await open(t, engine, { screen: "ipadPro", records: { ...cleared, calm: false } });
    await game.tap("Settings");
    await game.touch({ 1: await game.page.evaluate(() => wirt.find("Motion")) });
    await game.pad(1, 0);
    await game.step(2);
    assert.equal((await game.saved()).calm, true);
    await game.touch({});
    await game.step(2);
    assert.equal((await game.saved()).calm, true);
  });

  test("short landscape menus keep their labels inside each row", async t => {
    const game = await open(t, engine, { screen: "iphone", records: cleared });
    const { page } = game;
    const faults = [];
    const fits = async selector => {
      await page.evaluate(() => wirt.cut());
      const outside = await page.locator(selector).evaluateAll(rows => rows.flatMap(row => {
        const box = row.getBoundingClientRect();
        return [...row.children].filter(child => {
          const r = child.getBoundingClientRect();
          return r.width && (r.top < box.top - 1 || r.bottom > box.bottom + 1 || r.right > box.right + 1);
        }).map(child => child.textContent);
      }));
      for (const label of outside) faults.push(`${label} at ${page.viewportSize().width}px`);
    };
    await page.setViewportSize({ width: 844, height: 260 });
    await game.tap("Settings");
    await game.sees("Music");
    await page.setViewportSize({ width: 568, height: 320 });
    await fits("#phone .setting");
    await game.tap("Back");
    await game.tap("Play");
    await game.pause();
    await fits("#phone .result");
    await game.tap("Track select");
    for (const menu of ["Races", "Sections"]) {
      await game.tap(menu);
      for (const width of [601, 768, 820]) {
        await page.setViewportSize({ width, height: 600 });
        await game.step(4);
        await fits("#phone .side-list button");
      }
      await game.tap("Back");
    }
    assert.deepEqual(faults, []);
  });

  test("resizing as Play opens never fades from a blank canvas", async t => {
    const { page } = await open(t, engine);
    await page.setViewportSize({ width: 1200, height: 700 });
    await page.keyboard.press("Enter");
    const lit = await page.evaluate(() => {
      wirt.step(2);
      const stage = document.querySelector("main canvas");
      const { data } = stage.getContext("2d").getImageData(0, stage.height / 2, stage.width, 1);
      return data.some((value, i) => i % 4 !== 3 && value > 0);
    });
    assert.ok(lit, "The opening frame is black");
  });

  // Make each clock read consume part of the painting budget.
  const slowly = (game, cost = 4) => game.page.addInitScript(cost => {
    let time = 0;
    performance.now = () => (time += cost);
  }, cost);

  async function opening(t, decode) {
    const game = await open(t, engine, {
      screen: "ipadPro", options: { deviceScaleFactor: 2 },
      // Install before the game's stepped frame driver. Only the test advances loading timers.
      routes: context => context.clock.pauseAt(0),
    });
    const { page } = game;
    if (decode !== "early") await slowly(game);
    await page.addInitScript(() => {
      const decode = HTMLImageElement.prototype.decode;
      const loading = new Promise(done => window.releaseImages = done);
      HTMLImageElement.prototype.decode = async function () {
        await decode.call(this);
        await loading;
      };
      const gl = WebGL2RenderingContext.prototype, upload = gl.texImage2D;
      window.layers = [];
      gl.texImage2D = function (...args) {
        if (args.at(-1)?.width >= 1280) window.layers.push(args.at(-1).width);
        return upload.apply(this, args);
      };
    });
    await page.reload();
    // Give the painter a second of virtual time either during decode or after the title takes over.
    if (decode === "slow") await page.clock.runFor(1000);
    const prepared = await page.evaluate(() => window.layers);
    await page.evaluate(() => window.releaseImages());
    await page.waitForFunction(() => wirt.ready(), null, { polling: 10 });
    await game.step(2);
    if (decode === "fast") await page.clock.runFor(1000);
    await page.touchscreen.tap(...await page.evaluate(() => wirt.find("Play")));
    await game.step(2);
    const beforeMove = await page.evaluate(() => window.layers);
    await game.pad(1, 0, 2);
    await game.step(2);
    assert.match(await game.screen(), /^00:00\.01$/m);
    return { prepared, beforeMove, visible: await page.evaluate(() => window.layers) };
  }

  test("delayed title work cannot tint more sprites after Pause", async t => {
    const game = await open(t, engine, { routes: context => context.clock.pauseAt(0) });
    const { page } = game;
    await slowly(game, 1.5);
    await game.load();
    await game.press("Enter", "Escape");
    await game.sees("Paused");
    await page.evaluate(() => {
      const proto = CanvasRenderingContext2D.prototype, put = proto.putImageData;
      window.tints = 0;
      proto.putImageData = function (image, ...args) {
        if (image.width === 96 && image.height === 96) window.tints++;
        return put.call(this, image, ...args);
      };
    });
    await page.clock.runFor(100);
    assert.equal(await page.evaluate(() => window.tints), 0);
  });

  test("the city gets a head start even when images beat the first timer", async t => {
    const { prepared, visible } = await opening(t, "early");
    assert.ok(prepared.length);
    assert.deepEqual(visible, prepared);
  });

  test("a slow image decode leaves time to get the city off the first moving frame", async t => {
    const { prepared, visible } = await opening(t, "slow");
    assert.ok(prepared.length, "No city layers were uploaded during decode");
    assert.deepEqual(visible, prepared, "Title, Play or movement uploaded more city layers");
  });

  test("a fast image decode hands unfinished scenery to the title without delaying movement", async t => {
    const { beforeMove, visible } = await opening(t, "fast");
    assert.deepEqual(beforeMove, [], "The loading timer kept painting after the first title frame");
    assert.ok(visible.length, "The stage opened without its city layers");
  });

  test("a dash on the first visible frame shows its wake and the current ledges", async t => {
    const game = await open(t, engine, { screen: "ipadPro", options: { deviceScaleFactor: 2 } });
    const { page, pad } = game;
    await slowly(game);
    await game.load();
    await page.touchscreen.tap(...await page.evaluate(() => wirt.find("Play")));
    // A slower machine may still be holding the title. Stop on the first covered frame.
    await page.waitForFunction(() => {
      wirt.step(2);
      return wirt.words().includes("00:00.00");
    }, null, { polling: 10 });
    await pad(1, 0, 2);
    const changed = await page.evaluate(() => {
      const canvas = document.querySelector("main canvas"), c = canvas.getContext("2d");
      const capture = () => c.getImageData(0, canvas.height / 2, canvas.width, canvas.height / 4).data;
      wirt.step(2.6);
      const first = capture();
      wirt.step(0);
      return capture().reduce((n, v, i) => n + (Math.abs(first[i] - v) > 20), 0);
    });
    assert.match(await page.evaluate(() => wirt.screen()), /^00:00\.01$/m);
    assert.equal(changed, 0, "The stage changed when redrawn at the same instant");
    await page.evaluate(() => wirt.step(2.6));
    assert.match(await game.screen(), /^00:00\.04$/m);
  });

  test("Play before the track is painted keeps the title up, and her first move opens the stage", async t => {
    const game = await open(t, engine, { records: { ...cleared, last: 10 } });
    const { page } = game;
    await slowly(game);
    const begin = async () => {
      await game.load();
      await page.keyboard.press("Enter");
    };
    const frame = () => page.evaluate(() => {
      wirt.step(2);
      const stage = document.querySelector("main canvas");
      const { data } = stage.getContext("2d").getImageData(0, 0, stage.width, stage.height / 2);
      let print = 0;
      for (let i = 0; i < data.length; i += 404) print = (Math.imul(print, 31) + data[i]) | 0;
      return { print, open: /DAYBREAK/i.test(wirt.words()) };
    });
    await begin();
    const held = [];
    for (let now; !(now = await frame()).open;) assert.ok(held.push(now.print) < 200, "The stage never opened");
    assert.ok(held.length > 4, `The whole track was painted in ${held.length} frames`);
    assert.equal(new Set(held).size, 1, "The title moved while it was held");

    await begin();
    assert.equal((await frame()).open, false);
    await page.keyboard.down("ArrowRight");
    assert.ok((await frame()).open, "She moved behind the title");
    await game.step(60);
    assert.match(await game.screen(), /^00:00\.[45]\d$/m);
  });

  test("a phone keeps its menu until the track is ready, and a thumb gets through it", async t => {
    const game = await open(t, engine, { screen: "iphone", records: { ...cleared, last: 10 } });
    await slowly(game);
    await game.load();
    await game.page.locator("#phone button").filter({ hasText: /^Play/ }).tap();
    await game.page.evaluate(() => wirt.step(2));
    assert.match(await game.screen(), /TRACK SELECT/, "The menu left before the track arrived");
    // The left thumb lands on the menu and leans right.
    await game.touch({ 1: [180, 290] });
    await game.touch({ 1: [240, 290] });
    await game.page.evaluate(() => wirt.step(2));
    await game.step(60);
    const screen = await game.screen();
    assert.match(screen, /^00:00\.[45]\d$/m);
    assert.doesNotMatch(screen, /TRACK SELECT/);
  });

  test("the stick takes a thumb before the first frame after Play", async t => {
    const game = await open(t, engine, { screen: "iphone" });
    await game.page.locator("#phone button").filter({ hasText: /^Play/ }).tap();
    await game.touch({ 1: [180, 290] });
    await game.touch({ 1: [240, 290] });
    await game.step(4);
    assert.match(await game.screen(), /^00:00\.03$/m);
  });

  test("turning upright and straight back keeps the phone page until the track opens", async t => {
    const game = await open(t, engine, { screen: "iphone", records: { ...cleared, last: 10 } });
    await slowly(game);
    await game.load();
    await game.page.locator("#phone button").filter({ hasText: /^Play/ }).tap();
    await game.step(2);
    await game.page.setViewportSize(screens.upright.viewport);
    await game.step(2);
    assert.match(await game.screen(), /TURN SIDEWAYS/);
    await game.page.setViewportSize(screens.iphone.viewport);
    await game.step(2);
    assert.match(await game.screen(), /TRACK SELECT/);
    await game.arrives();
    await game.step(4);
    assert.match(await game.screen(), /^00:00\.00$/m);
  });

  test("cancelling a press during the hold leaves the clock at zero, a quick tap starts it", async t => {
    const game = await open(t, engine, { screen: "iphone", records: { ...cleared, last: 10 } });
    await slowly(game);
    await game.load();
    await game.page.locator("#phone button").filter({ hasText: /^Play/ }).tap();
    await game.step(2);
    await game.page.evaluate(() => {
      for (const [id, action] of [[41, "dash"], [42, "jump"]]) {
        const { x, y, width, height } = document.getElementById(action).getBoundingClientRect();
        for (const type of ["down", "cancel"]) wirt.pointer(type, id, x + width / 2, y + height / 2);
      }
    });
    await game.arrives();
    await game.step(4);
    assert.match(await game.screen(), /^00:00\.00$/m);
    await game.page.evaluate(() => {
      for (const type of ["down", "up"]) wirt.pointer(type, 43, ...wirt.places().jump);
    });
    await game.step(4);
    assert.match(await game.screen(), /^00:00\.03$/m);
  });

  test("cancelling two thumbs between display frames drops both queued presses", async t => {
    // Only real display frames record the input history between ticks.
    const game = await open(t, engine, { screen: "iphone", stepped: false });
    await game.tap("Play");
    await game.sees("00:00.00");
    await game.page.evaluate(async () => {
      const { dash, jump, stick } = wirt.places();
      wirt.pointer("down", 41, ...jump);
      wirt.pointer("move", 41, ...dash);
      wirt.pointer("down", 42, ...stick);
      wirt.pointer("cancel", 41, ...dash);
      wirt.pointer("cancel", 42, ...stick);
      await wirt.settle();
      await wirt.settle();
    });
    assert.match(await game.screen(), /^00:00\.00$/m);
  });

  test("blurring before the first restart frame shows the new clock on Pause", async t => {
    const game = await open(t, engine, { screen: "iphone" });
    await game.tap("Play");
    await game.run([[60, 1, 0, 0, 0]]);
    await game.pause();
    const clock = game.page.locator("#phone .time");
    assert.equal(await clock.innerText(), "00:00.50");
    await game.page.locator("#phone button").filter({ hasText: /^Restart track/ }).tap();
    await game.page.evaluate(() => dispatchEvent(new Event("blur")));
    await game.step(4);
    assert.equal(await clock.innerText(), "00:00.00");
    assert.equal(await game.page.evaluate(() => document.activeElement.textContent), "Paused");
  });

  test("leaving the game while a restart is held reads out Paused", async t => {
    const game = await open(t, engine, { screen: "iphone" });
    await game.tap("Play");
    for (const section of goldLine.slice(0, 2)) await game.run(section);
    await game.pause();
    await game.sees("Paused");
    await game.page.locator("#phone button").filter({ hasText: /^Restart track/ }).tap();
    await game.step(2);
    assert.match(await game.screen(), /PAUSED/, "The restart was not held");
    await game.page.evaluate(() => window.dispatchEvent(new Event("blur")));
    await game.step(4);
    await game.sees("Paused", "00:00.00");
    assert.equal(await game.page.evaluate(() => document.activeElement.textContent), "Paused");
  });

  test("the full restart banner follows a held Pause page", async t => {
    const game = await open(t, engine);
    await slowly(game);
    await game.load();
    await game.press("Enter");
    for (const section of goldLine.slice(0, 2)) await game.run(section);
    await game.press("Escape");
    assert.match(await game.screen(), /PAUSED/);
    await game.page.keyboard.press("KeyR");
    await game.step(8);
    assert.doesNotMatch(await game.screen(), /TRACK RESTARTED/);
    await game.sees("TRACK RESTARTED");
    await game.step(92);
    assert.match(await game.screen(), /TRACK RESTARTED/);
    await game.step(10);
    assert.doesNotMatch(await game.screen(), /TRACK RESTARTED/);
  });

  test("dashing through a gate leaves no frozen streak in the lit wipe", async t => {
    const game = await open(t, engine);
    await game.press("Enter");
    // Burst on the last platform instead of running through the gate.
    await game.run([...goldLine[0].slice(0, -1), [89, 1, 0, 0, 0], [11, 1, 0, 0, 1]], { pad: true });
    await game.pad(1, 0, 2);
    const [dash, wipe] = await game.page.evaluate(() => {
      const stage = document.querySelector("main canvas"), scale = stage.width / 1280;
      // Count the white-violet slash across the dark train windows behind her.
      const streak = () => {
        const { data } = stage.getContext("2d").getImageData(633 * scale, 405 * scale, 101 * scale, 68 * scale);
        let bright = 0;
        for (let i = 0; i < data.length; i += 4) if (data[i] > 165 && data[i + 1] > 135 && data[i + 2] > 200) bright++;
        return bright;
      };
      const before = streak();
      wirt.step(1);
      return [before, streak()];
    });
    assert.match(await game.screen(), /AFTER HOURS +\/ +2/);
    assert.ok(dash > 300 && wipe < 50, `The dash left ${wipe} of ${dash} bright pixels on the wipe`);
  });

  test("a gate keeps the lights of the section she leaves", async t => {
    const game = await open(t, engine);
    await game.press("Enter");
    const rows = goldLine[0].slice(0, -1), [ticks, ...held] = goldLine[0].at(-1);
    await game.run([...rows, [ticks - 2, ...held]]);
    await game.page.keyboard.down("ArrowRight");
    // How bright the picture behind her is on each of the ticks that take her through.
    const levels = await game.page.evaluate(() => Array.from({ length: 6 }, () => {
      wirt.step(1);
      const stage = document.querySelector("main canvas"), { width, height } = stage;
      const { data } = stage.getContext("2d").getImageData(0, height * 0.2, width * 0.3, height * 0.5);
      return data.reduce((sum, value, i) => sum + (i % 4 === 3 ? 0 : value), 0) / data.length;
    }));
    const jump = Math.max(...levels.slice(1).map((level, i) => Math.abs(level - levels[i])));
    assert.ok(jump < 3, `The picture jumps by ${jump.toFixed(1)}: ${levels.map(level => level.toFixed(1))}`);
    assert.match(await game.screen(), /AFTER HOURS +\/ +2/);
  });

  test("switching to Ultra while the opening is being drawn rebuilds its backdrop", async t => {
    const game = await open(t, engine, { records: { ...cleared, last: 3 } });
    const { page } = game;
    await page.reload();
    await page.waitForFunction(() => wirt.ready(), null, { polling: 20 });
    await page.evaluate(() => {
      const gl = WebGL2RenderingContext.prototype, upload = gl.texSubImage2D;
      gl.texSubImage2D = function (...args) {
        window.transferred = true;
        return upload.apply(this, args);
      };
    });
    // Interrupt after the deck upload, before the backdrop goes to the graphics card.
    await page.waitForFunction(() => {
      wirt.step(2);
      return window.transferred;
    }, null, { polling: 10 });
    await page.keyboard.press("ArrowUp");
    await game.press("Enter", "ArrowUp", "ArrowUp", "ArrowLeft");
    await game.sees("Ultra");
    await game.press("Escape", "ArrowDown", "Enter");
    await game.sees("Inertia", "00:00.00");
  });

  test("Play reuses one rehearsal across Track select and a quick detour", async t => {
    const game = await open(t, engine, { records: cleared });
    const { page } = game;
    await page.addInitScript(() => {
      const gl = WebGL2RenderingContext.prototype;
      const canvas = CanvasRenderingContext2D.prototype, draw = canvas.drawImage;
      let output;
      const flush = gl.flush;
      gl.flush = function () {
        if (this.canvas === output) window.submitted = true;
        return flush.call(this);
      };
      window.uploads = window.copies = window.decks = 0;
      for (const name of ["texImage2D", "texSubImage2D"]) {
        const upload = gl[name];
        gl[name] = function (...args) {
          output = this.canvas;
          if (args.at(-1)?.width) window.uploads++;
          if (args.at(-1)?.width === output.width) window.decks++;
          return upload.apply(this, args);
        };
      }
      canvas.drawImage = function (image, ...args) {
        if (image === output && this.canvas === document.querySelector("main canvas")) window.copies++;
        return draw.call(this, image, ...args);
      };
    });
    await game.load();
    // The graphics driver compiles asynchronously, independently of the stepped clock.
    await page.waitForFunction(() => {
      wirt.step(2);
      return window.copies > 0;
    }, null, { polling: 10 });
    const warm = await page.evaluate(() => window.uploads);
    await game.press("ArrowUp", "Enter", "Escape", "ArrowDown");
    await game.press("ArrowDown", "Enter");
    await game.sees("Track select", "130 BPM");
    await page.keyboard.press("ArrowDown");
    // Overdrive and After Hours share a scenery painter. Let both sleeves draw.
    await game.step(4);
    await page.keyboard.press("ArrowDown");
    await game.step(4);
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("ArrowUp");
    await game.step(240);
    assert.equal(await page.evaluate(() => window.uploads), warm);
    await page.keyboard.press("Enter");
    const frame = () => page.evaluate(() => {
      window.uploads = window.copies = window.decks = 0;
      window.submitted = false;
      wirt.step(2);
      return { uploads: window.uploads, decks: window.decks, copies: window.copies, submitted: window.submitted };
    });
    const first = await frame();
    const next = await frame();
    assert.ok(first.submitted, "The covered frame left its graphics work queued until the reveal");
    assert.deepEqual([first.copies, next.copies], [0, 1], "The stage must appear on the second frame");
    assert.deepEqual([first.decks, next.decks], [1, 0], "The reveal uploaded the same starting platform twice");
    assert.equal(first.uploads, next.uploads + 1, "Play uploaded extra scenery");
  });

  async function listenForDrop(game) {
    await game.page.evaluate(() => {
      const source = AudioBufferSourceNode.prototype, { start } = source;
      window.heard = { wind: 0, cues: 0 };
      source.start = function (...args) {
        // Wind is a few seconds of air on a loop. The music loops too, and runs for minutes.
        if (this.buffer.duration < 10) window.heard[this.loop ? "wind" : "cues"]++;
        return start.apply(this, args);
      };
    });
    return () => game.page.evaluate(() => {
      const heard = window.heard;
      window.heard = { wind: 0, cues: 0 };
      return heard;
    });
  }

  test("a long drop and an instant restart can be heard", async t => {
    const game = await open(t, engine, { records: { ...cleared, last: 9, mute: true } });
    if (!await game.page.evaluate(() => !!window.OfflineAudioContext)) return t.skip("Web Audio unavailable");
    await game.press("Enter");
    const heard = await listenForDrop(game);
    await game.page.keyboard.press("KeyM");
    // Off the first roof in Freefall without a dash. She is too slow for the wind that comes with speed.
    await game.run([[150, 1, 0, 0, 0]]);
    assert.equal((await heard()).wind, 0);
    await game.run([[60, 1, 0, 0, 0]]);
    assert.equal((await heard()).wind, 1);
    await game.press("KeyR");
    assert.ok((await heard()).cues > 0, "Restart is silent");
  });

  test("a late air jump starts a fresh descent before the wind returns", async t => {
    const game = await open(t, engine, { records: { ...cleared, last: 9, mute: true } });
    await game.press("Enter");
    if (!await game.page.evaluate(() => !!window.OfflineAudioContext)) return t.skip("Web Audio unavailable");
    await game.run([[230, 1, 0, 0, 0], [1, 0, 0, 1, 0]]);
    const heard = await listenForDrop(game);
    await game.press("KeyM");
    assert.equal((await heard()).wind, 0);
    await game.step(40);
    assert.equal((await heard()).wind, 1);
  });

  test("the record at the finish opens behind her and fades", async t => {
    // How far the space around the record is from bare sky, just after she clears and half a second on.
    const after = async calm => {
      const game = await open(t, engine, { records: { ...cleared, calm, graphics: "Performance" } });
      await game.press("ArrowDown", "Enter", "KeyT", "Enter");
      await game.run(goldLine[0]);
      const look = name => game.page.evaluate(name => {
        const stage = document.querySelector("main canvas"), scale = stage.width / 1280;
        window[name] = stage.getContext("2d").getImageData(840 * scale, 230 * scale, 160 * scale, 160 * scale).data;
      }, name);
      await game.step(16);
      await look("opening");
      await game.step(48);
      await look("later");
      await game.step(240);
      await look("rest");
      return game.page.evaluate(() => ["opening", "later"].map(name => window[name].reduce((sum, value, i) => sum + Math.abs(value - window.rest[i]), 0) / window.rest.length));
    };
    const [[opening, later], [still]] = await Promise.all([false, true].map(after));
    assert.ok(opening > 15 && later < 6, `The record is ${opening.toFixed(1)} from the sky as she clears and ${later.toFixed(1)} half a second on`);
    assert.ok(still < 1, `Low motion leaves a record ${still.toFixed(1)} from the sky`);
  });

  test("saves from earlier releases still count", async t => {
    const game = await open(t, engine, { records: { last: 5, best: { 1: 61.5, 2: 70.25, 3: 80, 4: 90.5 }, scores: { 2: 0 }, performance: true, music: 3, tapes: { 1: 5 } } });
    await game.sees("Continue", "05 Offbeat");
    await game.press("ArrowDown", "Enter", "ArrowUp");
    await game.sees("Carbon", "01:30.500", "2/40");
    await game.press("Escape", "ArrowDown", "ArrowDown", "Enter");
    await game.sees("Settings", "Performance");
    // Any later change writes the whole save again.
    await game.press("KeyM");
    const { best, tapes, music, mute, graphics } = await game.saved();
    assert.deepEqual({ best, tapes, music, mute, graphics }, { best: { 1: 61.5, 2: 70.25, 3: 80, 4: 90.5 }, tapes: { 1: 5 }, music: 3, mute: true, graphics: "Performance" });
  });
})));

// Nothing else in this file runs during these. On an M3 Pro sharing its cores with other builds, runs in Chrome had
// medians of 0.8 to 2.4 ms and at most 2 late frames in 286. WebKit spends most of a frame copying canvases to and from
// WebGL, so its medians were 8 to 19 ms. Its limits only catch a frame that has become several times dearer.
const limits = { Chrome: { median: 4, late: 1000 / 120 }, WebKit: { median: 50, late: 100 } };
for (const [engine, limit] of Object.entries(limits)) test(`${engine} draws each frame of a run in time`, async t => {
  const game = await open(t, engine);
  // While the title rests, the page draws the track's first frame ahead of time.
  await game.step(480);
  // Unlike press(), this leaves the frame that opens the track to be timed with the rest.
  await game.page.evaluate(() => { wirt.cost.length = 0; });
  await game.page.keyboard.press("Enter");
  await game.run(goldLine[0].slice(0, 9), { paced: true });
  const cost = await game.page.evaluate(() => wirt.cost);
  const sorted = [...cost].sort((a, b) => a - b);
  const at = share => sorted[Math.floor((sorted.length - 1) * share)];
  const over = ms => cost.filter(taken => taken > ms).length;
  t.diagnostic(`${engine}: ${cost.length} frames. Median ${at(0.5).toFixed(2)} ms, 95% ${at(0.95).toFixed(2)} ms, 99% ${at(0.99).toFixed(2)} ms, worst ${at(1).toFixed(2)} ms, first ${cost[0].toFixed(2)} ms. ${over(1000 / 120)} took over 8.33 ms.`);
  assert.ok(at(0.5) < limit.median, `The median frame took ${at(0.5)} ms`);
  assert.ok(over(limit.late) <= cost.length * 0.05, `${over(limit.late)} of ${cost.length} frames took over ${limit.late.toFixed(2)} ms`);
});
