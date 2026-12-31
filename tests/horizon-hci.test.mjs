// All of "product design & hci" in act 1's heading snaps into "human computer
// interaction" under a real pointer, a finger and the keyboard, in the export
// made by npm run build.
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { after, before, describe, test } from "node:test";
import { launchChrome, launchWebKit } from "../scripts/launch-chrome.mjs";
import { serve } from "../scripts/serve-export.mjs";

const DESKTOP = { viewport: { width: 1440, height: 900 } };
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const SUBTITLE = "h1 [tabindex]";
/** On a busy machine WebKit takes over 5s to start the page. */
const PATIENCE = 20000;

let browser, webkit, server, origin;
before(async () => {
  [browser, webkit, server] = await Promise.all([launchChrome(), launchWebKit(), serve(resolve(import.meta.dirname, "../out"))]);
  origin = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  await Promise.all([browser?.close(), webkit?.close()]);
  server?.close();
});

/** The page can go quiet well before it listens to a pointer. It marks its track as it starts to. */
const awake = page => page.locator(".acts[data-own-touch]").waitFor({ state: "attached" });
const engine = name => name === "WebKit" ? webkit : browser;

async function open(t, options = DESKTOP, from = browser) {
  const page = await from.newPage(options);
  page.setDefaultTimeout(PATIENCE);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", message => message.type() === "error" && errors.push(message.text()));
  t.after(async () => {
    await page.close();
    assert.deepEqual(errors, []);
  });
  // In the page, because the tests need it on every frame.
  await page.addInitScript(() => {
    window.nextFrame = requestAnimationFrame.bind(window);
    /** What is drawn of the heading, in px: the name, the box that is pointed at, and the two lines that share it. */
    window.readHeading = () => {
      const rect = ({ left, top, right, bottom }) => ({ left, top, right, bottom });
      const line = el => {
        const range = document.createRange();
        range.selectNodeContents(el);
        return { text: el.textContent, ...rect(el.getBoundingClientRect()), end: range.getBoundingClientRect().right, shown: shown(el) };
      };
      const shown = el => el.style.visibility !== "hidden";
      const [name, subtitle] = document.querySelector("h1").children;
      const [short, full, turning] = subtitle.querySelectorAll(":scope > [aria-hidden]");
      const letters = !shown(turning) ? null : [...turning.querySelectorAll(":scope > span > span"), turning.querySelector("path")]
        .map(el => ({ text: el.textContent, ...rect(el.getBoundingClientRect()), hinge: el.matches("path") }))
        .filter(({ text, hinge, left, right }) => hinge ? right - left > .3 : text.trim());
      return { name: rect(name.getBoundingClientRect()), box: rect(subtitle.getBoundingClientRect()), short: line(short), full: line(full), letters, overflow: document.documentElement.scrollWidth - innerWidth };
    };
  });
  await page.goto(origin, { waitUntil: "networkidle" });
  await awake(page);
  return page;
}

const read = page => page.evaluate(() => window.readHeading());
const isOpen = ({ short, full, letters }) => full.shown && !short.shown && !letters;
const isClosed = ({ short, full, letters }) => short.shown && !full.shown && !letters;
const endOf = ({ short, full, letters, name }) => letters ? Math.max(...letters.filter(({ top }) => top < name.bottom + 20).map(({ right }) => right)) : (full.shown ? full : short).end;
/** Waits until it is `is`, isOpen or isClosed, and still. Half of it runs outside the browser's own animations, so that is when it has been drawn the same six times over. */
async function settled(page, is) {
  const deadline = Date.now() + PATIENCE;
  let at;
  do {
    at = await page.evaluate(async () => {
      for (let last, same = 0; ;) {
        await new Promise(requestAnimationFrame);
        const now = window.readHeading();
        same = JSON.stringify(now) === last ? same + 1 : 0;
        last = JSON.stringify(now);
        if (same === 6) return now;
      }
    });
    if (is(at)) return at;
  } while (Date.now() < deadline);
  assert.fail(`${is.name} never came true: ${JSON.stringify(at)}`);
}
/** The middle of the first line of the box. */
const inLine = ({ box, name }, share) => [box.left + 1 + (box.right - box.left - 2) * share, box.top + (name.bottom - name.top) / 2];

/** The heading on every frame from `act` until it has settled. */
async function filmed(page, is, act) {
  await page.evaluate(() => {
    window.film = [];
    const shoot = () => {
      window.film.push({ at: performance.now(), ...window.readHeading() });
      window.filming = requestAnimationFrame(shoot);
    };
    shoot();
  });
  await act();
  await settled(page, is);
  return page.evaluate(() => {
    cancelAnimationFrame(window.filming);
    return window.film;
  });
}

