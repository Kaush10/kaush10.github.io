import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { register } from "node:module";
import { resolve } from "node:path";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PerspectiveCamera, Vector3 } from "three";

register("./world/ts-loader.mjs", import.meta.url);
const src = resolve(import.meta.dirname, "../src");

const { PollError, createTimeoutSignal, nextDeck, parseRetryAfterMs, parseTrackPayload, restingDeck, sleeve } =
  await import("../src/components/world/music.ts");
const { STOPS, artifacts, hud, page, plaque, stopFromHash, stopLabel } = await import("../src/components/world/plaques.ts");
const { frame, shotFor, spring, stand } = await import("../src/components/world/shots.ts");
const { clearance, onWall, wallYaw } = await import("../src/components/world/room.ts");
const { mount, pointerToNdc } = await import("../src/components/world/stage.ts");
const { World, coverFor, routeKey, wheelSteps } = await import("../src/components/world/World.tsx");
const { MOODS, moodLabel, parseMood, recallMood, rememberMood } = await import("../src/components/world/mood.ts");
const { SOURCES, blend, darkness, glide, lights } = await import("../src/components/world/lighting.ts");
const { BEST, TIERS, nextQuality, pixelRatio } = await import("../src/components/world/quality.ts");
const { arrange, clipsOf, plainText, previewDiscs, topThree } = await import("../src/components/world/catalog.ts");
const { armAngle } = await import("../src/components/world/artifacts/music.ts");
const { default: games } = await import("../src/content/games.json");

function sleep(ms) {
  return new Promise((done) => setTimeout(done, ms));
}

