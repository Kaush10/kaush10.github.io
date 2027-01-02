// Run after next build. Keep the high-density review images out of the export.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { launchChrome } from "./launch-chrome.mjs";
import { serve } from "./serve-export.mjs";
import { routeDefaults } from "../src/content/locks.mjs";

const slugs = ["vinskal", "corp", "ridu-station", "thorddd", "rr-custom-homes", "thock-co", "seoulwalk", "cyberworlds", "nightline-90", "wirt-dash", "kslop"];
/** This one has an article, and is in no list until the Console says otherwise. */
const articles = [...slugs, "fuhdev"];
const isUnwritten = slug => !!routeDefaults("project:" + slug).unwritten;
/** Every address from before the work moved to /work/. */
const moved = ["", ...articles.map(slug => slug + "/"), "corp/demo/"];
const routes = ["/", "/work/", ...articles.map(slug => `/work/${slug}/`), "/work/corp/demo/", "/links/"];
const shots = resolve(import.meta.dirname, "../.verify-shots");
mkdirSync(shots, { recursive: true });
const server = await serve(resolve(import.meta.dirname, "../out"));
const origin = `http://127.0.0.1:${server.address().port}`;
let browser;
const errors = [];

async function checkFrame(frame) {
  const result = await frame.evaluate(() => ({
    overflow: document.documentElement.scrollWidth - innerWidth,
    broken: [...document.images].filter(img => img.complete && !img.naturalWidth).length,
    missing: /\b(undefined|NaN)\b/.test(document.body.innerText),
  }));
  assert.deepEqual(result, { overflow: 0, broken: 0, missing: false }, frame.url());
}

async function expansions(width) {
  const page = await browser.newPage({ viewport: { width, height: 870 }, deviceScaleFactor: 2 });
  page.on("pageerror", error => errors.push(error.message));
  await page.goto(origin + "/work/", { waitUntil: "networkidle" });
  for (const slug of slugs) {
    await page.locator(`.specimen-label[href="/work/${slug}/"]`).click();
    await page.locator(".project-details").waitFor();
    await page.evaluate(() => Promise.all(document.querySelector(".specimens").getAnimations({ subtree: true })
      .filter(({ effect }) => effect.getComputedTiming().endTime < 5000).map(({ finished }) => finished.catch(() => {}))));
    assert.deepEqual(await page.evaluate(() => {
      const list = document.querySelector(".specimens");
      const link = document.querySelector(".project-open");
      return [list.scrollHeight - list.clientHeight, link.getBoundingClientRect().bottom < innerHeight, link.getAttribute("href")];
    }), [0, true, `/work/${slug}/`], `${slug} at ${width}×870`);
    await checkFrame(page.mainFrame());
    await page.screenshot({ path: resolve(shots, `qa-${width}-work-${slug}-open.png`) });
    await page.keyboard.press("Escape");
    await page.locator(".project-details").waitFor({ state: "detached" });
  }
  await page.close();
  console.log(`${slugs.length} projects open in the list at ${width}×870 with nothing to scroll.`);
}

