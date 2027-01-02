import assert from "node:assert/strict";
import { resolve } from "node:path";
import { after, before, describe, test } from "node:test";
import { launchChrome } from "../scripts/launch-chrome.mjs";
import { serve } from "../scripts/serve-export.mjs";
import { articles } from "../src/content/article-copy.mjs";

const LIMIT = 800;
const MACBOOKS = [{ width: 1312, height: 870 }, { width: 1512, height: 870 }];
const DESKTOP = { viewport: MACBOOKS[0] };

let browser, server, origin;
before(async () => {
  browser = await launchChrome();
  server = await serve(resolve(import.meta.dirname, "../out"));
  origin = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  await browser?.close();
  server?.close();
});

async function open(t, { edits, routes, ...options } = DESKTOP) {
  const page = await browser.newPage({ ...DESKTOP, ...options });
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  t.after(async () => {
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await page.close();
    if (!edits && !routes) assert.deepEqual(errors, []);
  });
  if (edits || routes) {
    await page.addInitScript(() => { window.process = { env: { NEXT_PUBLIC_SITE_ADMIN_API_URL: "https://api.site.test" } }; });
    const headers = { "Access-Control-Allow-Origin": "*" };
    const updatedAt = "2026-12-28T00:00:00.000Z";
    await page.route("**/locks", route => route.fulfill({ headers, json: {
      updatedAt, hasPasskeys: false, order: { home: [], work: [] }, routes: routes ?? {},
    } }));
    await page.route("**/content", route => route.fulfill({ headers, json: {
      updatedAt, games: [], playlistsConfig: { pinned: [], hidden: [], order: [] },
      articles: Object.fromEntries(Object.entries(edits ?? {}).map(([slug, edit]) => [slug, { ...articles[slug], ...edit }])),
    } }));
  }
  await page.goto(origin + "/work/");
  await page.locator(".specimens li[data-active=true]").waitFor();
  for (const [slug, { summary }] of Object.entries(edits ?? {})) await page.waitForFunction(([slug, summary]) =>
    document.querySelector(`.specimen-preview[href="/work/${slug}/"] .specimen-caption`)?.textContent === summary, [slug, summary]);
  await page.evaluate(() => Promise.allSettled([document.fonts.ready, ...document.getAnimations().map(({ finished }) => finished)]));
  return page;
}

const row = (page, slug) => page.locator(`.specimens li:has(.specimen-preview[href="/work/${slug}/"])`);
const label = (page, slug) => row(page, slug).locator(".specimen-label");
const details = page => page.locator(".project-details");
const top = locator => locator.evaluate(el => Math.round(el.getBoundingClientRect().top));
const focused = locator => locator.evaluate(el => el === document.activeElement);
const active = page => page.locator(".specimens li[data-active=true] .specimen-preview").getAttribute("href");
const still = page => page.waitForFunction(() => !document.querySelector(".specimens").getAnimations({ subtree: true })
  .some(({ playState, effect }) => playState === "running" && effect.getComputedTiming().endTime < 5000));
const closed = async page => {
  await details(page).waitFor({ state: "detached" });
  await still(page);
};
const openedAt = async (page, slug) => {
  await details(page).waitFor();
  await still(page);
  assert.equal(await row(page, slug).getAttribute("data-open"), "true");
};
const scrolled = page => page.locator(".specimens").evaluate(el => Math.round(el.scrollTop));
const overflow = page => page.evaluate(() => {
  const list = document.querySelector(".specimens");
  const text = document.querySelector(".project-summary");
  const action = document.querySelector(".project-open").getBoundingClientRect();
  return {
    list: list.scrollHeight <= list.clientHeight, text: text.scrollHeight <= text.clientHeight,
    page: document.documentElement.scrollHeight <= innerHeight, action: action.bottom <= innerHeight && action.right <= innerWidth * .44,
  };
});
const fits = { list: true, text: true, page: true, action: true };