describe("world music helpers", () => {
  it("times out without AbortSignal.any or AbortSignal.timeout while leaving parent unaborted", async () => {
    const anyDesc = Object.getOwnPropertyDescriptor(AbortSignal, "any");
    const timeoutDesc = Object.getOwnPropertyDescriptor(AbortSignal, "timeout");
    Object.defineProperty(AbortSignal, "any", { value: undefined, configurable: true, writable: true });
    Object.defineProperty(AbortSignal, "timeout", { value: undefined, configurable: true, writable: true });

    try {
      const parent = new AbortController();
      const { signal, cleanup } = createTimeoutSignal(parent.signal, 25);
      assert.equal(signal.aborted, false);
      await sleep(60);
      assert.equal(signal.aborted, true);
      assert.equal(parent.signal.aborted, false);
      assert.ok(signal.reason instanceof Error);
      cleanup();
    } finally {
      if (anyDesc) Object.defineProperty(AbortSignal, "any", anyDesc);
      if (timeoutDesc) Object.defineProperty(AbortSignal, "timeout", timeoutDesc);
    }
  });

  it("propagates parent abort immediately and handles already-aborted parent", () => {
    const parent = new AbortController();
    const { signal, cleanup } = createTimeoutSignal(parent.signal, 10_000);
    assert.equal(signal.aborted, false);
    parent.abort("unmounted");
    assert.equal(signal.aborted, true);
    assert.equal(signal.reason, "unmounted");
    cleanup();

    const preAborted = new AbortController();
    preAborted.abort("already-stopped");
    const immediate = createTimeoutSignal(preAborted.signal, 10_000);
    assert.equal(immediate.signal.aborted, true);
    assert.equal(immediate.signal.reason, "already-stopped");
    immediate.cleanup();
  });

  it("cancels timeout and detaches parent listener on cleanup", async () => {
    const parent = new AbortController();
    const { signal, cleanup } = createTimeoutSignal(parent.signal, 25);
    cleanup();
    cleanup();
    await sleep(55);
    assert.equal(signal.aborted, false);
    parent.abort("late-parent-abort");
    assert.equal(signal.aborted, false);
  });

  it("parses Retry-After numeric seconds and HTTP-dates with bounds", () => {
    const now = Date.UTC(2026, 5, 1, 12, 0, 0);
    assert.equal(parseRetryAfterMs(null, now), null);
    assert.equal(parseRetryAfterMs("", now), null);
    assert.equal(parseRetryAfterMs("   ", now), null);
    assert.equal(parseRetryAfterMs("-5", now), null);
    assert.equal(parseRetryAfterMs("invalid-date", now), null);

    assert.equal(parseRetryAfterMs("0", now), 1_000);
    assert.equal(parseRetryAfterMs("0.2", now), 1_000);
    assert.equal(parseRetryAfterMs("12", now), 12_000);
    assert.equal(parseRetryAfterMs("12.3", now), 12_300);
    assert.equal(parseRetryAfterMs("900", now), 300_000);

    const future45s = new Date(now + 45_000).toUTCString();
    assert.equal(parseRetryAfterMs(future45s, now), 45_000);

    const past = new Date(now - 10_000).toUTCString();
    assert.equal(parseRetryAfterMs(past, now), 1_000);

    const farFuture = new Date(now + 900_000).toUTCString();
    assert.equal(parseRetryAfterMs(farFuture, now), 300_000);
  });

  it("parses valid tracks including empty album and idle payloads", () => {
    assert.equal(parseTrackPayload({ source: "idle", isPlaying: false }), null);

    const live = parseTrackPayload({
      isPlaying: true,
      title: "Midnight Walk",
      artist: "Lamp",
      album: "For Lovers",
      trackUrl: "https://open.spotify.com/track/abc123",
      albumArtUrl: "https://i.scdn.co/image/cover123",
    });
    assert.deepEqual(live, {
      state: "playing",
      title: "Midnight Walk",
      artist: "Lamp",
      album: "For Lovers",
      url: "https://open.spotify.com/track/abc123",
      art: "https://i.scdn.co/image/cover123",
    });

    const emptyAlbum = parseTrackPayload({
      isPlaying: false,
      title: "Single Release",
      artist: "Lamp",
      album: "",
      trackUrl: "https://open.spotify.com/track/single1",
      albumArtUrl: "https://evil.example/art.jpg",
    });
    assert.deepEqual(emptyAlbum, {
      state: "recent",
      title: "Single Release",
      artist: "Lamp",
      album: "",
      url: "https://open.spotify.com/track/single1",
      art: sleeve,
    });
  });

  it("rejects malformed payloads and untrusted track URLs", () => {
    const invalidPayloads = [
      { isPlaying: true, title: "Rain", artist: "Artist", album: "", trackUrl: "https://open.spotify.com/playlist/abc" },
      null,
      undefined,
      "not-an-object",
      {},
      {
        isPlaying: "yes",
        title: "Track",
        artist: "Artist",
        album: "",
        trackUrl: "https://open.spotify.com/track/1",
      },
      {
        isPlaying: true,
        title: "",
        artist: "Artist",
        album: "",
        trackUrl: "https://open.spotify.com/track/1",
      },
      {
        isPlaying: true,
        title: "   ",
        artist: "Artist",
        album: "",
        trackUrl: "https://open.spotify.com/track/1",
      },
      {
        isPlaying: true,
        title: "Track",
        artist: "",
        album: "",
        trackUrl: "https://open.spotify.com/track/1",
      },
      {
        isPlaying: true,
        title: "Track",
        artist: "Artist",
        album: null,
        trackUrl: "https://open.spotify.com/track/1",
      },
      {
        isPlaying: true,
        title: "Track",
        artist: "Artist",
        album: "",
        trackUrl: "http://open.spotify.com/track/1",
      },
      {
        isPlaying: true,
        title: "Track",
        artist: "Artist",
        album: "",
        trackUrl: "https://open.spotify.com.evil.example/track/1",
      },
      {
        isPlaying: true,
        title: "Track",
        artist: "Artist",
        album: "",
        trackUrl: "https://open.spotify.com@evil.example/track/1",
      },
      {
        isPlaying: true,
        title: "Track",
        artist: "Artist",
        album: "",
        trackUrl: "javascript:alert(1)",
      },
    ];

    for (const payload of invalidPayloads) {
      assert.throws(() => parseTrackPayload(payload), PollError);
    }

    const untrustedArt = parseTrackPayload({
      isPlaying: true,
      title: "Track",
      artist: "Artist",
      album: "",
      trackUrl: "https://open.spotify.com/track/1",
      albumArtUrl: "https://i.scdn.co.evil.example/image/1",
    });
    assert.equal(untrustedArt?.art, sleeve);
  });
});

describe("world record", () => {
  const track = (state, title = "Track") => ({ ...restingDeck.track, state, title });
  const after = (...events) => events.reduce(nextDeck, restingDeck);

  it("rests with the words from the plaque, and names spotify only when the build has a feed", async () => {
    const { fallbackTitle, fallbackArtist } = artifacts.music.states;
    const rest = (artist) => ({
      track: { state: "idle", title: fallbackTitle, artist, album: "", art: sleeve, url: "" },
      spinning: false,
    });
    assert.deepEqual(restingDeck, rest(""));
    process.env.NEXT_PUBLIC_SPOTIFY_API_URL = "https://feed.test/";
    try {
      const fed = await import("../src/components/world/music.ts?feed");
      assert.deepEqual(fed.restingDeck, rest(fallbackArtist));
    } finally {
      delete process.env.NEXT_PUBLIC_SPOTIFY_API_URL;
    }
  });

  it("spins while the feed plays and rests when it stops", () => {
    assert.equal(after(track("playing")).spinning, true);
    assert.equal(after(track("recent")).spinning, false);
    assert.equal(after(track("playing"), track("recent")).spinning, false);
    assert.equal(after(track("playing"), track("idle")).spinning, false);
  });

  it("has a label on the plaque for every state", () => {
    for (const state of ["playing", "recent", "idle"]) assert(artifacts.music.states[state], state);
  });
});

