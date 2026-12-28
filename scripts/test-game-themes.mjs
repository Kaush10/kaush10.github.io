import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { register } from "node:module";
import { join } from "node:path";
import { afterEach, beforeEach, describe, it, mock } from "node:test";

register("./world/ts-loader.mjs", import.meta.url);
const { createGameThemes } = await import("../src/components/world/artifacts/game-themes.ts");
const { createKeySound } = await import("../src/components/world/artifacts/key-sound.ts");
const { default: games } = await import("../src/content/games.json");

/** Enough of WebAudio to count what sounds. Time moves only with `wait`. */
class FakeContext {
  static all = [];
  static state = "running";
  static unlocks = true;
  currentTime = 0;
  state = FakeContext.state;
  destination = {};
  sources = new Set();
  constructor() {
    FakeContext.all.push(this);
  }
  createGain() {
    return { gain: { value: 1, setValueAtTime() {}, setTargetAtTime() {} }, connect: (to) => to, disconnect() {} };
  }
  createBufferSource() {
    const node = {
      connect: (to) => to,
      disconnect() {},
      start: () => this.sources.add(node),
      stop: (at) => (node.end = at),
    };
    return node;
  }
  decodeAudioData = async (bytes) => ({ name: bytes });
  resume = async () => {
    if (this.state !== "suspended" || !FakeContext.unlocks) return;
    this.state = "running";
    this.onstatechange?.();
  };
  close = async () => {
    this.state = "closed";
  };
  pass(seconds) {
    this.currentTime += seconds;
    for (const node of this.sources) {
      if (!(node.end <= this.currentTime)) continue;
      this.sources.delete(node);
      node.onended();
    }
  }
}

const CLIPS = { DL: "/a.mp3", FN: "/b.mp3", ZZZ: "/c.mp3" };
const real = { AudioContext: globalThis.AudioContext, fetch: globalThis.fetch };
let themes;
let fetched;
/** What sounds and why. Where the pointer is has a test of its own. */
const now = (from = themes) => {
  const { selected, playing, muted } = from.state();
  return { selected, playing, muted };
};
const live = () => FakeContext.all.filter((context) => context.state !== "closed");
const sounding = () => live().flatMap(({ sources }) => [...sources]).filter(({ end }) => end === undefined).map(({ buffer }) => buffer.name);
const loads = async () => {
  for (let i = 0; i < 8; i++) await Promise.resolve();
};
/** Move the page clock and the audio clock together, and let fetches land. */
async function wait(ms) {
  for (let left = ms; left > 0; left -= 20) {
    mock.timers.tick(20);
    FakeContext.all.forEach((context) => context.pass(0.02));
    await loads();
  }
}
function activation(hasBeenActive) {
  Object.defineProperty(globalThis.navigator, "userActivation", { configurable: true, value: { hasBeenActive } });
}

beforeEach(() => {
  mock.timers.enable({ apis: ["setTimeout"] });
  Object.assign(FakeContext, { all: [], state: "running", unlocks: true });
  fetched = [];
  globalThis.AudioContext = FakeContext;
  globalThis.fetch = async (url) => (fetched.push(url), { ok: true, arrayBuffer: async () => url });
  activation(true);
  themes = createGameThemes(CLIPS);
});
afterEach(() => {
  themes.leave();
  mock.timers.reset();
  delete globalThis.navigator.userActivation;
  Object.assign(globalThis, real);
});