async function verify(mobile) {
  const size = mobile ? "mobile" : "desktop";
  const page = await browser.newPage({
    viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 960 },
    deviceScaleFactor: 2, isMobile: mobile, hasTouch: mobile,
  });
  page.setDefaultTimeout(10000);
  page.on("console", msg => { if (msg.type() === "error") errors.push(msg.text()); });
  page.on("pageerror", error => errors.push(error.message));
  page.on("response", res => { if (res.status() >= 400) errors.push(res.status() + " " + res.url()); });
  page.on("request", req => {
    const url = new URL(req.url());
    if (/^https?:$/.test(url.protocol) && url.origin !== origin) errors.push("Unexpected request to " + url.origin);
  });
  const button = name => page.getByRole("button", { name, exact: true });

  for (const path of routes) {
    const name = path.split("/").filter(Boolean).at(-1) || "home";
    const shot = (tag = "", fullPage = false) => page.screenshot({
      path: resolve(shots, `qa-${size}-${name}${tag}.png`), fullPage,
    });
    await page.goto(origin + path);
    await page.evaluate(async () => {
      await document.fonts.ready;
      for (const image of document.images) image.loading = "eager";
      await Promise.all([...document.images].map(image => image.decode()));
    });
    if (name === "ridu-station") {
      await page.locator(".ridu-phone video").scrollIntoViewIfNeeded();
      await page.waitForFunction(() => document.querySelector(".ridu-phone video").currentTime > 0);
      await page.evaluate(() => scrollTo(0, 0));
    }
    await page.waitForTimeout(800);
    for (const frame of page.frames()) await checkFrame(frame);
    if (["home", "work", "links"].includes(name)) assert.equal(await page.locator('a[href="/work/fuhdev/"]').count(), 0, `${path} lists Fuh You Dev Tycoon`);
    await shot();
    if (name === "home") {
      assert.equal(await page.locator(".preview-link").count(), slugs.length);
      await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
      await page.waitForTimeout(1200);
      await shot("-strip");
    }
    if (name === "work") {
      for (const [category, count] of [["Products", 2], ["Apps & Tools", 3], ["Web & Client", 2], ["Experiments", 4], ["All", slugs.length]]) {
        await page.getByRole("button", { name: /^Category: / }).click();
        await page.getByRole("menuitemradio", { name: category, exact: true }).click();
        await page.waitForFunction(count => document.querySelectorAll(".specimens li[aria-hidden=false]").length === count, count);
      }
    }
    if (articles.includes(name)) {
      assert.equal(await page.locator(".article-end a").count(), 2);
      // An unwritten one is all pictures. The rest are read.
      assert.equal(await page.locator(".pictures figure").count() > 0, isUnwritten(name));
      assert.equal(await page.locator(".article-lead, .chapter-copy, .spec-strip").count() === 0, isUnwritten(name));
      await page.evaluate(async () => {
        for (const node of document.querySelectorAll(".plate,.chapter-copy")) {
          node.scrollIntoView({ block: "center" });
          await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
        }
        scrollTo(0, 0);
      });
      await page.waitForTimeout(850);
      await shot("-full", true);
    }
    if (name === "corp") {
      const launch = page.getByRole("link", { name: "Open Corp Workspace ↗" });
      assert.equal(await launch.getAttribute("href"), "/work/corp/demo/");
    }
    if (name === "demo") {
      const frame = page.frames()[1];
      const loaded = await frame.evaluate(() => performance.timeOrigin);
      for (const [label, route] of [["Agents", mobile ? "people" : "S59"], ["Work", "work"], ["Releases", "releases"], ["Now", "now"]]) {
        await button(label).click();
        await frame.waitForURL(url => decodeURIComponent(url.hash).endsWith("/" + route));
        await page.waitForTimeout(700);
        await checkFrame(frame);
        await shot("-" + label);
      }
      assert.equal(await frame.evaluate(() => performance.timeOrigin), loaded);
      if (mobile) assert.equal(await frame.locator('[data-page="now"]').evaluate(el => el.getBoundingClientRect().left), 0);
      await button("Play tour").click();
      await page.getByRole("button", { name: "Work", pressed: true }).waitFor({ timeout: 13000 });
      await button("Pause").click();
    }
    if (name === "thorddd") {
      assert.equal(await page.locator("article .plate img").count(), 2);
      assert.equal(await page.locator("article video, article iframe, #demo").count(), 0);
      assert.ok(await page.locator('article a[href="https://github.com/Kaush10/ThorDDD"]').isVisible());
    }
    if (name === "ridu-station") {
      const stage = page.locator("#demo");
      await stage.locator(".ridu-chapters button").nth(3).click();
      await page.waitForFunction(() => !document.querySelector("#demo [aria-busy=true]"));
      await stage.evaluate(el => el.scrollIntoView({ block: "center" }));
      await shot("-chapter");
      await button("Expand ↗").click();
      await button("Exit fullscreen").waitFor();
      await checkFrame(page.mainFrame());
      await shot("-fullscreen");
      await button("Exit fullscreen").click();
    }
    if (name === "vinskal") {
      await page.locator(".plate").first().click();
      await page.getByRole("dialog").getByText("01 / 04").waitFor();
      await page.keyboard.press("ArrowRight");
      await page.getByRole("dialog").getByText("02 / 04").waitFor();
      await page.waitForTimeout(400);
      await shot("-inspector");
      await page.keyboard.press("Escape");
      await page.getByRole("dialog").waitFor({ state: "hidden" });
    }
    if (name === "wirt-dash") {
      const stage = page.locator("#demo");
      const video = stage.locator("video");
      assert.equal(await stage.locator("iframe, video[controls]").count(), 0);
      assert.equal(await stage.getByRole("link").count(), 1);
      assert.equal(await stage.getByRole("link", { name: "Play Wirt Dash ↗", exact: true }).getAttribute("href"), "/wirt-dash/");
      assert.equal(await video.getAttribute("poster"), `/prints/${name}-alt.webp`);
      await stage.evaluate(el => el.scrollIntoView({ block: "center" }));
      await page.waitForFunction(() => document.querySelector("#demo video").currentTime > 1);
      await shot("-playing");
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.waitForFunction(() => document.querySelector("#demo video").paused);
      await stage.getByRole("button", { name: "Play gameplay preview" }).click();
      await page.waitForFunction(() => !document.querySelector("#demo video").paused);
      await stage.getByRole("button", { name: "Pause gameplay preview" }).click();
      await shot("-paused");
      await page.emulateMedia({ reducedMotion: "no-preference" });
    }
    if (name === "links") await shot("-full", true);
    console.log(size, path, errors.length, "errors");
  }
  await page.close();
}

/** With scripts the query and hash come along, and the old address leaves no step to go back to. Without them the page still moves. */
async function redirects() {
  for (const javaScriptEnabled of [true, false]) {
    const context = await browser.newContext({ javaScriptEnabled });
    const page = await context.newPage();
    for (const path of moved) {
      await page.goto(origin + "/links/");
      const tail = javaScriptEnabled ? "?from=old#demo" : "";
      const html = await (await context.request.get(`${origin}/projects/${path}`)).text();
      assert.ok(html.includes(`<link rel="canonical" href="https://kaushrajesh.com/work/${path}">`), path);
      await page.goto(`${origin}/projects/${path}${tail}`, { waitUntil: "commit" });
      await page.waitForURL(`${origin}/work/${path}${tail}`, { waitUntil: "commit" });
      if (!javaScriptEnabled) continue;
      await page.goBack({ waitUntil: "commit" });
      await page.waitForURL(origin + "/links/", { waitUntil: "commit" });
    }
    await context.close();
  }
  console.log(`${moved.length} old /projects/ addresses land on /work/ with their query and hash, and without scripts too.`);
}

try {
  browser = await launchChrome();
  await Promise.all([verify(false), verify(true), redirects(), expansions(1312), expansions(1512)]);
  assert.deepEqual(errors, []);
  console.log(`${2 * routes.length} route checks at 2x. No console, page, HTTP, image or overflow errors.`);
} finally {
  await Promise.all([server[Symbol.asyncDispose](), browser?.close()]);
}