/** The header, plaque and rail as laid out in world.css, in CSS pixels. */
const layouts = [
  { size: { width: 1440, height: 900 }, cover: { top: 64, right: 380, bottom: 74 } },
  { size: { width: 390, height: 844 }, cover: { top: 56, right: 0, bottom: 390 } },
  { size: { width: 844, height: 390 }, cover: { top: 52, right: 312, bottom: 52 } },
];

/** The stage's camera for a shot, as a function from a point to CSS pixels. */
function lens(shot, size, cover) {
  const { fov, distance, shiftX, shiftY } = frame(shot, size, cover);
  const target = new Vector3(...shot.target);
  const camera = new PerspectiveCamera(fov, size.width / size.height, 0.05, 14);
  camera.position.setFromSphericalCoords(distance, Math.PI / 2 - shot.pitch, shot.yaw).add(target);
  camera.lookAt(target);
  camera.setViewOffset(size.width, size.height, shiftX, shiftY, size.width, size.height);
  camera.updateMatrixWorld();
  const project = (point) => {
    const { x, y } = point.project(camera);
    return { x: ((x + 1) / 2) * size.width, y: ((1 - y) / 2) * size.height };
  };
  return { camera, target, project };
}

/** Every place the camera stands: the stops, and the library shelf up close. */
const VIEWS = [...STOPS.map((stop) => [stop, false]), ["games", true]];

describe("world framing", () => {
  for (const { size, cover } of layouts) {
    it(`keeps every shot clear of the interface at ${size.width}x${size.height}`, () => {
      for (const [stop, near] of VIEWS) {
        const shot = shotFor(stop, size, near);
        const used = stop === "overview" ? { ...cover, right: 0, bottom: 74 } : cover;
        const { camera, target, project } = lens(shot, size, used);
        for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
          const corner = new Vector3((sx * shot.width) / 2, (sy * shot.height) / 2, 0);
          const { x, y } = project(corner.applyQuaternion(camera.quaternion).add(target));
          assert(x >= -0.5 && x <= size.width - used.right + 0.5, `${stop} x ${x}`);
          assert(y >= used.top - 0.5 && y <= size.height - used.bottom + 0.5, `${stop} y ${y}`);
        }
      }
    });
  }

  it("steps up to the library, and to nothing else", () => {
    for (const { size } of layouts) {
      const [wide, near] = [shotFor("games", size), shotFor("games", size, true)];
      assert(near.width < wide.width * 0.6 && near.height < wide.height * 0.6, "the shelf is closer than the wall");
      assert.equal(shotFor("music", size, true), shotFor("music", size));
    }
  });

  it("moves the centre by half of what is covered", () => {
    const size = { width: 1440, height: 900 };
    const centre = (cover) => {
      const { target, project } = lens(shotFor("music", size), size, cover);
      return project(target);
    };
    const near = (actual, expected) => assert(Math.abs(actual - expected) < 1e-6, `${actual} is not ${expected}`);
    near(centre({ top: 0, right: 0, bottom: 0 }).x, 720);
    near(centre({ top: 0, right: 380, bottom: 0 }).x, 720 - 190);
    near(centre({ top: 60, right: 0, bottom: 90 }).y, 450 - 15);
  });

  it("measures a side plaque as width and a sheet as height", () => {
    const box = (left, top, width, height) => ({ left, top, width, height, right: left + width, bottom: top + height });
    const desktop = [box(0, 0, 1440, 900), box(0, 0, 1440, 64), box(258, 826, 924, 50)];
    assert.deepEqual(coverFor(...desktop, box(1060, 445, 340, 0)), { top: 64, right: 0, bottom: 74 });
    assert.deepEqual(coverFor(...desktop, box(1060, 200, 340, 500)), { top: 64, right: 380, bottom: 74 });
    const phone = [box(0, 0, 390, 844), box(0, 0, 390, 56), box(12, 782, 366, 50)];
    assert.deepEqual(coverFor(...phone, box(12, 774, 366, 0)), { top: 56, right: 0, bottom: 62 });
    assert.deepEqual(coverFor(...phone, box(12, 474, 366, 300)), { top: 56, right: 0, bottom: 370 });
  });
});

