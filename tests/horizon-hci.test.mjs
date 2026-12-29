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
    /** What is drawn of the heading, in px: the name, the box that is pointed at, and the two lines that share it. */
    window.readHeading = () => {
      const rect = ({ left, top, right, bottom }) => ({ left, top, right, bottom });
      const line = el => {
        const { opacity, transform, filter } = getComputedStyle(el);
        const range = document.createRange();
        range.selectNodeContents(el);
        return { text: el.textContent, ...rect(el.getBoundingClientRect()), end: range.getBoundingClientRect().right, opacity: Number(opacity), scale: new DOMMatrix(transform).a, blur: parseFloat(filter.slice(5)) };
      };
      const [name, subtitle] = document.querySelector("h1").children;
      const [short, full] = [...subtitle.querySelectorAll("[aria-hidden]")].map(line);
      return { name: rect(name.getBoundingClientRect()), box: rect(subtitle.getBoundingClientRect()), short, full, overflow: document.documentElement.scrollWidth - innerWidth };
    };
  });
  await page.goto(origin, { waitUntil: "networkidle" });
  await awake(page);
  return page;
}

const read = page => page.evaluate(() => window.readHeading());
const shows = (line, other) => line.opacity === 1 && line.scale === 1 && line.blur === 0 && other.opacity === 0;
const isOpen = ({ short, full }) => shows(full, short);
const isClosed = ({ short, full }) => shows(short, full);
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
  for (const { name, box, short, full, overflow } of film) {
    assert.deepEqual([name, box, overflow], [rest.name, rest.box, 0]);
    for (const { left } of [short, full]) assert.ok(Math.abs(left - rest.name.left) < .05, `a line is at ${left}, the name at ${rest.name.left}`);
  }
}

describe("The snap", () => {
  for (const name of ["Chromium", "WebKit"]) test(`one line folds away as the other springs out, both ways, in under 450ms in ${name}`, async t => {
    const page = await open(t, DESKTOP, engine(name));
    const rest = await read(page);
    assert.deepEqual([rest.short.text, rest.full.text], ["product design & hci", "human computer interaction"]);
    // A busy machine can stall a frame, which only ever adds to the time. The best of three is the morph's own.
    const took = { open: Infinity, close: Infinity };
    for (let n = 0; n < 3 && Math.max(took.open, took.close) >= 450; n++) for (const [side, to, is] of [["open", inLine(rest, .3), isOpen], ["close", [700, 700], isClosed]]) {
      const film = await filmed(page, is, () => page.mouse.move(...to));
      staysPut(film, rest);
      const end = film.at(-1);
      const near = frame => ["short", "full"].every(line => ["opacity", "scale"].every(key => Math.abs(frame[line][key] - end[line][key]) <= .01));
      const first = film.findIndex(({ short }) => short.opacity !== film[0].short.opacity);
      const last = film.findLastIndex(frame => !near(frame)) + 1;
      took[side] = Math.min(took[side], film[last].at - film[first - 1].at);
      const halfway = film.slice(first, last).filter(({ short, full }) => short.opacity > .02 && full.opacity > .02 && short.scale < 1 && full.scale < 1 && short.blur > 0 && full.blur > 0);
      assert.ok(halfway.length, `it jumped to ${side}: ${JSON.stringify(film.slice(first, last))}`);
    }
    t.diagnostic(`opens in ${Math.round(took.open)}ms, closes in ${Math.round(took.close)}ms`);
    assert.ok(took.open < 450 && took.close < 450, JSON.stringify(took));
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
        return [...document.querySelectorAll("[data-scroll-rail], .horizon-header nav a, .scroll-cue")].filter(el => {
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
  const opensOnce = film => film.forEach(({ full }, n) => assert.ok(!n || full.opacity >= film[n - 1].full.opacity - .001, `it flickered: ${film.map(({ full }) => full.opacity)}`));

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
      await page.waitForFunction(() => window.readHeading().full.opacity > .2);
      await page.mouse.move(700, 700);
    });
    assert.ok(film.some(({ full }) => full.opacity > .2));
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
    const heading = /^- heading "Kaush Rajesh product design & hci \(human computer interaction\)" \[level=1\]:?$/m;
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
