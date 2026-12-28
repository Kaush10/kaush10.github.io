// The horizon's scroll, replayed frame by frame without a browser. Every
// stream also runs on an uneven clock, so a slow machine can't change where it lands.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import ts from "typescript";

const source = readFileSync(new URL("../src/components/horizon/act-engine.ts", import.meta.url), "utf8");
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 },
});
const { ActEngine } = await import(`data:text/javascript,${encodeURIComponent(outputText)}`);

const LENGTH = 1350;
const QUIET_MS = 90;
const CLOCKS = {
  steady: () => 16,
  uneven: (i) => [7, 31, 12, 48, 16, 9, 22][i % 7],
  bunched: (i) => [1, 32, 1, 1, 46][i % 5],
};

// An act has been shown if the picture stayed this near it for this long.
const SHOWN_FRAMES = 12;
const shown = (path, act) => path.filter((at) => Math.abs(at - act) < 0.1).length;

// One wheel delta per frame. Zero is a frame with no event.
const flick = [2, 8, 20, 45, 65, 54, 42, 36, 33, 28, 25, 18, 13, 9, 6, 5, 4, 3, 2, 2];
const light = [1, 2, 4, 6, 8, 9, 10, 11, 10, 9, 7, 5, 4, 3, 2, 1];
const hard = [4, 20, 60, 110, 160, 190, 180, 165, 150, 136, 122, 110, 98, 88, 79, 70, 62, 55, 48, 42, 37, 32, 28, 24, 20, 17, 14, 11, 9, 7, 5, 4, 3, 2, 1, 1];
const pause = (ms) => Array(Math.ceil(ms / 16)).fill(0);
const up = (deltas) => deltas.map((d) => -d);

function visitor(act, clock) {
  const engine = new ActEngine(LENGTH, act * LENGTH);
  let time = 0;
  let lastEvent = -Infinity;
  let gesture = false;
  const path = [engine.at];
  return {
    engine,
    path,
    replay(deltas) {
      deltas.forEach((delta, i) => {
        const elapsed = clock(i);
        time += elapsed;
        if (delta) {
          engine.wheel(delta, time);
          gesture = true;
          lastEvent = time;
        } else if (gesture && time - lastEvent >= QUIET_MS) {
          gesture = false;
          engine.rest();
        }
        // As the page does, a slow frame is caught up over the next few.
        engine.step(Math.min(1 / 30, elapsed / 1000));
        path.push(engine.at);
      });
      return this;
    },
  };
}

const journeys = [
  ["one mouse notch", 0, [100], 1],
  ["four quick notches", 0, [100, 0, 0, 100, 0, 0, 100, 0, 0, 100], 1],
  ["a slow roll of notches", 0, [100, ...pause(150), 100, ...pause(150), 100], 1],
  ["a flick", 0, flick, 1],
  ["a light flick", 1, light, 2],
  ["a hard flick, which keeps to one act", 0, hard, 1],
  ["a flick up", 2, up(flick), 1],
  ["a long momentum tail", 0, [...flick, ...Array(40).fill(1)], 1],
  ["a second flick after the first lands", 0, [...flick, ...pause(900), ...flick], 2],
  ["a second flick while the first is still landing", 0, [...flick, ...pause(150), ...flick], 2],
  ["a second flick on top of the first one's momentum", 0, [...flick, ...Array(9).fill(2), ...flick], 2],
  ["leaning on the pad after a flick", 0, [...flick, ...Array(18).fill(4), 9, 12, 10, 9, 7, 6, 4, 2, 1], 1],
  ["a bump while still on the way", 0, [...flick, 9, 13, 18, 13, 9, 5, 3, 1], 1],
  ["a stray tick back at lift-off", 0, [...flick, -1, 2, 1, -1, 1], 1],
  ["a change of mind", 0, [...flick, ...up(flick)], 0],
  ["a nudge", 1, [4, 8, 10, 4], 1],
  ["a slow drag that stops short", 0, Array(60).fill(3), 1],
  ["pushing on at the end", 2, flick, 2],
];

for (const [name, from, deltas, to] of journeys) {
  test(`${name} lands on act ${to + 1}`, () => {
    for (const [clock, tick] of Object.entries(CLOCKS)) {
      const { engine } = visitor(from, tick).replay([...deltas, ...pause(2500)]);
      assert.equal(engine.at, to, clock);
    }
  });
}

