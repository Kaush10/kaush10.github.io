import { append, FORMAT, GAMES, hold, inputs } from "./tape.mjs";

const { take } = window;
const { key, rate } = GAMES[take.game];
const SEED = 90;
const SKY = 36;
const LONGEST_GHOST = 28800, REBUILT_PER_FRAME = 384;
const sleep = ms => new Promise(done => setTimeout(done, ms));
const saved = () => Object.fromEntries(Object.entries(localStorage).filter(([name]) => name.startsWith(key)));

function recorder(show) {
  const deck = { on: true, takes: [], begin, tick, cue, end };
  let tape = null, last, n = 0;
  function begin(start, save) {
    end("restarted");
    if (!deck.on) return;
    n = 0;
    tape = { format: FORMAT, game: take.game, build: take.build, at: new Date().toISOString(), start, save, rows: [], marks: [], cues: [] };
  }
  function tick(held, read) {
    if (!tape) return held;
    last = [n, ...read()];
    if (n++ % rate === 0) tape.marks.push(last);
    append(tape.rows, held);
    return held;
  }
  function cue(...what) {
    tape?.cues.push([n, ...what]);
  }
  function end(outcome) {
    if (!tape) return;
    const done = { ...tape, outcome };
    tape = null;
    if (n < rate) return;
    if (done.marks.at(-1) !== last) done.marks.push(last);
    deck.takes.unshift(done);
    show();
  }
  return deck;
}

function player(tape) {
  const rows = inputs(tape.rows), marks = tape.marks.values(), cues = tape.cues.values();
  let n = 0, mark = marks.next().value, cue = cues.next().value;
  const deck = { on: false, live: false, worst: 0, checked: 0, begin() {}, cue() {}, end() {}, tick };
  function tick(held, read, act) {
    if (!deck.live) return held.fill(0);
    for (; cue?.[0] === n; cue = cues.next().value) act(cue[1], cue[2]);
    if (mark?.[0] === n) {
      deck.worst = Math.max(deck.worst, hold(mark.slice(1), read(), n, rate));
      deck.checked++;
      mark = marks.next().value;
    }
    n++;
    return rows.next().value ?? held.fill(0);
  }
  return deck;
}

const plain = held => held.map(value => Number(value) + 0);

async function wirtDash(deck) {
  const { S, start } = take.engine;
  const canvas = document.querySelector("main canvas");
  const read = () => {
    const { player: { x, y, vx, vy }, stage } = S.run;
    return [stage.act, x, y, vx, vy];
  };
  take.tick = input => {
    if (S.lesson) return input;
    if (!S.attemptTicks) {
      if (!deck.live && !input.x && !input.jump && !input.dash) return input;
      deck.begin({ track: S.run.stage.id, section: S.section, gold: !!S.expert }, saved());
    }
    const [x, y, jump, dash, jumpPressed, dashPressed] = deck.tick(plain([input.x, input.y, input.jump, input.dash, input.jumpPressed, input.dashPressed]), read);
    return { x, y, jump: !!jump, dash: !!dash, jumpPressed: !!jumpPressed, dashPressed: !!dashPressed };
  };
  return {
    over() {
      const { mode, previous } = S;
      if (mode === "win") return "finished";
      if (S.out) return "fell";
      if (previous === "pause" && (mode === "settings" || mode === "lessons")) return;
      if (S.lesson || mode !== "play" && mode !== "pause") return "left";
      if (!S.attemptTicks) return "restarted";
    },
    step() {
      if (!take.pump()) throw new Error("The game stopped drawing");
    },
    where: () => [(S.run.player.x - S.cam.x) / 1280, (S.run.player.y - S.cam.y) / 720],
    size: () => [canvas.width, canvas.height],
    grab: ([x, y, width, height]) => canvas.getContext("2d").getImageData(x, y, width, height).data,
    async begin({ track, section, gold }) {
      await document.fonts.ready;
      while (!take.pump()) await sleep(5);
      start(track, section, gold);
      do {
        take.pump();
        await sleep(5);
      } while (S.held);
      S.t = 0;
      start(track, section, gold);
      for (let i = 0; i <= LONGEST_GHOST / REBUILT_PER_FRAME; i++) take.pump();
    },
  };
}