describe("world room", () => {
  /** How far the pointer alone sways the camera. */
  const SWAY = 0.035;

  it("measures from the nearest wall, and counts what lies outside as less than zero", () => {
    assert(clearance([0, 0.5, 1]) > 0.5);
    for (const outside of [[0, 0.5, -0.6], [-2.4, 0.5, 0], [2.4, 0.5, 0], [0, -0.8, 1], [0, 1.9, 1], [0, 0.5, 9]]) assert(clearance(outside) < 0, outside.join());
    for (const side of ["music", "games"]) {
      assert(Math.abs(clearance(onWall(side, 0.3, 0.5, 0))) < 1e-9, "a point on the wall touches it");
      assert(Math.abs(clearance(onWall(side, 0.3, 0.5, 0.4)) - 0.4) < 1e-9, "out of the wall is into the room");
    }
  });

  it("hangs the music on the left wall and the games on the right, both turned to the viewer", () => {
    assert(onWall("music", 0, 0, 0)[0] < -1.5 && onWall("games", 0, 0, 0)[0] > 1.5);
    assert(wallYaw.music > 0.9 && wallYaw.games === -wallYaw.music);
    const size = { width: 1440, height: 900 };
    assert(shotFor("music", size).yaw > 0.6 && shotFor("games", size).yaw < -0.6, "the camera turns to face each side");
  });

  for (const size of [{ width: 1440, height: 900 }, { width: 2560, height: 1080 }, { width: 720, height: 450 }, { width: 390, height: 844 }, { width: 844, height: 390 }]) {
    it(`keeps the camera inside the walls at ${size.width}x${size.height}, however far it is dragged`, () => {
      const covers = size.width < 700 ? { top: 56, right: 0, bottom: 370 } : { top: 64, right: Math.min(380, size.width * 0.42), bottom: 74 };
      for (const [stop, near] of VIEWS) {
        const shot = shotFor(stop, size, near);
        const [side, down, up] = shot.look;
        const { distance } = frame(shot, size, stop === "overview" ? { ...covers, right: 0, bottom: 74 } : covers);
        for (const yaw of [-side - SWAY, 0, side + SWAY]) {
          for (const pitch of [-down - SWAY, 0, up + SWAY]) {
            const room = clearance(stand(shot.target, shot.yaw + yaw, shot.pitch + pitch, distance));
            assert(room > 0.1, `${stop} at ${yaw.toFixed(2)}, ${pitch.toFixed(2)} has ${room.toFixed(2)} m`);
          }
        }
      }
    });
  }

  it("follows a small drag and holds back a long one", () => {
    assert(Math.abs(spring(0.02, 0.3) - 0.02) < 0.0005);
    assert(spring(0.6, 0.3) < 0.3 && spring(0.6, 0.3) > 0.28);
    assert.equal(spring(-0.4, 0.3), -spring(0.4, 0.3));
  });
});

describe("world stage helpers", () => {
  it("converts client pointer coordinates with rect offsets and rejects non-positive bounds", () => {
    const rect = { left: 120, top: 80, width: 400, height: 200 };
    assert.deepEqual(pointerToNdc(120, 80, rect), { x: -1, y: 1 });
    assert.deepEqual(pointerToNdc(320, 180, rect), { x: 0, y: 0 });
    assert.deepEqual(pointerToNdc(520, 280, rect), { x: 1, y: -1 });
    assert.deepEqual(pointerToNdc(220, 130, rect), { x: -0.5, y: 0.5 });
    for (const [width, height] of [[0, 200], [400, 0], [-10, 200], [400, -5]]) {
      assert.equal(pointerToNdc(100, 100, { left: 0, top: 0, width, height }), null);
    }
  });

  it("rejects mount immediately when the signal is already aborted", async () => {
    await assert.rejects(() => mount(null, null, {}, [], AbortSignal.abort(new Error("pre-aborted"))), /pre-aborted/);
  });
});