/** Nothing around the two lines moves, and both of them stay on the name's left edge. */
function staysPut(film, rest) {
  for (const { name, box, short, full, letters, overflow } of film) {
    assert.equal([short.shown, full.shown, letters?.length > 12].filter(Boolean).length, 1, `${short.shown} ${full.shown} ${letters?.length}`);
    assert.deepEqual([name, box, overflow], [rest.name, rest.box, 0]);
    for (const { left } of [short, full]) assert.ok(Math.abs(left - rest.name.left) < .05, `a line is at ${left}, the name at ${rest.name.left}`);
  }
}

async function stopClock(page) {
  await page.clock.install();
  await page.clock.pauseAt(Date.now() + 60_000);
}
async function step(page) {
  await page.clock.runFor(16);
  await page.evaluate(() => new Promise(done => window.nextFrame(() => window.nextFrame(done))));
}

describe("The turn", () => {
  for (const name of ["Chromium", "WebKit"]) test(`the letters flip one after the other on a "p" that becomes the "h", both ways, in about half a second in ${name}`, async t => {
    const page = await open(t, DESKTOP, engine(name));
    const rest = await read(page);
    assert.deepEqual([rest.short.text, rest.full.text], ["product design & hci", "human computer interaction"]);
    // A busy machine can stall a frame, which only ever adds to the time. The best of three is the morph's own.
    const took = { open: Infinity, close: Infinity };
    let drawn = 0;
    for (let n = 0; n < 3 && (drawn < 4 || Math.max(took.open, took.close) >= 520); n++) for (const [side, to, is] of [["open", inLine(rest, .3), isOpen], ["close", [700, 700], isClosed]]) {
      const film = await filmed(page, is, () => page.mouse.move(...to));
      staysPut(film, rest);
      const turn = film.filter(({ letters }) => letters);
      drawn = Math.max(drawn, turn.length);
      if (!turn.length) continue;
      took[side] = Math.min(took[side], film[film.findLastIndex(({ letters }) => letters) + 1].at - turn[0].at);
      for (const { letters } of turn) {
        const line = letters.filter(({ hinge, left, right }) => !hinge && right - left > .3).sort((a, b) => a.left + a.right - b.left - b.right);
        line.forEach((letter, i) => assert.ok(!i || letter.left > line[i - 1].right - 1.5, `"${letter.text}" is drawn over "${line[i - 1]?.text}"`));
        for (const { left } of letters.filter(({ hinge }) => hinge)) assert.ok(Math.abs(left - rest.name.left - 1.5) < 2, `the first letter is at ${left}`);
      }
      if (turn.length > 3) assert.ok(turn.some(({ letters }) => letters.some(({ hinge }) => hinge)), "no letter turned into the other");
      const ends = film.map(endOf);
      const way = side === "open" ? 1 : -1;
      ends.forEach((end, i) => assert.ok(!i || (end - ends[i - 1]) * way > -2.5, `the line's end went back from ${ends[i - 1]} to ${end}`));
    }
    t.diagnostic(`opens in ${Math.round(took.open)}ms, closes in ${Math.round(took.close)}ms`);
    assert.ok(drawn > 3 && took.open < 520 && took.close < 520, JSON.stringify({ ...took, drawn }));
  });

  test("turning back halfway goes back over the same letters, without a jump", async t => {
    const page = await open(t);
    const rest = await read(page);
    await stopClock(page);
    const film = [];
    for (const [to, steps] of [[inLine(rest, .3), 14], [[700, 700], 6], [inLine(rest, .3), 9], [[700, 700], 40]]) {
      await page.mouse.move(...to);
      for (let n = 0; n < steps; n++) {
        await step(page);
        film.push(await read(page));
      }
    }
    staysPut(film, rest);
    const ends = film.map(endOf);
    ends.forEach((end, n) => assert.ok(!n || Math.abs(end - ends[n - 1]) < 24, `it jumped from ${ends[n - 1]} to ${end}`));
    assert.ok(film[13].letters && film[19].letters && film[28].letters);
    assert.deepEqual(film.at(-1), rest);
  });

  test("a window made narrower halfway has the letters on their new lines at once", async t => {
    const page = await open(t);
    const rest = await read(page);
    await stopClock(page);
    await page.mouse.move(...inLine(rest, .3));
    for (let n = 0; n < 14; n++) await step(page);
    assert.ok((await read(page)).letters);
    await page.setViewportSize({ width: 390, height: 844 });
    const { letters, box } = await read(page);
    assert.ok(letters.every(({ right }) => right < box.right + 2), `${Math.max(...letters.map(({ right }) => right))} is past ${box.right}`);
    assert.ok(new Set(letters.filter(({ hinge }) => !hinge).map(({ top }) => Math.round(top))).size === 2);
  });

  test("it turns before its own font has come, and lands on it once it has", async t => {
    const page = await open(t);
    let arrive;
    const late = new Promise(resolve => { arrive = resolve; });
    await page.route("**/*.woff2", async route => {
      await late;
      await route.continue();
    });
    await page.reload({ waitUntil: "commit" });
    await awake(page);
    const rest = await read(page);
    const film = await filmed(page, isOpen, () => page.mouse.move(...inLine(rest, .3)));
    assert.ok(film.some(({ letters }) => letters) && film.every(({ letters }) => !letters?.some(({ hinge }) => hinge)));
    await page.mouse.move(700, 700);
    await page.waitForFunction(() => window.readHeading().letters);
    arrive();
    await page.evaluate(() => document.fonts.ready);
    await settled(page, isClosed);
    const { full } = await read(page);
    await page.mouse.move(...inLine(rest, .3));
    assert.equal((await settled(page, isOpen)).full.end, full.end);
  });
});