describe("A project opened in the list", { concurrency: 4 }, () => {
  for (const [slug, scroll] of [["vinskal", 0], ["ridu-station", 0], ["nightline-90", 2000]]) {
    test(`${slug} rises from where it was clicked to the top of the list, and goes back there`, async t => {
      const page = await open(t);
      const devtools = await page.context().newCDPSession(page);
      await devtools.send("Animation.enable");
      await devtools.send("Animation.setPlaybackRate", { playbackRate: .3 });
      await page.locator(".specimens").evaluate((el, y) => { el.scrollTop = y; }, scroll);
      const before = { top: await top(label(page, slug)), scrolled: await scrolled(page) };
      const pinned = await page.locator(".projects-head").evaluate(el => Math.round(el.getBoundingClientRect().bottom));
      await page.evaluate(slug => {
        const label = document.querySelector(`.specimen-label[href="/work/${slug}/"]`);
        window.tops = [];
        (function look() {
          window.tops.push(label.getBoundingClientRect().top);
          requestAnimationFrame(look);
        })();
      }, slug);

      await label(page, slug).click();
      await openedAt(page, slug);
      assert.equal(await top(label(page, slug)), pinned);
      const tops = await page.evaluate(() => window.tops);
      assert.ok(Math.abs(tops[0] - before.top) <= 1);
      assert.ok(tops.every((y, i) => !i || y <= tops[i - 1] + .5), tops.join());
      if (before.top > pinned) assert.ok(tops.some(y => y < before.top - 1 && y > pinned + 1), tops.join());
      assert.equal(new URL(page.url()).pathname, "/work/");

      const others = page.locator(`.specimens li:not([data-open=true])`);
      assert.ok(await others.evaluateAll(all => all.every(li => li.inert && li.ariaHidden === "true" && !li.querySelector(".specimen-label").checkVisibility({ visibilityProperty: true }))));

      await page.getByRole("button", { name: `Close ${articles[slug].title}`, exact: true }).click();
      await closed(page);
      assert.deepEqual({ top: await top(label(page, slug)), scrolled: await scrolled(page) }, before);
      assert.ok(await focused(label(page, slug)));
      assert.ok(await page.locator(".specimens li").evaluateAll(all => all.every(li => !li.inert && getComputedStyle(li.firstElementChild).opacity === "1")));
    });
  }

  test("the number gives way to a close button, and the keyboard goes from it to the article and back out with Escape", async t => {
    const page = await open(t);
    const number = row(page, "ridu-station").locator(".specimen-number");
    const arrow = row(page, "ridu-station").locator(".specimen-arrow");
    const close = page.getByRole("button", { name: "Close Ridu Station" });
    const link = page.getByRole("link", { name: "Open article" });
    for (const key of ["Enter", " "]) {
      assert.equal(await close.count(), 0);
      await label(page, "ridu-station").focus();
      assert.equal(await label(page, "ridu-station").getAttribute("aria-expanded"), "false");
      await page.keyboard.press(key);
      assert.ok(await focused(close));
      await openedAt(page, "ridu-station");
      assert.deepEqual(await Promise.all([number, arrow].map(el => el.evaluate(el => getComputedStyle(el).opacity))), ["0", "0"]);
      const { width, height } = await close.boundingBox();
      assert.ok(width >= 44 && height >= 44);
      assert.equal(await close.evaluate(el => getComputedStyle(el).outlineStyle), "solid");

      await page.keyboard.press("Tab");
      assert.ok(await focused(link));
      await page.keyboard.press("Shift+Tab");
      assert.ok(await focused(close));
      await page.keyboard.press("Escape");
      await closed(page);
      assert.ok(await focused(label(page, "ridu-station")));
      assert.equal(await number.evaluate(el => getComputedStyle(el).opacity), "1");
    }
  });

  test("a held Enter opens a project without closing it again", async t => {
    const page = await open(t);
    await label(page, "corp").focus();
    for (let i = 0; i < 6; i++) await page.keyboard.down("Enter");
    await page.keyboard.up("Enter");
    await openedAt(page, "corp");
  });

  test("the details say what the project is, and its link opens the article", async t => {
    const page = await open(t);
    await label(page, "corp").click();
    await openedAt(page, "corp");
    assert.deepEqual(await page.locator(".project-facts > div").evaluateAll(all => all.map(el => [...el.children].map(({ textContent }) => textContent))), [
      ["Role", "Design & engineering"], ["Category", "Experiments"],
      ["Scope", "Scheduling, agent conversations, ticketing and releases"], ["Year", "2026"],
    ]);
    assert.equal(await page.locator(".project-summary").innerText(), articles.corp.summary);
    assert.equal(await page.locator(".project-lock").count(), 0);
    const list = await page.locator(".specimens").boundingBox();
    const link = await page.getByRole("link", { name: "Open article" }).boundingBox();
    assert.ok(link.x + link.width > list.x + list.width * .85 && link.y + link.height > list.y + list.height * .9);
    await page.getByRole("link", { name: "Open article" }).click();
    await page.waitForURL(origin + "/work/corp/");
  });

  test("a locked project opens in place, says so, and its link leads to the lock", async t => {
    const page = await open(t, { routes: { "project:corp": { locked: true, note: "" }, "project:wirt-dash": { locked: false, note: "", unwritten: true } } });
    for (const [slug, name, locked] of [["cyberworlds", "Open article", true], ["wirt-dash", "View project", false], ["corp", "Open article", true]]) {
      await label(page, slug).click();
      await openedAt(page, slug);
      assert.equal(await page.locator(".project-actions").getByText("Locked", { exact: true }).count(), locked ? 1 : 0, slug);
      assert.equal(await page.getByRole("link", { name }).getAttribute("href"), `/work/${slug}/`);
      if (slug === "corp") break;
      await page.keyboard.press("Escape");
      await closed(page);
    }
    await page.getByRole("link", { name: "Open article" }).click();
    await page.waitForURL(origin + "/work/corp/");
  });

  test("a click with a modifier still opens a tab, from the row and from the details", async t => {
    const page = await open(t);
    const opens = async link => {
      const [tab] = await Promise.all([page.context().waitForEvent("page"), link.click({ modifiers: ["ControlOrMeta"] })]);
      await tab.waitForURL(origin + "/work/vinskal/");
      await tab.close();
    };
    await opens(label(page, "vinskal"));
    assert.equal(await details(page).count(), 0);
    await label(page, "vinskal").click();
    await openedAt(page, "vinskal");
    await opens(page.getByRole("link", { name: "Open article" }));
    await openedAt(page, "vinskal");
  });

  test("the stage keeps to the open project until the pointer moves after it closes", async t => {
    const page = await open(t);
    await label(page, "seoulwalk").click();
    await openedAt(page, "seoulwalk");
    for (const [x, y] of [[300, 300], [300, 700], [1000, 500], [5, 5]]) {
      await page.mouse.move(x, y);
      await page.waitForTimeout(90);
      assert.equal(await active(page), "/work/seoulwalk/");
    }
    await page.getByRole("button", { name: "Close SeoulWalk" }).click();
    await closed(page);
    assert.equal(await active(page), "/work/seoulwalk/");
    await label(page, "corp").hover();
    await page.waitForFunction(() => document.querySelector(".specimens li[data-active=true] .specimen-preview").getAttribute("href") === "/work/corp/");
  });

  test("closing and opening in the middle of a move never jumps, and settles on the last one asked for", async t => {
    const page = await open(t);
    await page.evaluate(() => {
      const label = document.querySelector('.specimen-label[href="/work/seoulwalk/"]');
      window.steps = [];
      let last;
      requestAnimationFrame(function look(now) {
        const { top } = label.getBoundingClientRect();
        if (last) window.steps.push(Math.abs(top - last.top) / Math.max(16, now - last.now));
        last = { top, now };
        requestAnimationFrame(look);
      });
    });
    await label(page, "seoulwalk").click();
    for (const wait of [40, 90, 260, 180, 70, 300, 30]) {
      await page.waitForTimeout(wait);
      await page.evaluate(() => {
        const row = document.querySelector('.specimens li:has(.specimen-preview[href="/work/seoulwalk/"])');
        row.querySelector(row.dataset.open === "true" ? ".specimen-close" : ".specimen-label").click();
      });
    }
    await closed(page);
    const fastest = Math.max(...await page.evaluate(() => window.steps));
    assert.ok(fastest > .5 && fastest < 8, `${fastest}px a millisecond`);
    await label(page, "seoulwalk").click();
    await openedAt(page, "seoulwalk");
    await page.keyboard.press("Escape");
    await page.waitForTimeout(60);
    await label(page, "seoulwalk").click();
    await openedAt(page, "seoulwalk");
    await page.keyboard.press("Escape");
    await closed(page);
    assert.ok(await page.locator(".specimens li").evaluateAll(all => all.every(li => !li.inert && getComputedStyle(li.firstElementChild).opacity === "1")));
  });

  test("a category closes the open project and lists its own, and Escape in the menu closes only the menu", async t => {
    const page = await open(t);
    const trigger = page.getByRole("button", { name: /^Category: / });
    const pick = async name => {
      await trigger.click();
      await page.getByRole("menuitemradio", { name, exact: true }).click();
    };
    for (const [category, slugs] of [["Products", ["vinskal", "kslop"]], ["Experiments", ["corp", "cyberworlds", "nightline-90", "wirt-dash"]], ["All", null], ["All", null]]) {
      const slug = await page.locator(".specimens li[aria-hidden=false] .specimen-label").last().evaluate(el => el.getAttribute("href").split("/")[2]);
      await label(page, slug).click();
      await openedAt(page, slug);
      await trigger.press("ArrowDown");
      await page.keyboard.press("Escape");
      assert.equal(await details(page).count(), 1);
      await pick(category);
      await closed(page);
      assert.ok(await focused(trigger));
      const listed = await page.locator(".specimens li[aria-hidden=false] .specimen-label").evaluateAll(all => all.map(el => el.getAttribute("href").split("/")[2]));
      if (slugs) assert.deepEqual(listed, slugs);
      else assert.equal(listed.length, 11);
      assert.equal(await page.locator(".specimens li[data-open=true]").count(), 0);
    }
  });

  test("a window made narrow gives up the open project for the cards, with the keyboard still on it", async t => {
    const page = await open(t);
    await label(page, "thorddd").click();
    await openedAt(page, "thorddd");
    await page.setViewportSize({ width: 880, height: 870 });
    await details(page).waitFor({ state: "detached" });
    assert.equal(await page.locator(".specimen-preview").evaluateAll(all => all.filter(el => el.checkVisibility({ visibilityProperty: true })).length), 11);
    assert.ok(await focused(label(page, "thorddd")));
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
    await page.setViewportSize(MACBOOKS[0]);
    await page.locator(".specimens li[data-active=true]").waitFor();
    assert.equal(await page.locator(".specimens li:not([inert])").count(), 11);
    await label(page, "corp").click();
    await openedAt(page, "corp");
  });

  test("reduced motion opens and closes at once", async t => {
    const page = await open(t, { reducedMotion: "reduce" });
    await page.locator(".specimens").evaluate(el => { el.scrollTop = 300; });
    const before = [await top(label(page, "cyberworlds")), await scrolled(page)];
    const moving = () => page.evaluate(() => document.querySelector(".specimens").getAnimations({ subtree: true }).length);
    await label(page, "cyberworlds").click();
    await details(page).waitFor();
    assert.equal(await moving(), 0);
    assert.equal(await top(label(page, "cyberworlds")), await page.locator(".projects-head").evaluate(el => Math.round(el.getBoundingClientRect().bottom)));
    await page.keyboard.press("Escape");
    await details(page).waitFor({ state: "detached" });
    assert.equal(await moving(), 0);
    assert.deepEqual([await top(label(page, "cyberworlds")), await scrolled(page)], before);
  });

  test("on a phone a card goes straight to its article", async t => {
    const page = await open(t, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    assert.equal(await page.getByRole("button", { name: /^Close/ }).count(), 0);
    await label(page, "corp").tap();
    await page.waitForURL(origin + "/work/corp/");
  });

  const sentence = "Mammoth windmills hummed warmly amid Wyoming meadows, while WWII museum women swam home among mammal mummies. ";
  const cut = text => text.slice(0, LIMIT - 1).trimEnd().padEnd(LIMIT, "m");
  const prose = `${articles.corp.lead} `.repeat(9);
  const filled = {
    "two paragraphs": cut(prose.slice(0, 400).trim() + "\n\n" + prose),
    "wide words": cut(sentence.repeat(9)),
    capitals: cut(prose.toUpperCase()),
    "wide words in two paragraphs": cut(sentence.repeat(4).trim() + "\n\n" + sentence.repeat(6)),
    "one unbroken word": "W".repeat(LIMIT),
  };
  const fullSize = ["two paragraphs", "wide words", "capitals"];
  for (const viewport of MACBOOKS) test(`a summary at the limit fits beside its facts and link at ${viewport.width}×${viewport.height}, with nothing to scroll`, async t => {
    for (const [name, summary] of Object.entries(filled)) {
      assert.equal(summary.length, LIMIT, name);
      const page = await open(t, {
        viewport, reducedMotion: "reduce", routes: {}, edits: Object.fromEntries(["seoulwalk", "vinskal", "thorddd"].map(slug => [slug, { summary }])),
      });
      for (const slug of ["seoulwalk", "vinskal", "thorddd"]) {
        await label(page, slug).click();
        await details(page).waitFor();
        assert.equal((await page.locator(".project-summary").innerText()).replace(/\s+/g, ""), summary.replace(/\s+/g, ""));
        assert.deepEqual(await overflow(page), fits, `${name} in ${slug}`);
        if (fullSize.includes(name)) assert.equal(await page.locator(".project-summary").evaluate(el => getComputedStyle(el).fontSize), "15px", `${name} in ${slug}`);
        await page.keyboard.press("Escape");
        await details(page).waitFor({ state: "detached" });
      }
    }
  });

  test("a window too short for the text scrolls to the link", async t => {
    const page = await open(t, { viewport: { width: 1100, height: 480 }, edits: { corp: { summary: filled["two paragraphs"] } }, routes: {} });
    await label(page, "corp").click();
    await openedAt(page, "corp");
    await page.mouse.move(200, 400);
    await page.mouse.wheel(0, 2000);
    await page.waitForFunction(() => document.querySelector(".project-open").getBoundingClientRect().bottom <= innerHeight);
    await page.keyboard.press("Escape");
    await closed(page);
    assert.equal(await page.locator(".specimens li:not([inert])").count(), 11);
  });
});