describe("world adaptive quality", () => {
  const FAST = 1 / 60;
  const SLOW = 1 / 30;
  /** Draw `count` frames, each as slow as `time` says for the tier it is drawn at. Returns every tier it stepped to. */
  function draw(quality, count, time) {
    const steps = [];
    for (let i = 0; i < count; i++) {
      const next = nextQuality(quality, typeof time === "function" ? time(quality.tier, i) : time);
      if (next.tier !== quality.tier) steps.push(next.tier);
      quality = next;
    }
    return { quality, steps };
  }
  const last = TIERS.length - 1;

  it("holds the best tier at speed and ignores a hitch", () => {
    assert.deepEqual(draw(BEST, 2000, FAST).steps, []);
    assert.deepEqual(draw(BEST, 2000, (_, i) => (i % 100 < 3 ? 0.4 : FAST)).steps, []);
  });

  it("steps down one tier at a time while frames stay slow, and stops at the last", () => {
    assert.deepEqual(draw(BEST, 2000, SLOW).steps, TIERS.slice(1).map((_, i) => i + 1));
  });

  it("helps the slowest machines first: a few very slow frames are enough, one long hitch is not", () => {
    assert.deepEqual(draw(BEST, 10, 0.4).steps, [1]);
    assert.deepEqual(draw(BEST, 40, (_, i) => (i ? FAST : 5)).steps, []);
  });

  it("measures each tier afresh after a step", () => {
    const down = draw(BEST, 45, SLOW);
    assert.deepEqual(down.steps, [1]);
    assert.deepEqual(draw({ ...down.quality, times: [] }, 20, SLOW).steps, [], "a step needs its own slow stretch");
  });

  it("steps back up only after a long calm stretch", () => {
    const { quality } = draw(BEST, 45, SLOW);
    assert.deepEqual(draw(quality, 300, FAST).steps, []);
    assert.deepEqual(draw(quality, 500, FAST).steps, [0]);
    // One frame in six is slow: too good to step down, too rough to step up.
    assert.deepEqual(draw(quality, 5000, (_, i) => (i % 6 ? FAST : SLOW)).steps, []);
  });

  it("tries a tier that does not fit once more and then leaves it alone", () => {
    for (let fits = 1; fits <= last; fits++) {
      const { quality, steps } = draw(BEST, 50_000, (tier) => (tier < fits ? SLOW : FAST));
      assert.equal(quality.tier, fits);
      assert.equal(steps.filter((tier) => tier < fits).length, fits, `${steps}`);
    }
  });

  it("remembers a bounded number of frames", () => {
    assert(draw(BEST, 5000, FAST).quality.times.length <= 45);
  });

  it("draws fewer pixels on every tier but never fewer than the page has", () => {
    const ratios = (ceiling) => TIERS.map((_, tier) => pixelRatio(tier, ceiling));
    assert.equal(ratios(2)[0], 2);
    assert.deepEqual(ratios(2), ratios(2).toSorted((a, b) => b - a));
    assert(ratios(2)[1] < 2 && ratios(2)[last] === 1);
    assert(ratios(1.25).every((ratio) => ratio >= 1));
    assert(ratios(0.75).every((ratio) => ratio === 0.75), "never raised on a zoomed-out page");
  });
});

describe("world moods", () => {
  /** Run with `localStorage` replaced by a value or a getter. */
  function withStorage(descriptor, run) {
    const before = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
    Object.defineProperty(globalThis, "localStorage", { configurable: true, ...descriptor });
    try {
      return run();
    } finally {
      if (before) Object.defineProperty(globalThis, "localStorage", before);
      else delete globalThis.localStorage;
    }
  }
  const memory = () => {
    const items = new Map();
    return { getItem: (key) => items.get(key) ?? null, setItem: (key, value) => void items.set(key, value) };
  };

  it("reads only its own three names and falls back to after hours", () => {
    for (const mood of MOODS) assert.equal(parseMood(mood), mood);
    for (const saved of [null, "", "Twilight", " twilight", "daylight", "night", "0", "toString", "null", '"twilight"']) {
      assert.equal(parseMood(saved), "afterHours", String(saved));
    }
  });

  it("remembers the mood between visits", () => {
    withStorage({ value: memory() }, () => {
      assert.equal(recallMood(), "afterHours");
      for (const mood of MOODS) {
        rememberMood(mood);
        assert.equal(recallMood(), mood);
      }
    });
  });

  it("works without storage", () => {
    const blocked = () => {
      throw new Error("The operation is insecure.");
    };
    for (const descriptor of [{ get: blocked }, { value: { getItem: blocked, setItem: blocked } }, { value: undefined }]) {
      withStorage(descriptor, () => {
        rememberMood("twilight");
        assert.equal(recallMood(), "afterHours");
      });
    }
  });

  it("mixes every light by the share each mood has", () => {
    const share = (of) => Object.fromEntries(MOODS.map((mood) => [mood, of[mood] ?? 0]));
    for (const mood of MOODS) assert.deepEqual(blend(share({ [mood]: 1 }), darkness()), lights[mood]);
    const half = blend(share({ afterHours: 0.5, studioLamp: 0.5 }), darkness());
    for (const name of SOURCES) {
      const between = (lights.afterHours[name].r + lights.studioLamp[name].r) / 2;
      assert(Math.abs(half[name].r - between) < 1e-9, name);
    }
  });

  it("lets the neon lead after hours, the sky at twilight and the lamps by lamplight", () => {
    const power = ({ r, g, b }) => r + g + b;
    const most = (name) => MOODS.toSorted((a, b) => power(lights[b][name]) - power(lights[a][name]))[0];
    assert.deepEqual(["underglow", "magenta", "sky", "lamp"].map(most), ["afterHours", "afterHours", "twilight", "studioLamp"]);
  });

  it("glides to its goal without passing it, at any frame rate, and turns round midway", () => {
    for (const dt of [1 / 144, 1 / 60, 0.05]) {
      let state = [0, 0];
      for (let time = 0; time < 6; time += dt) {
        state = glide(...state, 2, 2.4, dt);
        assert(state[0] >= 0 && state[0] <= 2 + 1e-9);
      }
      assert(Math.abs(state[0] - 2) < 0.001, `${state[0]} at ${dt}`);
    }
    let state = [0, 0];
    for (let i = 0; i < 30; i++) state = glide(...state, 2, 2.4, 1 / 60);
    const turned = state[0];
    for (let i = 0; i < 600; i++) state = glide(...state, 0, 2.4, 1 / 60);
    assert(turned > 0.2 && Math.abs(state[0]) < 0.001);
  });
});