// 1080x1920 is a monitor on its side, where the header's band covers the whole line.
const SIZES = [[2560, 1440, 1], [1440, 900, 1], [1280, 800, 1], [1024, 768, 1], [768, 1024, 1], [1080, 1920, 1], [600, 900, 1], [390, 844, 2], [320, 568, 2]];
describe("At every size", { concurrency: 3 }, () => {
  for (const [name, sizes] of [["Chromium", SIZES], ["WebKit", [[1440, 900, 1], [600, 900, 1], [390, 844, 2]]]]) for (const [width, height, lines] of sizes) {
    test(`opens under the pointer and closes behind it, moving nothing else, at ${width}x${height} in ${name}`, async t => {
      const page = await open(t, { viewport: { width, height } }, engine(name));
      const rest = await read(page);
      assert.ok(isClosed(rest), JSON.stringify(rest));

      staysPut(await filmed(page, isOpen, () => page.mouse.move(...inLine(rest, .5))), rest);
      const wide = await read(page);
      // Under the name, and all of it in the box.
      const size = await page.locator("h1").evaluate(el => parseFloat(getComputedStyle(el).fontSize));
      assert.equal(Math.round((wide.full.bottom - wide.full.top) / size / .92), lines);
      assert.ok(wide.full.top >= wide.name.bottom - .05 && wide.full.bottom <= wide.box.bottom, JSON.stringify(wide));
      assert.ok(wide.full.end <= wide.box.right + .05 && wide.box.right <= width - wide.name.left + .05, JSON.stringify(wide));
      // Clear of the rail in the right margin, the names of the rooms and the scroll cue.
      const met = await page.evaluate(() => {
        const box = document.querySelector("h1 [tabindex]").getBoundingClientRect();
        return [...document.querySelectorAll("[data-scroll-rail], .site-header nav a, .scroll-cue")].filter(el => {
          const range = document.createRange();
          range.selectNodeContents(el);
          const other = (el.matches("a") ? range : el).getBoundingClientRect();
          return other.width && box.left < other.right && other.left < box.right && box.top < other.bottom && other.top < box.bottom;
        }).map(el => el.className || el.textContent);
      });
      assert.deepEqual(met, []);

      await page.mouse.move(width / 2, height - 60);
      assert.deepEqual(await settled(page, isClosed), rest);
    });
  }
});