test("a flick never stalls, backs up or overshoots on its way", () => {
  const { path } = visitor(0, CLOCKS.steady).replay([...flick, ...pause(2500)]);
  const steps = path.slice(1).map((at, i) => at - path[i]);
  assert.ok(steps.every((step) => step > -1e-6), "backed up");
  assert.ok(Math.max(...path) < 1.001, "overshot");
  const moving = steps.slice(6, path.findIndex((at) => at > 0.95));
  assert.ok(Math.min(...moving) > 0.004, `stalled at ${Math.min(...moving)} acts a frame`);
});

test("a flick never runs past the act it lands on, however hard", () => {
  for (const force of [0.5, 1, 1.5, 2, 3]) {
    for (const [clock, tick] of Object.entries(CLOCKS)) {
      const { path } = visitor(0, tick).replay([...hard.map((d) => d * force), ...pause(2500)]);
      const landed = path.at(-1);
      assert.ok(landed === 1 || landed === 2, `${force} times as hard, ${clock}: stopped at ${landed}`);
      assert.ok(Math.max(...path) < landed + 0.001, `${force} times as hard, ${clock}: reached ${Math.max(...path)}`);
    }
  }
});

test("a slow drag follows the scroll, at most a tenth of a second behind", () => {
  const { engine } = visitor(1, CLOCKS.steady).replay(Array(60).fill(4));
  const behind = 1 + 240 / LENGTH - engine.at;
  const speed = 4 / 16 / LENGTH; // acts per ms
  assert.ok(behind >= 0 && behind <= 105 * speed, `${behind / speed}ms behind`);
});

test("a turn mid-flight goes back from where the picture is", () => {
  const { path } = visitor(0, CLOCKS.steady).replay([...flick, ...up(flick), ...pause(2500)]);
  const jumps = path.slice(1).map((at, i) => Math.abs(at - path[i]));
  assert.ok(Math.max(...jumps) < 0.09, `jumped ${Math.max(...jumps)} acts in a frame`);
});

// A finger: how far it drags the page, a frame a move. It lifts with the last
// move unless it stops first, for some ms.
const PHONE = 844;
const swipes = [
  ["a short quick swipe", 0, [-50, -60, -50, -45], 1],
  ["a swipe from act 2", 1, [-60, -60, -60, -60], 2],
  ["a hard swipe down the page, which keeps to one act", 0, [-90, -160, -200, -240, -120], 1],
  ["a hard swipe back up, which keeps to one act", 2, [90, 160, 200, 240, 120], 1],
  ["a slow drag most of the way", 0, Array(100).fill(-7), 1],
  ["a swipe back", 2, [60, 70, 60], 1],
  ["a swipe taken back before letting go", 0, [-80, -80, -80, 60, 60], 0],
  ["a swipe taken back to act 2", 1, [-80, -80, -80, 60, 60], 1],
  ["a swipe taken back and on past where it began", 1, [-80, -80, 100, 100, 100], 0],
  ["a tap that slips", 1, [-8, 4], 1],
  ["a light flick", 0, [-5, -9, -12], 1],
  ["a light flick back", 1, [5, 9, 12], 0],
  ["a slow drag that stops short", 1, Array(20).fill(-1), 1],
  ["a short drag held still before it lifts", 1, [-5, -9, -12], 1, 200],
  ["a flick back after a short drag on", 0, [-10, -10, 8, 8], 0],
  ["pushing on at the end", 2, [-90, -120, -120], 2],
];
for (const [name, from, drag, to, stopped = 0] of swipes) {
  test(`${name} lands on act ${to + 1}`, () => {
    for (const [clock, tick] of Object.entries(CLOCKS)) {
      const engine = new ActEngine(PHONE, from * PHONE);
      let time = 1000;
      engine.hold(time);
      drag.forEach((by, i) => {
        time += Math.min(tick(i), 40);
        engine.drag(-by, time);
        engine.step(1 / 60);
      });
      engine.release(time + stopped);
      assert.equal(engine.scroll, to * PHONE, clock);
      while (engine.step(1 / 60));
      assert.equal(engine.at, to, clock);
    }
  });
}