describe("world keys", () => {
  const plain = { isContentEditable: false, matches: () => false };
  const element = (tag, attributes = "") => ({
    isContentEditable: attributes.includes("contenteditable"),
    // Enough of a selector engine for the tag names and attributes that the router asks about.
    matches: (selector) =>
      selector.split(", ").some((part) => {
        const [, name, rest] = /^(\w+)(.*)$/.exec(part);
        if (name !== tag) return false;
        return rest === "" || (rest === "[href]" && attributes.includes("href")) || (rest === ":not([aria-current])" && !attributes.includes("aria-current"));
      }),
  });
  const codes = { "[": "BracketLeft", "]": "BracketRight", " ": "Space" };
  const codeOf = (key) => codes[key] ?? (/^\d$/.test(key) ? `Digit${key}` : /^[a-z]$/.test(key) ? `Key${key.toUpperCase()}` : key);
  const press = (key, stop, { target = plain, ...event } = {}) => routeKey({ key, code: codeOf(key), ...event }, target, stop);
  const stations = STOPS.slice(1);
  const elsewhere = STOPS.filter((stop) => stop !== "keyboard");

  it("focuses the station with the number on the rail", () => {
    for (const from of elsewhere) {
      stations.forEach((stop, i) => assert.equal(press(String(i + 1), from), stop === from ? null : stop, `${i + 1} from ${from}`));
      for (const key of ["0", "6", "7", "8", "9"]) assert.equal(press(key, from), "type");
    }
    assert.equal(press("2", "overview", { code: "Numpad2" }), "keyboard");
  });

  it("steps with the brackets as with the arrows", () => {
    for (const from of elsewhere) {
      assert.equal(press("]", from), press("ArrowRight", from));
      assert.equal(press("[", from), press("ArrowLeft", from));
    }
    assert.equal(press("]", "rig"), "music");
    assert.equal(press("[", "music"), "rig");
    assert.equal(press("]", "games"), "overview");
  });

  it("types digits and brackets on the keyboard, which has those keys, and still leaves by arrow and Escape", () => {
    for (const key of ["1", "2", "3", "4", "5", "6", "[", "]"]) assert.equal(press(key, "keyboard"), "type", key);
    assert.equal(press("4", "keyboard", { code: "Numpad4" }), "type");
    assert.equal(press("ArrowRight", "keyboard"), "rig");
    assert.equal(press("ArrowLeft", "keyboard"), "projects");
    assert.equal(press("Escape", "keyboard"), "overview");
  });

  it("returns to the overview with Escape and does nothing there", () => {
    for (const from of stations) assert.equal(press("Escape", from), "overview");
    assert.equal(press("Escape", "overview"), null);
  });

  const keys = ["1", "6", "[", "]", "ArrowRight", "ArrowLeft", "Escape", "a"];
  it("leaves every key to a field that takes text", () => {
    const fields = [element("input"), element("textarea"), element("select"), element("div", "contenteditable")];
    for (const target of fields) for (const stop of STOPS) for (const key of keys) assert.equal(press(key, stop, { target }), null);
  });

  it("leaves every key with a modifier, a composition or another owner alone", () => {
    for (const flag of ["ctrlKey", "metaKey", "altKey", "isComposing", "defaultPrevented"]) {
      for (const stop of STOPS) for (const key of keys) assert.equal(press(key, stop, { [flag]: true }), null, `${flag} ${key}`);
    }
  });

  it("takes one step per press, and none for a selection with Shift", () => {
    for (const key of ["2", "]", "ArrowRight"]) assert.equal(press(key, "overview", { repeat: true }), null, key);
    for (const key of ["ArrowRight", "ArrowLeft", "Escape"]) {
      for (const stop of STOPS) assert.equal(press(key, stop, { shiftKey: true }), null, key);
    }
    assert.equal(press("2", "overview", { shiftKey: true, code: "Digit2" }), "keyboard", "a French layout shifts for its digits");
  });

  it("leaves Tab and function keys to the browser, and Enter and Space to a focused control", () => {
    for (const key of ["Tab", "F5"]) assert.equal(press(key, "keyboard"), null);
    for (const target of [element("a", "href"), element("button")]) {
      assert.equal(press("Enter", "keyboard", { target }), null);
      assert.equal(press(" ", "keyboard", { target }), null);
      assert.equal(press("a", "keyboard", { target }), "type");
      assert.equal(press("2", "overview", { target }), "keyboard");
    }
    assert.equal(press(" ", "keyboard", { target: element("button", "aria-current") }), "type");
  });
});

