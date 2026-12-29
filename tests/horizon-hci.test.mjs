// "hci" in act 1's heading opens into "human computer interaction" under a real
// pointer, a finger and the keyboard, in the export made by npm run build.
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { after, before, describe, test } from "node:test";
import { launchChrome, launchWebKit } from "../scripts/launch-chrome.mjs";
import { serve } from "../scripts/serve-export.mjs";

const DESKTOP = { viewport: { width: 1440, height: 900 } };
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };

let browser, webkit, server, origin;
before(async () => {
  [browser, webkit, server] = await Promise.all([launchChrome(), launchWebKit(), serve(resolve(import.meta.dirname, "../out"))]);
  origin = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  await Promise.all([browser?.close(), webkit?.close()]);
  server?.close();
});

async function open(t, options = DESKTOP, from = browser) {
  const page = await from.newPage(options);
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", message => message.type() === "error" && errors.push(message.text()));
  t.after(async () => {
    await page.close();
    assert.deepEqual(errors, []);
  });
  await page.goto(origin, { waitUntil: "networkidle" });
  return page;
}

/** What is drawn of the heading, in px: the two still parts, the three letters and what has unfolded behind each. */
const read = page => page.evaluate(() => {
  const box = node => {
    const range = document.createRange();
    range.selectNodeContents(node);
    const { left, top, right, bottom } = range.getBoundingClientRect();
    return { left, top, right, bottom };
  };
  const [name, line] = document.querySelector("h1").children;
  const words = [...line.querySelectorAll("[aria-hidden]")];
  return {
    name: box(name),
    lead: box(line.firstChild),
    letters: words.map(word => box(word.firstChild)),
    rests: words.map(word => ({ ...box(word.lastChild), opacity: Number(getComputedStyle(word.lastChild).opacity) })),
    overflow: document.documentElement.scrollWidth - innerWidth,
  };
});
const settled = page => page.waitForFunction(() => !document.querySelector("h1").getAnimations({ subtree: true }).length);
const isOpen = ({ rests }) => rests.every(({ opacity, left, right }) => opacity === 1 && right - left > 40);
const isClosed = ({ rests }) => rests.every(({ opacity, left, right }) => opacity === 0 && right === left);
const middle = ({ left, top, right, bottom }) => [(left + right) / 2, (top + bottom) / 2];

/** Where the last letter is on every frame while `act` runs. */
async function filmed(page, act) {
  await page.evaluate(() => {
    const letter = [...document.querySelectorAll("h1 [aria-hidden]")].at(-1);
    window.film = [];
    const shoot = () => {
      window.film.push(letter.getBoundingClientRect().left);
      window.filming = requestAnimationFrame(shoot);
    };
    shoot();
  });
  await act();
  await settled(page);
  return page.evaluate(() => {
    cancelAnimationFrame(window.filming);
    return window.film;
  });
}