describe("game theme player", () => {
  it("only names clips that ship with the site", () => {
    for (const { title, audioSrc } of games) {
      if (!audioSrc) continue;
      assert.match(audioSrc, /^\/world\/audio\/[\w-]+\.mp3$/, title);
      assert(existsSync(join(import.meta.dirname, "../public", audioSrc)), `${title}: ${audioSrc} is missing`);
    }
  });

  it("fetches and plays a hovered theme after a short rest, and nothing for a sweep", async () => {
    for (const mark of ["DL", "FN", "ZZZ", null]) {
      themes.hover(mark);
      await wait(60);
    }
    await wait(200);
    assert.deepEqual([fetched, FakeContext.all.length], [[], 0]);
    themes.hover("FN");
    await wait(80);
    assert.equal(themes.state().playing, null);
    await wait(40);
    assert.equal(themes.state().playing, "FN");
    assert.deepEqual([sounding(), fetched], [["/b.mp3"], ["/b.mp3"]]);
  });

  it("crosses from one game to the next and falls silent when the pointer leaves", async () => {
    themes.hover("DL");
    await wait(200);
    themes.hover("ZZZ");
    await wait(120);
    assert.equal(live()[0].sources.size, 2, "the old theme is still fading");
    assert.deepEqual(sounding(), ["/c.mp3"]);
    themes.hover(null);
    await wait(1000);
    assert.equal(themes.state().playing, null);
    assert.equal(live()[0].sources.size, 0);
  });

  it("starts a selected theme at once and holds it while the pointer moves on", async () => {
    themes.select("DL");
    await loads();
    assert.deepEqual(now(), { selected: "DL", playing: "DL", muted: false });
    themes.hover("FN");
    await wait(300);
    assert.deepEqual(sounding(), ["/a.mp3"]);
    themes.select("ZZZ");
    await loads();
    assert.deepEqual(sounding(), ["/c.mp3"]);
  });

  it("does not restart a previewed theme when that game is then selected", async () => {
    themes.hover("FN");
    await wait(200);
    const [before] = live()[0].sources;
    themes.select("FN");
    await wait(1000);
    assert.deepEqual([...live()[0].sources], [before]);
  });

  it("says at once what the pointer is on, before any sound", () => {
    themes.hover("FN");
    assert.deepEqual([themes.state().pointed, themes.state().playing], ["FN", null]);
    themes.hover(null);
    assert.equal(themes.state().pointed, null);
  });

  it("plays on when saved clips arrive, unless its own file changed", async () => {
    themes.select("DL");
    await loads();
    themes.stock({ ...CLIPS, FN: "/new.mp3" });
    await wait(500);
    assert.deepEqual([sounding(), fetched], [["/a.mp3"], ["/a.mp3"]]);
    themes.stock({ ...CLIPS, DL: "/again.mp3" });
    await wait(500);
    assert.deepEqual(sounding(), ["/again.mp3"]);
    themes.stock({});
    await wait(500);
    assert.deepEqual([sounding(), now()], [[], { selected: "DL", playing: null, muted: false }]);
  });

  it("stops on a second press, even with the pointer still there", async () => {
    themes.hover("DL");
    await wait(200);
    themes.select("DL");
    themes.select("DL");
    themes.hover("DL");
    await wait(1000);
    assert.deepEqual(now(), { selected: null, playing: null, muted: false });
    assert.equal(live()[0].sources.size, 0);
  });

  it("mutes without letting go of the case, and picks up again", async () => {
    themes.select("ZZZ");
    await loads();
    themes.mute(true);
    assert.deepEqual(now(), { selected: "ZZZ", playing: null, muted: true });
    themes.select("FN");
    themes.unlock();
    await wait(1000);
    assert.equal(live()[0].sources.size, 0);
    themes.mute(false);
    await loads();
    assert.equal(themes.state().playing, "FN");
  });

  it("gives the audio device back when the visitor leaves, and starts afresh", async () => {
    themes.select("DL");
    await loads();
    themes.leave();
    assert.deepEqual(now(), { selected: null, playing: null, muted: false });
    await wait(600);
    assert.equal(live().length, 0);
    assert.equal(FakeContext.all[0].sources.size, 0);
    themes.hover("DL");
    await wait(200);
    assert.equal(themes.state().playing, "DL");
    assert.deepEqual(fetched, ["/a.mp3"], "a clip is fetched once");
  });

  it("drops a hover or a load that is still pending when the visitor leaves", async () => {
    themes.hover("DL");
    themes.leave();
    await wait(300);
    assert.deepEqual(fetched, []);
    themes.select("FN");
    themes.leave();
    await wait(300);
    assert.equal(FakeContext.all[0].sources.size, 0);
  });

  it("tells listeners only about real changes", () => {
    let calls = 0;
    const off = themes.subscribe(() => calls++);
    themes.hover(null);
    themes.mute(false);
    themes.leave();
    assert.equal(calls, 0);
    themes.select("DL");
    assert(calls > 0);
    off();
    calls = 0;
    themes.select("FN");
    assert.equal(calls, 0);
  });
});