describe("world wheel", () => {
  const run = (events) => {
    const turn = wheelSteps();
    return events.map(([delta, time]) => turn(delta, time)).filter(Boolean);
  };

  it("takes one step for a flick and its momentum", () => {
    const flick = Array.from({ length: 90 }, (_, i) => [80 * 0.95 ** i, i * 16]);
    assert.deepEqual(run(flick), [1]);
    assert.deepEqual(run(flick.map(([delta, time]) => [-delta, time])), [-1]);
  });

  it("adds up small movements and forgets them after a pause or a change of direction", () => {
    assert.deepEqual(run([[15, 0], [15, 16], [15, 32]]), [1]);
    assert.deepEqual(run([[30, 0], [30, 400]]), []);
    assert.deepEqual(run([[30, 0], [-30, 16], [-15, 32]]), [-1]);
  });

  it("steps again only after the cooldown", () => {
    assert.deepEqual(run([[100, 0], [100, 300], [100, 650]]), [1]);
    assert.deepEqual(run([[100, 0], [100, 900], [-100, 1800]]), [1, 1, -1]);
  });
});

describe("world plaques", () => {
  const ids = Object.keys(artifacts);
  const links = ids.flatMap((id) => {
    const { primaryAction, secondaryAction, about } = artifacts[id];
    return [primaryAction, secondaryAction, about].flatMap((action) => action?.href ?? []);
  });

  it("gives every artifact an eyebrow, a title and a caption", () => {
    for (const id of ids) {
      for (const field of ["eyebrow", "title", "caption"]) assert(plaque(id)[field].trim(), `${id} ${field}`);
    }
  });

  it("visits the overview and then every artifact once", () => {
    assert.equal(STOPS[0], "overview");
    assert.deepEqual(STOPS.slice(1).toSorted(), ids.toSorted());
    assert.equal(new Set(STOPS.map(stopLabel)).size, STOPS.length);
  });

  it("reads a stop from the hash and sends anything else to the overview", () => {
    for (const stop of STOPS) assert.equal(stopFromHash(`#${stop}`), stop);
    for (const hash of ["", "#", "#nowhere", "#Music", "music", "#turntable", "#toString"]) assert.equal(stopFromHash(hash), "overview");
  });

  it("links inside the site only to pages that exist", () => {
    for (const href of links.filter((href) => !href.startsWith("https://"))) {
      const [, slug] = /^\/work\/([\w-]+)\/$/.exec(href) ?? [];
      const files = slug
        ? [`content/projects/${slug}/index.ts`]
        : ["(classic)", "(paper)", "(horizon)"].map((group) => `app/${group}${href}page.tsx`);
      assert(files.some((file) => existsSync(resolve(src, file))), href);
    }
  });

  it("uses no em dashes", () => {
    assert.equal(JSON.stringify({ page, hud, artifacts }).includes("\u2014"), false);
  });
});