// 1080x1920 is a monitor on its side, where the header's band covers the whole line.
const SIZES = [[2560, 1440, 1], [1440, 900, 1], [1280, 800, 1], [1024, 768, 1], [768, 1024, 1], [1080, 1920, 1], [600, 900, 2], [390, 844, 3], [320, 568, 3]];
describe("At every size", { concurrency: 3 }, () => {
  for (const [engine, sizes] of [["Chromium", SIZES], ["WebKit", [[1440, 900, 1], [390, 844, 3]]]]) for (const [width, height, lines] of sizes) {
    test(`opens under the pointer and closes behind it, moving nothing else, at ${width}x${height} in ${engine}`, async t => {
      const page = await open(t, { viewport: { width, height } }, engine === "WebKit" ? webkit : browser);
      const rest = await read(page);
      assert.ok(isClosed(rest), JSON.stringify(rest.rests));
      assert.equal(rest.overflow, 0);
      const [h, c, i] = rest.letters;
      assert.ok(Math.abs(c.left - h.right) < 1 && Math.abs(i.left - c.right) < 1 && h.top === i.top, "hci is not one word at rest");

      const opening = await filmed(page, () => page.mouse.move(...middle(c)));
      const wide = await read(page);
      assert.ok(isOpen(wide), JSON.stringify(wide.rests));
      assert.ok(new Set(opening.map(Math.round)).size > 6, `it jumped: ${opening}`);
      assert.equal(wide.overflow, 0);
      assert.deepEqual([wide.name, wide.lead], [rest.name, rest.lead]);
      // Each letter leads its own word, and the words read on from one another.
      wide.letters.forEach((letter, n) => assert.ok(Math.abs(wide.rests[n].left - letter.right) < 1.5 && wide.rests[n].right > letter.right + letter.right - letter.left));
      const tops = [...new Set([wide.lead, ...wide.letters].map(({ top }) => Math.round(top)))];
      assert.ok(tops.length >= Math.min(lines, 2) && tops.length <= lines, `on ${tops.length} lines: ${tops}`);
      for (const n of [1, 2]) if (Math.abs(wide.letters[n].top - wide.letters[n - 1].top) < 1) {
        const gap = wide.letters[n].left - wide.letters[n - 1].right;
        assert.ok(gap > 0 && Math.abs(wide.letters[n].left - wide.rests[n - 1].right) < 1.5, `word ${n + 1} is off by ${gap}`);
      }
      // Under the line, the "h" stands clear of the foot of the "p" over it.
    const size = await page.locator("h1").evaluate(el => parseFloat(getComputedStyle(el).fontSize));
    if (wide.letters[0].top > rest.letters[0].top + 1) assert.ok(wide.letters[0].top - wide.lead.top > size, "the h runs into the p");
    // Clear of the margins, the rail in the right one, the names of the rooms and the scroll cue.
      const met = await page.evaluate(() => {
        const lines = [...document.querySelectorAll("h1 [aria-hidden], h1 [aria-hidden] > span")].map(el => el.getBoundingClientRect());
        return [...document.querySelectorAll("[data-scroll-rail], .horizon-header nav a, .scroll-cue")].filter(el => {
          const range = document.createRange();
          range.selectNodeContents(el);
          const other = (el.matches("a") ? range : el).getBoundingClientRect();
          return other.width && lines.some(line => line.left < other.right && other.left < line.right && line.top < other.bottom && other.top < line.bottom);
        }).map(el => el.className || el.textContent);
      });
      assert.deepEqual(met, []);
      for (const { left, right } of [...wide.letters, ...wide.rests]) assert.ok(left >= rest.name.left - 1 && right <= width - rest.name.left + 1, `${left} to ${right}`);

      await page.mouse.move(width / 2, height - 60);
      await settled(page);
      assert.deepEqual(await read(page), rest);
    });
  }
});

describe("At its edges", { concurrency: 3 }, () => {
  for (const letter of [0, 1, 2]) test(`a pointer that stops on letter ${letter + 1} opens it once and for all`, async t => {
    const page = await open(t);
    const { letters } = await read(page);
    const path = await filmed(page, async () => {
      await page.mouse.move(...middle(letters[letter]));
      await page.waitForTimeout(1200);
    });
    assert.ok(path.every((x, n) => !n || x >= path[n - 1] - .01), `it went back: ${path}`);
    assert.ok(isOpen(await read(page)));
  });

  for (const { viewport } of [DESKTOP, { viewport: { width: 600, height: 900 } }]) test(`it stays open from end to end of its words, and the empty line does not open it, at ${viewport.width}`, async t => {
    const page = await open(t, { viewport });
    const rest = await read(page);
    // Nothing opens it but the letters themselves.
    await page.mouse.move(rest.letters[2].right + 60, middle(rest.letters[2])[1]);
    await page.mouse.move(rest.letters[2].right + 30, middle(rest.letters[2])[1]);
    assert.ok(isClosed(await read(page)));

    await page.mouse.move(...middle(rest.letters[1]));
    await settled(page);
    const wide = await read(page);
    const start = wide.letters[0].left + 1;
    const end = wide.rests[2].right - 2;
    const y = middle(wide.letters[0])[1];
    const path = await filmed(page, async () => {
      for (const [from, to] of [[start, end], [end, start]]) for (let n = 0; n <= 40; n++) await page.mouse.move(from + (to - from) * n / 40, y);
    });
    assert.deepEqual([...new Set(path)].length, 1, `it moved under the pointer: ${path}`);

    // Out past the end it closes, and what is still folding up behind it does not open it again.
    await page.mouse.move(end + 40, y);
    await page.mouse.move(end - 40, y);
    await settled(page);
    assert.deepEqual(await read(page), rest);
  });
});