test("a second swipe before the first has landed goes on to the next act, from where the picture is", () => {
  const engine = new ActEngine(PHONE, 0);
  const swipe = (px) => {
    const before = engine.at;
    engine.hold(0);
    assert.equal(engine.goal, before, "the picture jumped to the finger");
    engine.drag(px, 100);
    engine.step(1 / 60);
    engine.release(100);
  };
  swipe(200);
  assert.equal(engine.scroll, PHONE);
  engine.step(1 / 60);
  assert.ok(engine.at < 0.5);
  swipe(700);
  assert.ok(engine.at < 1.001, "the finger dragged the picture past an act it hadn't shown");
  const path = [engine.at];
  while (engine.step(1 / 60)) path.push(engine.at);
  assert.equal(engine.at, 2);
  assert.equal(engine.scroll, 2 * PHONE);
  assert.ok(shown(path, 1) >= SHOWN_FRAMES, `act 2 showed for ${shown(path, 1)} frames`);
});

test("swipes on and back in quick turn each count once, however far the picture is behind", () => {
  // How many frames each move of a swipe gets, on and back.
  for (const frames of [[1, 1], [0, 2], [2, 0]]) {
    for (const wait of [1, 2, 4, 8, 16, 40]) {
      const engine = new ActEngine(PHONE, PHONE);
      const run = (count) => { for (let i = 0; i < count; i++) engine.step(1 / 60); };
      for (let i = 0; i < 10; i++) {
        engine.hold(0);
        for (const px of [200, 300]) {
          engine.drag(i % 2 ? -px : px, 100);
          run(frames[i % 2]);
        }
        engine.release(100);
        run(wait);
      }
      run(300);
      assert.equal(engine.at, 1, `${frames} frames a move, ${wait} between swipes`);
    }
  }
});

// However hard, long or often someone pushes, no act goes by unseen and none is lost.
const slam = hard.map((d) => d * 3);
const spin = (notches, px) => Array(notches).fill(px);
const storms = [
  ["a slam three times as hard", 0, slam, 1],
  ["a slam back up", 2, up(slam), 1],
  ["two slams back to back", 0, [...slam, ...slam], 2],
  ["two slams back up", 2, up([...slam, ...slam]), 0],
  ["six bursts, a breath apart", 0, Array(6).fill([...spin(6, 200), ...pause(130)]).flat(), 2],
  ["a wheel left spinning", 0, spin(120, 120), 2],
  ["a wheel left spinning back", 2, spin(120, -120), 0],
  ["a slam, then a slam back", 0, [...slam, ...up(slam)], 0],
  ["a slam against the end, then a flick back", 2, [...slam, ...up(flick)], 1],
  ["a slam against the end, then a few notches back", 2, [...slam, 0, 0, ...spin(8, -120)], 1],
];
for (const [name, from, deltas, to] of storms) {
  test(`${name} shows every act on its way to act ${to + 1}`, () => {
    for (const [clock, tick] of Object.entries(CLOCKS)) {
      const { engine, path } = visitor(from, tick).replay([...deltas, ...pause(3000)]);
      assert.equal(engine.at, to, clock);
      const jumps = path.slice(1).map((at, i) => Math.abs(at - path[i]));
      assert.ok(Math.max(...jumps) < 0.2, `${clock}: jumped ${Math.max(...jumps)} acts in a frame`);
      if (Math.abs(to - from) === 2) assert.ok(shown(path, 1) >= SHOWN_FRAMES, `${clock}: act 2 showed for ${shown(path, 1)} frames`);
    }
  });
}

test("no flurry of pushes and turns leaves the picture between two acts, or out of reach", () => {
  for (let seed = 1; seed <= 60; seed++) {
    let n = seed;
    const random = () => (n = (n * 16807) % 2147483647) / 2147483647;
    const storm = Array.from({ length: 200 }, () => (random() < 0.3 ? 0 : Math.round((random() - 0.5) * 900)));
    const { engine } = visitor(seed % 3, CLOCKS.uneven).replay([...storm, ...pause(3000)]);
    assert.ok([0, 1, 2].includes(engine.at), `storm ${seed} left it at ${engine.at}`);
    const back = engine.at > 0 ? -1 : 1;
    engine.wheel(back * 100, 1e6);
    engine.rest();
    while (engine.step(1 / 60));
    assert.equal(engine.scroll, engine.at * LENGTH);
    assert.ok([0, 1, 2].includes(engine.at));
    assert.ok(engine.at === engine.landing, `storm ${seed} no longer answers`);
  }
});