describe("Under a pointer", { concurrency: 3 }, () => {
  /** Once it starts to open it never turns back. */
  const opensOnce = film => {
    const turned = film.map(({ short, full }) => short.shown ? 0 : full.shown ? 2 : 1);
    turned.forEach((at, n) => assert.ok(!n || at >= turned[n - 1], `it flickered: ${turned}`));
  };

  for (const share of [0, .5, 1]) test(`one that stops ${share * 100}% of the way along opens it once and for all`, async t => {
    const page = await open(t);
    opensOnce(await filmed(page, isOpen, async () => {
      await page.mouse.move(...inLine(await read(page), share));
      await page.waitForTimeout(800);
    }));
  });

  for (const viewport of [DESKTOP.viewport, { width: 600, height: 900 }, PHONE.viewport]) test(`it stays open all over its box while the lines swap, at ${viewport.width}`, async t => {
    const page = await open(t, { viewport });
    const rest = await read(page);
    const { left, top, right, bottom } = rest.box;
    const film = await filmed(page, isOpen, async () => {
      for (const y of [top + 1, (top + bottom) / 2, bottom - 1]) for (const [from, to] of [[left + 1, right - 1], [right - 1, left + 1]]) {
        for (let n = 0; n <= 20; n++) await page.mouse.move(from + (to - from) * n / 20, y);
      }
    });
    opensOnce(film);
    staysPut(film, rest);

    await page.mouse.move(right + 8, (top + bottom) / 2);
    assert.deepEqual(await settled(page, isClosed), rest);
  });

  test("one that was there before the page woke up opens it as soon as it moves", async t => {
    const page = await open(t);
    const [x, y] = inLine(await read(page), .3);
    let wake;
    const asleep = new Promise(resolve => { wake = resolve; });
    await page.route("**/*.js", async route => {
      await asleep;
      await route.continue();
    });
    await page.reload({ waitUntil: "commit" });
    await page.locator(SUBTITLE).waitFor();
    await page.mouse.move(x, y);
    await page.waitForFunction(subtitle => document.querySelector(subtitle).matches(":hover"), SUBTITLE);
    wake();
    await awake(page);
    await page.mouse.move(x + 4, y);
    await settled(page, isOpen);
  });

  test("one that only passes over it leaves it as it was", async t => {
    const page = await open(t);
    const rest = await read(page);
    const film = await filmed(page, isClosed, async () => {
      await page.mouse.move(...inLine(rest, .3));
      await page.waitForFunction(() => window.readHeading().letters);
      await page.mouse.move(700, 700);
    });
    assert.ok(film.some(({ letters }) => letters));
    assert.deepEqual(await read(page), rest);
  });
});