describe("Every other way in and out", { concurrency: 3 }, () => {
  test("the keyboard opens it with a ring around all of its words, and closes it by moving on", async t => {
    const page = await open(t);
    const hci = page.locator("h1 abbr");
    await page.getByRole("navigation", { name: "Rooms" }).getByRole("link").last().focus();
    await page.keyboard.press("Tab");
    assert.ok(await hci.evaluate(el => el === document.activeElement));
    await settled(page);
    const wide = await read(page);
    assert.ok(isOpen(wide));
    const ring = await hci.evaluate(el => {
      const { outlineStyle, width, height } = getComputedStyle(el, "::after");
      return { outlineStyle, width: parseFloat(width), height: parseFloat(height), own: getComputedStyle(el).outlineStyle };
    });
    assert.deepEqual([ring.outlineStyle, ring.own], ["solid", "none"]);
    assert.ok(Math.abs(ring.width - (wide.rests[2].right - wide.letters[0].left)) < 3, JSON.stringify(ring));
    await page.keyboard.press("Shift+Tab");
    await settled(page);
    assert.ok(isClosed(await read(page)));
  });

  test("a tap opens it on a phone, and a tap elsewhere closes it", async t => {
    const page = await open(t, PHONE);
    await page.touchscreen.tap(...middle((await read(page)).letters[1]));
    await settled(page);
    assert.ok(isOpen(await read(page)));
    await page.touchscreen.tap(200, 700);
    await settled(page);
    assert.ok(isClosed(await read(page)));
  });

  test("reduced motion puts the letters in place at once and only fades the rest in", async t => {
    const page = await open(t, { ...DESKTOP, reducedMotion: "reduce" });
    const rest = await read(page);
    const path = await filmed(page, () => page.mouse.move(...middle(rest.letters[1])));
    assert.equal(new Set(path).size, 2, `it travelled: ${path}`);
    assert.ok(isOpen(await read(page)));
    await page.mouse.move(700, 800);
    assert.deepEqual(await read(page), rest);
  });

  test("the heading is read whole, with no letters on their own", async t => {
    const page = await open(t);
    assert.match(await page.locator("h1").ariaSnapshot(), /^- heading "Kaush Rajesh product design & hci \(human computer interaction\)" \[level=1\]:?$/m);
    assert.doesNotMatch(await page.locator("h1").ariaSnapshot(), /[^h]uman|[^c]omputer/);
  });

  for (const reducedMotion of ["no-preference", "reduce"]) test(`once act 1 is gone nothing can point at it, focus it or leave it open, with motion ${reducedMotion}`, async t => {
    const page = await open(t, { ...DESKTOP, reducedMotion });
    const rest = await read(page);
    const at = middle(rest.letters[1]);
    const act = (n, hidden) => page.waitForFunction(([n, hidden]) => getComputedStyle(document.querySelector(`[data-act="${n}"]`)).opacity === "1" && (!hidden || getComputedStyle(document.querySelector("h1")).opacity === "0"), [n, hidden]);
    const passes = async name => {
      for (let x = rest.lead.left; x < 1200; x += 25) await page.mouse.move(x, at[1]);
      await page.mouse.move(...at);
      assert.equal(await page.evaluate(at => !!document.elementFromPoint(...at)?.closest("h1 abbr"), at), false, name);
      await settled(page);
      assert.ok(isClosed(await read(page)), name);
    };

    // Left open and focused, with the pointer still on it.
    await page.mouse.move(...at);
    await page.locator("h1 abbr").focus();
    await settled(page);
    assert.ok(isOpen(await read(page)));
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
    await settled(page);
    assert.ok(isOpen(await read(page)), "it no longer opens back in act 1");
  });

  test("it opens again after a trip to About", async t => {
    const page = await open(t, { ...DESKTOP, reducedMotion: "reduce" });
    const rest = await read(page);
    await page.getByRole("navigation", { name: "Rooms" }).getByRole("link", { name: "about" }).click();
    await page.locator(".room").waitFor();
    await page.getByRole("link", { name: "Home" }).first().click();
    await page.locator("h1 abbr").waitFor();
    await page.waitForFunction(() => getComputedStyle(document.querySelector("h1")).opacity === "1");
    await page.mouse.move(...middle(rest.letters[1]));
    await settled(page);
    assert.ok(isOpen(await read(page)));
  });

  test("a wheel that takes act 1 away under a focused, open word lets go of it", async t => {
    const page = await open(t);
    await page.mouse.move(...middle((await read(page)).letters[1]));
    await page.locator("h1 abbr").focus();
    await settled(page);
    await page.mouse.wheel(0, 100);
    await page.waitForFunction(() => getComputedStyle(document.querySelector("h1")).opacity === "0");
    assert.equal(await page.evaluate(() => document.activeElement === document.body), true);
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector("h1 abbr")).pointerEvents), "none");
    await page.waitForFunction(() => !document.querySelector("h1 abbr").matches(":hover"));
    await settled(page);
    assert.ok(isClosed(await read(page)));
  });
});