async function nightline(deck) {
  while (!window.qa) {
    take.pump?.();
    await sleep(20);
  }
  const { game, sim, stage } = window.qa;
  const { controls, launch, setCamera } = game, { flash, reset } = sim;
  const read = () => {
    const { s, d, v, psi, boost } = sim.player;
    return [s, d, v, psi, boost, sim.scoring.score];
  };
  const act = (what, value) => what === "flash" ? flash.call(sim) : setCamera.call(game, value);
  sim.reset = (...at) => {
    sim.f[2] = 0;
    sim.storm.f[4] = SKY;
    reset.apply(sim, at);
    sim.traffic.reset(sim.player, SEED);
  };
  sim.flash = () => {
    deck.cue("flash");
    flash.call(sim);
  };
  game.setCamera = mode => {
    deck.cue("camera", mode);
    setCamera.call(game, mode);
  };
  game.play = startS => {
    if (game.phase !== "title") return;
    game.startS = startS;
    game.dip(() => game.launch());
  };
  game.launch = () => {
    launch.call(game);
    deck.begin({ from: game.startS, guest: game.guest, challenge: game.challenge, ghost: stage.hero.replay ?? null }, { [key]: JSON.stringify(game.saved) });
  };
  game.controls = gap => {
    const held = controls.call(game, gap);
    if (game.phase !== "drive") return held;
    const [steer, throttle, brake, boost, stabilise] = deck.tick(plain([held.steer, held.throttle, held.brake, held.boost, held.stabilise]), read, act);
    return Object.assign(held, { steer, throttle, brake, boost: !!boost, stabilise: !!stabilise });
  };
  if (deck.on) drive(game, stage);
  const gl = stage.renderer.getContext();
  return {
    over: () => ({ wrecked: "wrecked", finish: "finished", title: "left" })[game.phase],
    step: () => game.frame(1 / 60),
    where: () => [.5, .5],
    size: () => [gl.drawingBufferWidth, gl.drawingBufferHeight],
    grab([x, y, width, height]) {
      const bytes = new Uint8Array(width * height * 4);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.readPixels(x, y, width, height, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
      return bytes;
    },
    async begin({ from, guest, challenge, ghost }) {
      Object.assign(game, { startS: from, guest, challenge });
      stage.hero.replay = ghost ?? undefined;
      game.launch();
      stage.rig.panel = 0;
    },
  };
}

function drive(game, stage) {
  const step = 1000 / 60, slack = 4;
  let before, owed = 0;
  requestAnimationFrame(function frame(now) {
    requestAnimationFrame(frame);
    const gap = now - (before ?? now);
    before = now;
    owed = Math.min(owed + gap, 3 * step);
    for (; owed >= step - slack; owed -= step) game.frame(1 / 60);
    if (stage.manual !== null || game.paused || document.hidden) stage.quality.interrupt();
    else if (stage.quality.sample(gap)) dispatchEvent(new Event("resize"));
  });
}

const courier = () => {
  const code = `onconnect = ({ ports: [port] }) => port.onmessage = async ({ data: [url, bytes] }) => {
    const answer = await fetch(url, { method: "POST", body: bytes }).catch(error => ({ text: () => String(error) }));
    port.postMessage(answer.ok ? "" : await answer.text());
  };`;
  const { port } = new SharedWorker(URL.createObjectURL(new Blob([code], { type: "text/javascript" })));
  return bytes => new Promise((done, fail) => {
    port.onmessage = ({ data }) => data ? fail(new Error(data)) : done();
    port.postMessage([`${location.origin}/take/frame`, bytes]);
  });
};

function replay(game, deck) {
  const send = courier();
  return async ({ from = 0, to, crops }) => {
    const path = [];
    await game.begin(take.replay.start);
    deck.live = true;
    for (let i = 0; i < to; i++) {
      game.step();
      path.push(game.where());
      if (crops && i >= from) await send(game.grab(crops[i - from]));
      else if (i % 60 === 0) await sleep(0);
    }
    return { path, worst: deck.worst, checked: deck.checked, size: game.size() };
  };
}

const named = {
  "wirt-dash": ({ start: { track, section, gold } }) => `Track ${track}${section ? `, ${section === "trial" ? "Rush" : `section ${section}`}` : ""}${gold ? ", Gold Line" : ""}`,
  "nightline-90": ({ start: { challenge, ghost, guest } }) => challenge ? "Challenge" : ghost ? "Racing your best" : guest ? "Rival run" : "Quick run",
};
const help = {
  "wirt-dash": `<label><input type="checkbox" checked> Race the Gold Line</label>
    <p>It runs beside you on every full track. To race your own best instead, untick it and finish a track once. Settings, Race best must say Ghost.</p>`,
  "nightline-90": `<p>Hold <b>Shift</b> with the gas on to boost. That is <b>A</b> on a controller. The tank starts full, and passing close to traffic refills it.</p>
    <p>To race your ghost, finish one run, go back to the title and pick <b>Race your best</b>.</p>`,
};

function panel() {
  const host = document.createElement("div"), root = host.attachShadow({ mode: "open" });
  host.id = "take";
  root.innerHTML = `<style>
    :host { position: fixed; left: 37%; bottom: 12px; z-index: 2147483647; font: 13px/1.45 system-ui, sans-serif; color: #f4f3ef; user-select: none }
    details { max-width: 300px; background: #0b0c0eee; border-radius: 10px; opacity: .6 }
    details[open], details:hover { opacity: 1 }
    summary { padding: 8px 12px; cursor: pointer; list-style: none }
    summary i { display: inline-block; width: 8px; height: 8px; margin-right: 8px; border-radius: 50%; background: #ff4d4d }
    .off i { background: #777 }
    section { padding: 0 12px 12px }
    p { margin: 8px 0 0; color: #c9c8c3 }
    ul { margin: 10px 0 0; padding: 0; list-style: none; max-height: 40vh; overflow: auto }
    li { display: flex; gap: 10px; align-items: center; justify-content: space-between; padding: 4px 0 }
    button { font: inherit; color: #0b0c0e; background: #f4f3ef; border: 0; border-radius: 6px; padding: 4px 10px; cursor: pointer }
  </style><details><summary><i></i><span></span></summary><section>${help[take.game]}<ul></ul><p><button class="switch"></button></p></section></details>`;
  const find = name => root.querySelector(name);
  const show = () => {
    const count = deck.takes.length;
    find("details").className = deck.on ? "" : "off";
    find("summary span").textContent = `${deck.on ? "Recording your controls" : "Not recording"}${count ? ` · ${count} take${count > 1 ? "s" : ""}` : ""}`;
    find(".switch").textContent = deck.on ? "Stop recording" : "Start recording";
    find("ul").replaceChildren(...deck.takes.map(done => {
      const item = document.createElement("li"), name = document.createElement("span"), button = document.createElement("button");
      name.textContent = `${named[take.game](done)}, ${done.outcome}, ${((done.marks.at(-1)[0] + 1) / rate).toFixed(1)} s`;
      button.textContent = "Save";
      button.onclick = () => save(done);
      item.append(name, button);
      return item;
    }));
  };
  const deck = recorder(show);
  root.addEventListener("mousedown", event => event.preventDefault());
  find(".switch").onclick = () => {
    deck.end("stopped");
    deck.on = !deck.on;
    show();
  };
  const gold = find("input");
  if (gold) gold.onchange = () => (take.gold = gold.checked);
  take.gold = !!gold;
  document.body.append(host);
  show();
  return deck;
}

function save(done) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([JSON.stringify(done)], { type: "application/json" }));
  link.download = `${done.game}-${done.at.slice(0, 19).replace(/\D/g, "")}.take.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}

const deck = take.replay ? player(take.replay) : panel();
const game = await { "wirt-dash": wirtDash, "nightline-90": nightline }[take.game](deck);
if (take.replay) take.run = replay(game, deck);
else {
  take.deck = deck;
  setInterval(() => {
    const outcome = game.over();
    if (outcome) deck.end(outcome);
  }, 50);
}