test("nothing the browser scrolls can move the picture out from under a finger", () => {
  const engine = new ActEngine(PHONE, 0);
  engine.hold(0);
  engine.drag(100, 16);
  engine.scrolled(700);
  assert.equal(engine.goal, 100 / PHONE);
  engine.release(400);
  assert.equal(engine.landing, 1);
});

for (const shift of [-90, -40, 40, 90]) {
  test(`a toolbar shifting the page by ${shift}px leaves every act where it was`, () => {
    for (const act of [0, 1, 2]) {
      const engine = new ActEngine(PHONE, 0);
      engine.goTo(act);
      while (engine.step(1 / 60));
      engine.scrolled(Math.min(2 * PHONE, Math.max(0, act * PHONE + shift)));
      engine.rest();
      assert.equal(engine.scroll, act * PHONE);
    }
  });
}

test("the picture keeps within a fortieth of a second of a finger", () => {
  const engine = new ActEngine(PHONE, 0);
  engine.hold(0);
  for (let i = 1; i <= 40; i++) {
    engine.drag(8, i * 16);
    engine.step(0.016);
  }
  const behind = (320 - engine.at * PHONE) / 8 * 16;
  assert.ok(behind >= 0 && behind <= 25, `${behind}ms behind`);
});

// The rail: the finger puts the picture anywhere, and letting go finds the nearest act.
for (const [place, to] of [[0.1, 0], [0.45, 0], [0.55, 1], [0.7, 1], [1.44, 1], [1.6, 2], [2.4, 2], [-0.3, 0]]) {
  test(`let go of the pill at ${place}, it springs into act ${to + 1}`, () => {
    for (const from of [0, 1, 2]) {
      const engine = new ActEngine(LENGTH, from * LENGTH);
      engine.hold(0);
      engine.scrub(place);
      while (engine.step(1 / 60));
      const held = Math.min(2, Math.max(0, place));
      assert.equal(engine.at, held);
      engine.letGo();
      assert.equal(engine.scroll, to * LENGTH);
      let past = 0;
      while (engine.step(1 / 60)) past = Math.max(past, (engine.at - to) * Math.sign(to - held));
      assert.equal(engine.at, to);
      const reach = Math.abs(to - held);
      if (reach) assert.ok(past > 0.05 * reach && past < 0.2 * reach, `bounced ${past} past, from ${reach} away`);
    }
  });
}

test("a cancelled drag comes straight back without carrying momentum into the next act", () => {
  const engine = new ActEngine(390, 0);
  engine.hold(0);
  engine.drag(300, 16);
  engine.step(1 / 60);
  const released = engine.at;
  engine.release(17, true);
  while (engine.step(1 / 60)) assert.ok(engine.at <= released);
  assert.equal(engine.at, 0);
});

test("a fast rail release at Act 2 never exposes Act 3", () => {
  const engine = new ActEngine(LENGTH, 0);
  engine.hold(0);
  for (let i = 1; i <= 4; i++) {
    engine.scrub(i / 4);
    engine.step(1 / 60);
  }
  engine.letGo();
  while (engine.step(1 / 60)) assert.ok(engine.at / 2 < 0.66);
  assert.equal(engine.at, 1);
});

test("a scrollbar drag stays where it is left", () => {
  const engine = new ActEngine(LENGTH, 0);
  engine.scrolled(0.3 * LENGTH);
  while (engine.step(1 / 60));
  assert.equal(engine.at, 0.3);
});

for (const [px, to] of [[190, 1], [600, 1], [844, 1], [1000, 1], [1500, 2], [8, 0]]) {
  test(`a scroll to ${px}px before the page woke up lands on act ${to + 1}`, () => {
    const engine = new ActEngine(844, px);
    engine.rest();
    assert.equal(engine.scroll, to * 844);
  });
}

test("a resize keeps the place", () => {
  const engine = new ActEngine(LENGTH, LENGTH);
  engine.resize(600);
  assert.equal(engine.scroll, 600);
  assert.equal(engine.step(1 / 60), false);
});

test("two quick key presses go two acts", () => {
  const engine = new ActEngine(LENGTH, 0);
  engine.goBy(1);
  engine.step(1 / 60);
  engine.goBy(1);
  assert.equal(engine.scroll, 2 * LENGTH);
});