describe("world page without a browser", () => {
  const { about } = artifacts.projects;
  const entries = [{ ...about, slug: "one", title: "One & Only", href: "/work/vinskal/" }, about];
  const html = renderToStaticMarkup(createElement(World, { entries }));
  const text = (value) => renderToStaticMarkup(createElement("i", null, value)).slice(3, -4);
  const directory = /<noscript>(.*)<\/noscript>/s.exec(html)[1];

  it("serves the whole directory to a browser that runs no scripts", () => {
    assert(directory.includes(text(page.fallbackHeading)) && directory.includes(text(page.fallbackNote)));
    for (const id of Object.keys(artifacts)) {
      const { title, caption, silentCaption, detail, secondaryAction } = artifacts[id];
      // This build has no feed, so the turntable may not claim one.
      const words = [title, silentCaption ?? caption, detail, secondaryAction?.label];
      for (const word of words.filter(Boolean)) assert(directory.includes(text(word)), `${id}: ${word}`);
    }
    for (const { title, href } of entries) assert(directory.includes(text(title)) && directory.includes(`href="${href}"`), title);
    for (const game of games) assert(directory.includes(text(game.title)));
    for (const { name } of previewDiscs) assert.equal(directory.includes(`>${name}`), false, "a blank disc leads nowhere");
  });

  it("does not mention spotify without a feed", () => {
    assert.equal(/spotify/i.test(html), false);
  });

  it("opens other sites in a new tab and its own pages in this one", () => {
    for (const [, attributes] of directory.matchAll(/<a ([^>]*)>/g)) {
      const external = attributes.includes('href="https://');
      assert.equal(attributes.includes('target="_blank" rel="noreferrer"'), external, attributes);
    }
  });

  it("offers three kinds of light and starts after hours", () => {
    const pressed = [...html.matchAll(/<button type="button" aria-pressed="(true|false)">([^<]*)<\/button>/g)];
    assert.deepEqual(pressed.map(([, on, label]) => [label, on]), MOODS.map((mood) => [moodLabel[mood], String(mood === "afterHours")]));
    assert.equal(directory.includes(moodLabel.twilight), false, "the directory has no room to light");
  });

  it("lists every stop on the rail and marks the overview", () => {
    const names = [...html.matchAll(/<li><button type="button"( aria-current="true")?.*?<\/span>(.*?)<\/button>/g)];
    assert.deepEqual(names.map((match) => match[2]), STOPS.map((stop) => text(stopLabel(stop))));
    assert.deepEqual(names.map((match) => Boolean(match[1])), STOPS.map((stop) => stop === "overview"));
  });
});

describe("world catalog", () => {
  const list = (id, more = {}) => ({
    id, name: `List ${id}`, description: "", trackCount: 12,
    coverUrl: `https://i.scdn.co/image/${id}`, spotifyUrl: `https://open.spotify.com/playlist/${id}`, ...more,
  });
  const rack = { pinned: [], hidden: [], order: [] };

  it("keeps the order of the feed until the rack says otherwise", () => {
    const lists = ["a", "b", "c", "d"].map((id) => list(id));
    const ids = (config) => arrange(lists, { ...rack, ...config }).map(({ id }) => id);
    assert.deepEqual(ids({}), ["a", "b", "c", "d"]);
    assert.deepEqual(ids({ order: ["d", "c", "b", "a"] }), ["d", "c", "b", "a"]);
    assert.deepEqual(ids({ order: ["b", "a", "c", "d"], pinned: ["c"], hidden: ["a"] }), ["c", "b", "d"]);
  });

  it("drops what it cannot trust and keeps the rest", () => {
    const [disc, ...others] = arrange([
      list("ok", { name: "Rock &amp; Roll", description: "Loud &#38; <a href='x'>fast</a>", coverUrl: "https://i.scdn.co.evil.example/1" }),
      list("link", { spotifyUrl: "https://evil.example/playlist/1" }), list("empty", { name: "  " }), null,
    ], rack);
    assert.deepEqual(others, []);
    assert.deepEqual([disc.name, disc.description, disc.cover, disc.count], ["Rock & Roll", "Loud & fast", null, 12]);
  });

  it("reads entities as characters and never twice", () => {
    assert.equal(plainText("a &lt;b&gt; &quot;c&quot; &#x1F3B5; &nope;"), 'a <b> "c" \u{1F3B5} &nope;');
    assert.equal(plainText("&amp;lt;"), "&lt;");
    assert.equal(plainText("&constructor;"), "&constructor;");
  });

  it("fills the rack with blanks that claim nothing", () => {
    for (const { count, cover, url } of previewDiscs) assert.deepEqual([count, cover, url], [null, null, null]);
    assert.equal(new Set(previewDiscs.map(({ id }) => id)).size, previewDiscs.length);
  });

  it("ranks three favourites and plays only games that have a clip", () => {
    assert.deepEqual(topThree(games).map(({ title }) => title), ["Deadlock", "Fortnite", "Zenless Zone Zero"]);
    assert.deepEqual(topThree(games.filter(({ featuredRank }) => featuredRank !== 2)).length, 2);
    assert.deepEqual(clipsOf([{ mark: "DL", audioSrc: "/dl.mp3" }, { mark: "FN", audioSrc: null }]), { DL: "/dl.mp3" });
  });

  it("swings the arm from its rest to the edge of the record and on to the middle", () => {
    const [edge, middle] = [armAngle(0.146), armAngle(0.066)];
    assert(edge > 0.05 && middle > edge && middle < 0.95, `${edge} ${middle}`);
  });
});