describe("Every other way in and out", { concurrency: 3 }, () => {
  for (const name of ["Chromium", "WebKit"]) test(`the keyboard opens it with a ring around all of it, and closes it by moving on, in ${name}`, async t => {
    const page = await open(t, DESKTOP, engine(name));
    const rest = await read(page);
    const subtitle = page.locator(SUBTITLE);
    await page.getByRole("navigation", { name: "Rooms" }).getByRole("link").last().focus();
    await page.keyboard.press("Tab");
    assert.ok(await subtitle.evaluate(el => el === document.activeElement));
    const wide = await settled(page, isOpen);
    assert.equal(await subtitle.evaluate(el => getComputedStyle(el).outlineStyle), "solid");
    // It fits the words from end to end, and clears the foot of the "p".
    assert.ok(Math.abs(wide.box.right - wide.full.end) < 1 && wide.box.bottom - wide.full.bottom > 8, JSON.stringify(wide));
    await page.keyboard.press("Shift+Tab");
    assert.deepEqual(await settled(page, isClosed), rest);
  });

  // The last is a laptop with a touch screen, which can hover too.
  for (const [name, options] of [["Chromium", PHONE], ["WebKit", PHONE], ["Chromium", { ...DESKTOP, hasTouch: true }]]) test(`a tap opens it, and a second one or one elsewhere closes it, at ${options.viewport.width} in ${name}`, async t => {
    const page = await open(t, options, engine(name));
    const rest = await read(page);
    const at = inLine(rest, .5);
    for (const away of [at, [200, 700]]) {
      await page.touchscreen.tap(...at);
      await settled(page, isOpen);
      await page.touchscreen.tap(...away);
      assert.deepEqual(await settled(page, isClosed), rest);
    }
  });

  test("a swipe over it goes to the next act, closes it if it was open and never opens it", async t => {
    const page = await open(t, PHONE);
    const rest = await read(page);
    const [x, y] = inLine(rest, .5);
    const cdp = await page.context().newCDPSession(page);
    /** The rail's pill rides the picture, so it says when that has landed. */
    const landed = act => page.waitForFunction(at => (parseFloat(document.querySelector(".rail-pill").style.transform.slice(11)) || 0) === at, (act - 1) * 50);
    await page.touchscreen.tap(x, y);
    await settled(page, isOpen);
    for (const opened of [true, false]) {
      const film = await filmed(page, isClosed, async () => {
        // Stamped 10ms apart, or on a busy machine it would be too slow to leave the act.
        const start = Date.now() / 1000;
        for (let n = 0; n <= 9; n++) await cdp.send("Input.dispatchTouchEvent", {
          type: ["touchStart", ...Array(8).fill("touchMove"), "touchEnd"][n],
          touchPoints: n < 9 ? [{ x, y: y - n * 13 }] : [],
          timestamp: start + n / 100,
        });
        await landed(2);
      });
      if (!opened) assert.ok(film.every(isClosed), "the swipe opened it");
      await page.keyboard.press("Home");
      await landed(1);
      assert.deepEqual(await settled(page, isClosed), rest);
    }
  });

  test("reduced motion swaps the lines in one frame", async t => {
    const page = await open(t, { ...DESKTOP, reducedMotion: "reduce" });
    const rest = await read(page);
    for (const [to, is] of [[inLine(rest, .5), isOpen], [[700, 700], isClosed]]) {
      const film = await filmed(page, is, () => page.mouse.move(...to));
      assert.ok(film.every(frame => isOpen(frame) || isClosed(frame)), JSON.stringify(film));
    }
    assert.deepEqual(await read(page), rest);
  });

  test("each line is read once, open or closed", async t => {
    const page = await open(t);
    const heading = /^- heading "Kaush Rajesh \(Kaushal Rajesh\) product design & hci \(human computer interaction\)" \[level=1\]:?$/m;
    assert.match(await page.locator("h1").ariaSnapshot(), heading);
    await page.mouse.move(...inLine(await read(page), .5));
    await settled(page, isOpen);
    assert.match(await page.locator("h1").ariaSnapshot(), heading);
  });

  for (const reducedMotion of ["no-preference", "reduce"]) test(`once act 1 is gone nothing can point at it, focus it or leave it open, with motion ${reducedMotion}`, async t => {
    const page = await open(t, { ...DESKTOP, reducedMotion });
    const rest = await read(page);
    const at = inLine(rest, .5);
    const act = (n, hidden) => page.waitForFunction(([n, hidden]) => getComputedStyle(document.querySelector(`[data-act="${n}"]`)).opacity === "1" && (!hidden || getComputedStyle(document.querySelector("h1")).opacity === "0"), [n, hidden]);
    const passes = async name => {
      for (let x = rest.box.left; x < 1200; x += 25) await page.mouse.move(x, at[1]);
      await page.mouse.move(...at);
      assert.equal(await page.evaluate(([at, subtitle]) => !!document.elementFromPoint(...at)?.closest(subtitle), [at, SUBTITLE]), false, name);
      await settled(page, isClosed);
    };

    // Left open and focused, with the pointer still on it.
    await page.mouse.move(...at);
    await page.locator(SUBTITLE).focus();
    await settled(page, isOpen);
    await page.keyboard.press("PageDown");
    await act(2, true);
    assert.equal(await page.evaluate(() => document.activeElement === document.body), true);
    await passes("act 2");
    // The next stop after the one room left in the header is act 2's own index.
    await page.getByRole("navigation", { name: "Rooms" }).getByRole("link").focus();
    await page.keyboard.press("Tab");
    assert.equal(await page.evaluate(() => document.activeElement.closest("[data-act]")?.dataset.act), "2");
    await page.keyboard.press("PageDown");
    await act(3, true);
    await passes("act 3");

    await page.keyboard.press("Home");
    await act(1, false);
    await page.mouse.move(700, 700);
    await page.mouse.move(...at);
    await settled(page, isOpen);
  });

  test("it opens again after a trip to About", async t => {
    const page = await open(t, { ...DESKTOP, reducedMotion: "reduce" });
    const rest = await read(page);
    await page.getByRole("navigation", { name: "Rooms" }).getByRole("link", { name: "about" }).click();
    await page.locator(".room").waitFor();
    await page.getByRole("link", { name: "Home" }).first().click();
    await page.locator(SUBTITLE).waitFor();
    await page.waitForFunction(() => getComputedStyle(document.querySelector("h1")).opacity === "1");
    await page.mouse.move(...inLine(rest, .5));
    await settled(page, isOpen);
  });

  test("a wheel that takes act 1 away under a focused, open line lets go of it", async t => {
    const page = await open(t);
    await page.mouse.move(...inLine(await read(page), .5));
    await page.locator(SUBTITLE).focus();
    await settled(page, isOpen);
    await page.mouse.wheel(0, 100);
    await page.waitForFunction(() => getComputedStyle(document.querySelector("h1")).opacity === "0");
    assert.equal(await page.evaluate(() => document.activeElement === document.body), true);
    assert.deepEqual(await page.locator(SUBTITLE).evaluate(el => [getComputedStyle(el).pointerEvents, getComputedStyle(el).visibility]), ["none", "hidden"]);
    await page.waitForFunction(subtitle => !document.querySelector(subtitle).matches(":hover"), SUBTITLE);
    await settled(page, isClosed);
  });
});