describe("game themes when audio is not available", () => {
  it("retries a failed preview when the same case is selected", async () => {
    const fetch = globalThis.fetch;
    globalThis.fetch = async () => ({ ok: false });
    themes.hover("DL");
    await wait(200);
    globalThis.fetch = fetch;
    themes.select("DL");
    await loads();
    assert.deepEqual(sounding(), ["/a.mp3"]);
  });

  it("releases failed audio graphs and recovers from a rejected start", async () => {
    globalThis.AudioContext = class extends FakeContext {
      createGain() { throw new Error("gain unavailable"); }
      createDynamicsCompressor() { throw new Error("compressor unavailable"); }
    };
    createKeySound().strike({});
    createGameThemes(CLIPS).unlock();
    assert.equal(FakeContext.all.length, 2);
    assert.deepEqual(live(), []);
    globalThis.AudioContext = class extends FakeContext {
      createBufferSource() { return { ...super.createBufferSource(), start() { throw new Error("start refused"); } }; }
    };
    themes.select("DL");
    await loads();
    assert.equal(themes.state().playing, null);
    assert.deepEqual(live(), []);
    globalThis.AudioContext = FakeContext;
    themes.unlock();
    await loads();
    assert.deepEqual(sounding(), ["/a.mp3"]);
  });

  it("does not queue a preview in a blocked context or revive it on resume", async () => {
    globalThis.AudioContext = class extends FakeContext {
      state = "suspended";
      resume = async () => { throw new Error("blocked"); };
    };
    themes.select("DL");
    await loads();
    assert.equal(FakeContext.all[0].sources.size, 0);
    assert.deepEqual(live(), []);
    globalThis.AudioContext = FakeContext;
    themes.unlock();
    await loads();
    assert.deepEqual(sounding(), ["/a.mp3"]);
  });

  it("aborts replaced clips, ignores late decodes and clears pending fades on teardown", async () => {
    const decoded = Promise.withResolvers();
    let pending;
    globalThis.AudioContext = class extends FakeContext {
      decodeAudioData = async (name) => name === "/a.mp3" ? decoded.promise : { name };
    };
    globalThis.fetch = async (url, { signal }) => {
      pending ??= signal;
      return { ok: true, arrayBuffer: async () => url };
    };
    themes.select("DL");
    await loads();
    themes.stock({ DL: "/new.mp3" });
    assert.equal(pending.aborted, true);
    decoded.resolve({ name: "obsolete" });
    await loads();
    assert.deepEqual(sounding(), ["/new.mp3"]);
    themes.leave();
    themes.dispose();
    assert.deepEqual(live(), []);
  });

  it("keeps a silent game selected but releases a removed game for the next preview", async () => {
    themes.select("DL");
    themes.stock({ FN: "/b.mp3" }, ["DL", "FN"]);
    assert.equal(themes.state().selected, "DL");
    themes.stock({ FN: "/b.mp3" }, ["FN"]);
    themes.hover("FN");
    await wait(200);
    assert.deepEqual(sounding(), ["/b.mp3"]);
  });

  it("fetches and opens nothing before the first gesture, then plays what is under the pointer", async () => {
    activation(false);
    themes.hover("DL");
    await wait(300);
    assert.deepEqual([fetched, FakeContext.all.length], [[], 0]);
    activation(true);
    themes.unlock();
    await loads();
    assert.equal(themes.state().playing, "DL");
  });

  it("does not claim to play while the context is suspended", async () => {
    Object.assign(FakeContext, { state: "suspended", unlocks: false });
    themes.hover("FN");
    await wait(300);
    assert.equal(themes.state().playing, null);
    FakeContext.unlocks = true;
    themes.unlock();
    await loads();
    assert.equal(themes.state().playing, "FN");
  });

  it("still selects without WebAudio, or when it refuses to open", async () => {
    for (const missing of [undefined, class { constructor() { throw new Error("no device"); } }]) {
      globalThis.AudioContext = missing;
      const quiet = createGameThemes(CLIPS);
      quiet.unlock();
      quiet.hover("DL");
      await wait(300);
      quiet.select("ZZZ");
      assert.deepEqual(now(quiet), { selected: "ZZZ", playing: null, muted: false });
      quiet.leave();
    }
  });

  it("stays silent when a clip cannot be loaded, and tries again next time", async () => {
    globalThis.fetch = async (url) => (fetched.push(url), { ok: false, status: 404 });
    themes.select("DL");
    await loads();
    assert.deepEqual(now(), { selected: "DL", playing: null, muted: false });
    themes.select("DL");
    themes.select("DL");
    await loads();
    assert.equal(fetched.length, 2);
  });

  it("opens no audio on a shelf without clips, and still pulls cases out", async () => {
    const silent = createGameThemes({});
    silent.unlock();
    silent.select("DL");
    await loads();
    assert.deepEqual(now(silent), { selected: "DL", playing: null, muted: false });
    assert.equal(FakeContext.all.length, 0);
  });
});
