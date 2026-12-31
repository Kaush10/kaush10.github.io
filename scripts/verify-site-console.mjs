// The lock gate, the Site Console, what it does to the public lists, and the hidden way in, on four screens.
// See site-admin-harness.mjs for the build variables.
import assert from "node:assert/strict";
import { join } from "node:path";
import { admin as origin, api, authenticator, DARK, doorLight, LIGHT, localWorker, serve, site } from "./site-admin-harness.mjs";
import { launchChrome, launchWebKit } from "./launch-chrome.mjs";
import { articles } from "../src/content/article-copy.mjs";

const shots = process.argv[2] || ".verify-shots/console";
/** `screens`, `entrance`, `visibility`, `order`, `unwritten`, `links`, `services`, `drafts`, `filters` or `regressions` runs only that part. */
const part = process.argv[3];
if (part && !["screens", "entrance", "visibility", "order", "unwritten", "links", "services", "drafts", "filters", "regressions"].includes(part)) throw new Error("Unknown check: " + part);
const screens = {
  desktop: { width: 1440, height: 900 },
  "ipad-landscape": { width: 1194, height: 834, touch: true },
  "ipad-portrait": { width: 834, height: 1194, touch: true },
  iphone: { width: 390, height: 844, touch: true },
};
const browser = await launchChrome();
let webkitBrowser;
const errors = [];

/** A page whose site is the export and whose Worker is `env`, with no sockets for another run to hold. */
async function open(env, screen = "desktop", { helpers = true, scale = 2, engine = "chromium" } = {}) {
  const { width, height, touch = false } = screens[screen];
  const targetBrowser = engine === "webkit" ? webkitBrowser : browser;
  const context = await targetBrowser.newContext({
    viewport: { width, height }, deviceScaleFactor: scale, hasTouch: touch, isMobile: touch, reducedMotion: "reduce",
  });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  const label = engine === "chromium" ? screen : `${engine}/${screen}`;
  page.on("pageerror", error => errors.push(`${label}: ${error.message}`));
  // Asking who is signed in answers 401 when nobody is, and the browser logs that by itself. The entrance's
  // shader comes from a CDN this run never reaches.
  page.on("console", message => {
    if (message.type() === "error" && !/status of 401|Unicorn Studio/.test(message.text()) && !/unicorn/.test(message.location().url))
      errors.push(`${label}: ${message.text()}`);
  });
  if (!helpers) await page.addInitScript(() => {
    delete PublicKeyCredential.parseCreationOptionsFromJSON;
    delete PublicKeyCredential.parseRequestOptionsFromJSON;
    delete PublicKeyCredential.prototype.toJSON;
  });
  await serve(page, env);
  const cdp = engine === "chromium" ? await context.newCDPSession(page) : null;
  const button = name => page.getByRole("button", { name, exact: true });
  return {
    page, cdp, button,
    async shoot(name) {
      await page.evaluate(() => document.fonts.ready);
      // Nothing is taken halfway through its fade.
      await page.waitForFunction(() => document.getAnimations().every(({ effect, playState }) =>
        playState !== "running" || effect.getComputedTiming().endTime === Infinity));
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width, `${name} overflows on ${screen}`);
      await page.screenshot({ path: join(shots, `${name}-${screen}@2x.png`) });
    },
    async signIn() {
      await page.goto(origin + "/admin/");
      await page.getByLabel("Admin passphrase").fill(env.ADMIN_SECRET);
      await button("Sign in").click();
      await page.getByRole("heading", { name: "Overview", exact: true }).waitFor();
    },
    async go(name) {
      if (width <= 960) await button("Menu").click();
      await page.getByRole("navigation", { name: "Console" }).getByRole("link", { name }).click();
      await page.getByRole("heading", { level: 1, name, exact: true }).waitFor();
    },
    authenticator: credential => authenticator(cdp, credential),
    touch: (type, x, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] }),
    close: () => context.close(),
  };
}

const card = page => page.locator("section[aria-labelledby=auth-title]");

/** A Worker with one passkey, enrolled by a browser that has no WebAuthn JSON helpers. */
async function enroll() {
  const env = localWorker();
  const { page, button, signIn, authenticator, close } = await open(env, "desktop", { helpers: false });
  const credential = await authenticator();
  await signIn();
  assert.equal(await page.evaluate(() => "parseCreationOptionsFromJSON" in PublicKeyCredential || "toJSON" in PublicKeyCredential.prototype), false);
  await button("Register Passkey on This Device").click();
  await page.getByText("Passkey registered. Use it to sign in next time.").waitFor();
  assert.equal(await button("Register Passkey on This Device").count(), 0);
  await button("Sign out").click();
  await button("Sign in with Passkey").click();
  await page.getByText("Signed in with a passkey", { exact: true }).waitFor();
  assert.deepEqual(await page.evaluate(() => [localStorage.length, sessionStorage.length]), [0, 0]);
  const saved = await credential();
  await close();
  return { env, credential: saved };
}

/** `hasPasskeys: false`: the passphrase leads once the owner asks, and the card's top never moves. */
async function withoutPasskeys(screen) {
  const env = localWorker();
  const { page, button, shoot, go, close } = await open(env, screen);
  let release;
  const held = new Promise(resolve => { release = resolve; });
  await page.route("**/locks", async route => { await held; await route.fallback(); }, { times: 1 });
  await page.goto(origin + "/world/");
  await page.getByText("Checking access…").waitFor();
  const before = await card(page).boundingBox();
  release();
  await button("Owner").waitFor();
  assert.deepEqual(await card(page).boundingBox(), before);
  assert.equal(await page.getByLabel("Admin passphrase").count(), 0);
  assert.equal(await page.getByRole("link", { name: "Open Site Console" }).count(), 0);
  await shoot("gate-locked");
  await button("Owner").press("Enter");
  await page.getByText("No passkey registered yet", { exact: false }).waitFor();
  const after = await card(page).boundingBox();
  assert.equal(after.y, before.y);
  assert.equal(await button("Unlock with Passkey").count(), 0);
  assert.equal(await page.getByLabel("Admin passphrase").isVisible(), true);
  await shoot("gate-passphrase");
  await page.getByLabel("Admin passphrase").fill("wrong");
  await button("Unlock").click();
  await card(page).getByRole("alert").waitFor();
  assert.deepEqual(await card(page).boundingBox(), after);
  await shoot("gate-refused");
  await page.getByRole("link", { name: "Open Site Console" }).click();
  await page.getByText("No passkey registered yet", { exact: false }).waitFor();
  await shoot("sign-in-passphrase");
  await page.getByLabel("Admin passphrase").fill(env.ADMIN_SECRET);
  await button("Sign in").click();
  await button("Register Passkey on This Device").waitFor();
  await page.getByText(/^\d+ ms$/).first().waitFor({ state: "attached" });
  await shoot("overview-setup");
  await go("Access & Passkeys");
  await shoot("access-setup");
  await page.context().clearCookies();
  await page.goto(origin + "/work/fuhdev/");
  await button("Owner").click();
  await page.getByLabel("Admin passphrase").fill(env.ADMIN_SECRET);
  await button("Unlock").click();
  await page.locator(".article-header").waitFor();
  await close();
}

/** `hasPasskeys: true`: the passkey leads, and every workspace is laid out. */
async function withPasskeys(screen) {
  // One each. The Worker refuses a second authenticator whose counter hasn't moved on.
  const { env, credential } = await enroll();
  const { page, button, shoot, go, authenticator, close } = await open(env, screen);
  await authenticator(credential);
  await page.goto(origin + "/world/");
  await button("Owner").waitFor();
  assert.equal(await button("Unlock with Passkey").count(), 0);
  const before = await card(page).boundingBox();
  await button("Owner").click();
  await button("Unlock with Passkey").waitFor();
  assert.equal(await page.getByLabel("Admin passphrase").isVisible(), false);
  await shoot("gate-passkey");
  await page.getByText("Use admin passphrase").click();
  await page.getByLabel("Admin passphrase").waitFor();
  assert.equal((await card(page).boundingBox()).y, before.y);
  await shoot("gate-passkey-fallback");
  await page.goto(origin + "/admin/");
  await button("Sign in with Passkey").waitFor();
  await shoot("sign-in-passkey");
  await button("Sign in with Passkey").click();
  await page.getByRole("heading", { name: "Overview", exact: true }).waitFor();
  await page.getByText(/^\d+ ms$/).first().waitFor({ state: "attached" });
  await shoot("overview");
  if (screens[screen].width <= 960) {
    await button("Menu").click();
    await page.getByRole("navigation", { name: "Console" }).waitFor();
    await shoot("drawer");
    await page.keyboard.press("Escape");
  }
  await go("Access & Passkeys");
  await page.getByText("This session", { exact: true }).waitFor();
  await shoot("access");
  await go("Pages");
  await shoot("pages");
  await page.evaluate(() => { location.hash = "pages/fuhdev"; });
  await page.locator(".route:focus").getByText("Private", { exact: true }).first().waitFor();
  await shoot("pages-fuhdev");
  await page.getByRole("group", { name: "Filter" }).getByRole("button", { name: /^Unwritten/ }).click();
  await page.evaluate(() => scrollTo(0, 0));
  await shoot("pages-unwritten");
  await page.keyboard.press("Control+k");
  await shoot("palette");
  await page.keyboard.type("fuh");
  await shoot("palette-fuhdev");
  await page.keyboard.press("Escape");
  await go("Articles");
  await page.getByLabel("Summary").fill("A workspace for daily priorities.");
  await page.evaluate(() => scrollTo(0, 0));
  await shoot("articles");
  await page.evaluate(() => { location.hash = "articles/wirt-dash"; });
  await page.locator(".mode[data-unwritten]").waitFor();
  await page.getByText("Unwritten (Pics only)", { exact: true }).waitFor();
  await page.evaluate(() => scrollTo(0, 0));
  await shoot("articles-unwritten");
  await go("World Games");
  await shoot("games");
  await go("CD Rack");
  await page.getByText("Night shift").waitFor();
  await shoot("rack");
  // Only a locked route checks the cookie and restores the quick sheet after a page load.
  await page.goto(origin + "/work/cyberworlds/");
  await page.locator(".article-header").waitFor();
  await page.keyboard.press("Control+Shift+Period");
  await page.getByRole("switch", { name: "Lock /work/cyberworlds/" }).waitFor();
  await page.getByText("Connected", { exact: true }).waitFor();
  await shoot("quick-sheet");
  await close();
}

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

/** Every way in, and everything that must not be one. */
async function entrance(screen) {
  const { page, cdp, button, signIn, touch, close } = await open(localWorker(), screen, { scale: 1 });
  const tap = async (x, y) => {
    if (!screens[screen].touch) return page.mouse.click(x, y);
    await touch("touchStart", x, y);
    await touch("touchEnd");
  };
  const down = (x, y) => screens[screen].touch ? touch("touchStart", x, y) : page.mouse.move(x, y).then(() => page.mouse.down());
  const move = (x, y) => screens[screen].touch ? touch("touchMove", x, y) : page.mouse.move(x, y);
  const up = () => screens[screen].touch ? touch("touchEnd") : page.mouse.up();
  /** The middle of the face at the top left. */
  const back = async () => {
    const { x, y, width, height } = await page.locator("[data-home-mark]:not(footer *)").boundingBox();
    assert.ok(x < 120 && y < 80, "the way home has left the corner");
    return [x + width / 2, y + height / 2];
  };
  const visit = async path => {
    await page.goto(origin + path, { waitUntil: "load" });
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
  };
  const console_ = () => page.waitForURL(origin + "/admin/");

  // Signed out, each way in leads to the sign-in.
  for (const path of ["/", "/work/", "/work/corp/", "/about/", "/links/", "/world/"]) {
    await visit(path);
    const at = path === "/" ? [28, 24] : await back();
    await down(...at);
    await console_();
    await up();
    assert.equal(page.url(), origin + "/admin/");
  }
  await visit("/links/");
  await page.keyboard.press("Meta+Shift+Period");
  await console_();
  await visit("/");
  for (let i = 0; i < 5; i++) await tap(28, 24);
  await console_();

  // An ordinary visitor's tap goes home. Four taps, a drag and a hold elsewhere do nothing.
  await visit("/links/");
  await tap(...await back());
  await page.waitForURL(origin + "/");
  await wait(2100);
  await visit("/");
  for (let i = 0; i < 4; i++) await tap(28, 24);
  await wait(2100);
  await tap(28, 24);
  await down(28, 24);
  await move(28, 44);
  assert.equal(await page.locator(".entrance-ring").count(), 0);
  await wait(1000);
  await up();
  const { width, height } = screens[screen];
  await down(width / 2, height / 2);
  await wait(1000);
  await up();
  assert.equal(page.url(), origin + "/");

  // Signed in, a hold opens the sheet over the page, and letting go doesn't follow the link.
  await signIn();
  await visit("/work/cyberworlds/");
  await page.locator(".article-header").waitFor();
  // Every frame of the ring, by its own clock, so a busy machine can't blur the timing.
  const frames = page.evaluate(() => new Promise(done => {
    const seen = [];
    requestAnimationFrame(function look() {
      const el = document.querySelector(".entrance-ring");
      if (el) seen.push([el.getAnimations()[0].currentTime, getComputedStyle(el).opacity]);
      else if (seen.length) return done(seen);
      requestAnimationFrame(look);
    });
  }));
  await down(...await back());
  const shown = await frames;
  assert.ok(shown.every(([time, opacity]) => time > 350 || opacity === "0"), "the ring shows too soon");
  assert.ok(shown.some(([, opacity]) => opacity === "1"), "the ring never shows");
  const sheet = page.getByRole("dialog", { name: "Site Console" });
  await sheet.waitFor();
  await up();
  await wait(150);
  assert.equal(page.url(), origin + "/work/cyberworlds/");
  assert.equal(await sheet.isVisible(), true);
  const toggle = checked => sheet.getByRole("switch", { name: "Lock /work/cyberworlds/", checked });
  async function flip(checked) {
    const saved = page.waitForResponse(response => response.url().endsWith("/admin/locks") && response.request().method() === "PUT");
    await toggle(checked).click();
    assert.ok((await saved).ok());
    await toggle(!checked).waitFor();
  }
  await flip(true);
  await page.keyboard.press("Escape");
  await page.locator('dialog[aria-label="Site Console"]').waitFor({ state: "detached" });
  await page.keyboard.press("Control+Shift+Period");
  await flip(false);
  const logout = Promise.withResolvers();
  await page.route(api + "/admin/logout", async route => {
    await logout.promise;
    await route.fallback();
  });
  await Promise.all([page.waitForRequest("**/admin/logout"), button("Sign out").click()]);
  await page.keyboard.press("Control+Shift+Period");
  await sheet.getByText("Connected", { exact: true }).waitFor();
  logout.resolve();
  await page.locator("[data-door]").getByText("Locked", { exact: true }).waitFor();
  assert.equal(await sheet.isVisible(), false);
  assert.deepEqual(await page.evaluate(() => [localStorage.getItem("site.passkey"), sessionStorage.getItem("world.studio")]), [null, null]);
  await page.reload();
  await button("Owner").waitFor();
  await cdp.detach();
  await close();
}

/** /about/'s light mode inverts the page, but not its door, which has a light mode of its own. Then what is behind it fades in. */
async function lightAbout() {
  const env = localWorker();
  const { page, shoot, signIn, go, button, close } = await open(env);
  await signIn();
  await go("Pages");
  await page.getByRole("switch", { name: "Lock About" }).click();
  await page.getByText("About is locked.", { exact: true }).waitFor();
  await button("Sign out").click();
  await button("Sign in").waitFor();
  await page.addInitScript(() => localStorage.setItem("theme", "light"));
  await page.goto(origin + "/about/");
  await button("Owner").waitFor();
  await shoot("gate-about-light");
  assert.deepEqual(await doorLight(page), LIGHT);
  const pull = to => button(`Switch to ${to} mode`).press("Enter");
  await pull("dark");
  assert.deepEqual(await doorLight(page), DARK);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  // By the fade's own clock, so a busy machine can't blur it.
  const grounds = await page.evaluate(() => {
    const door = document.querySelector("[data-door]");
    // Its arrival is over by the time anyone pulls the lamp.
    for (const arrival of door.getAnimations()) arrival.finish();
    document.querySelector(".theme-lamp").click();
    const fades = door.getAnimations();
    const steps = [0, 70, 140, 210].map(time => {
      for (const fade of fades) { fade.pause(); fade.currentTime = time; }
      return Number(getComputedStyle(door).backgroundColor.match(/\d+/)[0]);
    });
    for (const fade of fades) fade.finish();
    return steps;
  });
  assert.ok(grounds[0] === 0 && grounds[3] < 238 && grounds.every((ground, i) => !i || ground > grounds[i - 1]), `the door's ground goes ${grounds}`);
  assert.deepEqual(await doorLight(page), LIGHT);
  await button("Owner").click();
  await page.getByLabel("Admin passphrase").fill(env.ADMIN_SECRET);
  const faded = page.waitForFunction(() => document.body.getAnimations().some(a => a.effect.getTiming().duration === 280), null, { polling: "raf" });
  await button("Unlock").click();
  await faded;
  await page.locator(".hero").waitFor();
  assert.notEqual(await page.evaluate(() => getComputedStyle(document.documentElement).filter), "none");
  await close();
}

/** What the Console changes shows on the public lists without a build, and a hidden page never shows on its way out. */
async function visibility() {
  const env = localWorker();
  const console_ = await open(env);
  const visitor = await open(env, "desktop", { scale: 1 });
  const { page } = console_;
  const { page: guest } = visitor;
  const link = slug => guest.locator(`:is(.preview-link, .specimen-label)[href="/work/${slug}/"]`);
  await guest.addInitScript(() => {
    window.flashes = 0;
    window.shift = 0;
    new MutationObserver(() => { if (document.querySelector('a[href="/work/fuhdev/"]')) window.flashes++; }).observe(document, { childList: true, subtree: true });
    new PerformanceObserver(list => { for (const entry of list.getEntries()) window.shift += entry.value; }).observe({ type: "layout-shift", buffered: true });
  });
  // Held back, then answered. The front page starts from the defaults, and the index waits behind its gate.
  const listed = list => guest.locator(list).evaluateAll(links => links.map(link => link.getAttribute("href")));
  for (const [path, list, early] of [["/", ".preview-link", 11], ["/work/", ".specimen-label", 0]]) {
    let release;
    const held = new Promise(resolve => { release = resolve; });
    await guest.route("**/locks", async route => { await held; await route.fallback(); }, { times: 1 });
    const html = await (await guest.goto(site + path, { waitUntil: "load" })).text();
    assert.ok(!html.includes('href="/work/fuhdev/"'), `${path} is exported with a link to Fuh You Dev Tycoon`);
    await wait(400);
    assert.equal((await listed(list)).length, early, path);
    const answered = guest.waitForResponse("**/locks");
    release();
    await answered;
    await guest.locator(list).nth(10).waitFor();
    await wait(300);
    const after = await listed(list);
    assert.ok(after.length === 11 && after.includes("/work/kslop/") && !after.includes("/work/fuhdev/"), path);
    assert.equal(await guest.evaluate(() => window.flashes), 0, path);
    if (early) assert.equal(await guest.evaluate(() => window.shift), 0, path);
  }
  const counter = () => guest.getByRole("status").innerText();
  assert.match(await counter(), /^11 \/ 11/);

  await console_.signIn();
  const dot = page.locator('#console-nav [title="Unsaved changes"]');
  /** The Console says it is saved, and the public page hears about it when it is looked at again. */
  const told = async text => {
    await page.getByRole("status").getByText(text, { exact: true }).waitFor();
    const answered = guest.waitForResponse("**/locks");
    await guest.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await answered;
  };
  const toggle = (name, checked) => page.getByRole("switch", { name, exact: true, checked });

  // From the keyboard alone: to the page's row, by any part of its name.
  await page.keyboard.press("Meta+k");
  await page.keyboard.type("dev tyc");
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => document.activeElement.id === "pages/fuhdev");
  assert.equal(await page.evaluate(() => location.hash), "#pages/fuhdev");
  await page.keyboard.press("Meta+k");
  await page.keyboard.press("Meta+k");
  await page.getByRole("dialog").waitFor({ state: "detached" });
  await page.waitForFunction(() => document.activeElement.id === "pages/fuhdev");

  await toggle("Show Fuh You Dev Tycoon in Work", false).click();
  await told("Fuh You Dev Tycoon shows in Work.");
  await link("fuhdev").waitFor();
  assert.match(await counter(), /^12 \/ 12/);
  await link("fuhdev").hover();
  await guest.locator('li[data-active="true"] .specimen-label[href="/work/fuhdev/"]').waitFor();
  // The one on the stage goes, and the stage moves on to one that is still listed.
  await page.locator(".route", { hasText: "/work/fuhdev/" }).getByRole("button", { name: "Private", exact: true }).click();
  await told("Fuh You Dev Tycoon is private.");
  await link("fuhdev").waitFor({ state: "detached" });
  await guest.locator('li[data-active="true"] .specimen-label[href="/work/vinskal/"]').waitFor();
  assert.match(await counter(), /^11 \/ 11/);

  // Two of two in a category go, so the category goes with them.
  const products = page.getByRole("group", { name: "Vinskal preset" }).getByRole("button", { name: "Unlisted", exact: true });
  await products.click();
  await told("Vinskal is unlisted.");
  await page.keyboard.press("Meta+k");
  await page.keyboard.type("kslop private");
  await page.keyboard.press("Enter");
  await told("kslop is private.");
  await guest.locator(".specimen-label").nth(8).waitFor();
  await guest.waitForFunction(() => document.querySelectorAll(".specimen-label").length === 9);
  assert.deepEqual(await guest.locator(".specimen-number").allInnerTexts(), Array.from({ length: 9 }, (_, i) => "0" + (i + 1)));
  await guest.getByRole("button", { name: /^Category: / }).click();
  assert.equal(await guest.getByRole("menuitemradio", { name: "Products", exact: true }).count(), 0);
  await guest.keyboard.press("Escape");

  // Rooms leave the nav, there and on the front page.
  await toggle("Show World in Nav", true).click();
  await told("World is hidden from Nav.");
  await guest.locator('.site-header a[href="/world/"]').waitFor({ state: "detached" });
  await guest.goto(site + "/");
  await guest.waitForFunction(() => document.querySelectorAll(".preview-link").length === 9 && !document.querySelector('header a[href="/world/"]'));

  // A refused change is taken back.
  await page.route("**/admin/locks", route => route.abort(), { times: 1 });
  await toggle("Show Corp in Landing", true).click();
  await page.getByText(/Couldn’t reach the Worker/).waitFor();
  await toggle("Show Corp in Landing", true).waitFor();
  assert.deepEqual(errors.splice(0), ["desktop: Failed to load resource: net::ERR_FAILED"]);
  // The filter keeps a row that stops matching until it is asked again.
  await page.getByRole("group", { name: "Filter" }).getByRole("button", { name: /^Hidden/ }).click();
  await page.waitForFunction(() => location.hash === "#pages" && document.querySelectorAll(".route").length === 4);
  await page.getByRole("button", { name: "Reset visibility to defaults" }).click();
  await console_.button("Confirm reset").click();
  await told("Every page is back to its defaults.");
  assert.equal(await page.locator(".route").count(), 4);
  await guest.waitForFunction(() => document.querySelectorAll(".preview-link").length === 11 && document.querySelector('header a[href="/world/"]'));
  assert.equal(await link("fuhdev").count(), 0);

  // A draft marks its workspace, warns before the tab goes, and ⌘S saves it.
  await console_.go("Articles");
  assert.equal(await dot.count(), 0);
  await page.getByLabel("Summary").fill("A workspace for daily priorities.");
  await dot.waitFor();
  await page.getByText(/^1 of \d+ fields edited$/).waitFor();
  const warned = page.waitForEvent("dialog");
  const reload = page.reload().catch(() => { /* Stayed. */ });
  const dialog = await warned;
  assert.equal(dialog.type(), "beforeunload");
  await dialog.dismiss();
  await reload;
  await page.keyboard.press("Meta+s");
  await page.getByText("Saved. Live within a minute.").waitFor();
  await dot.waitFor({ state: "detached" });
  await page.getByRole("group", { name: "Unsaved changes" }).waitFor({ state: "detached" });
  await page.getByLabel("Summary").fill("Never mind.");
  await console_.button("Discard").click();
  await console_.button("Confirm discard").click();
  await page.getByRole("group", { name: "Unsaved changes" }).waitFor({ state: "detached" });
  assert.equal(await page.getByLabel("Summary").inputValue(), "A workspace for daily priorities.");
  assert.equal(await dot.count(), 0);
  await visitor.close();
  await console_.close();
}

/** The front page and Work each follow their own order from the Console, with what is hidden taken out, and it all goes back on a reset. */
async function order() {
  const env = localWorker();
  const console_ = await open(env);
  const visitor = await open(env, "desktop", { scale: 1 });
  const { page } = console_;
  const { page: guest } = visitor;
  const defaults = ["vinskal", "corp", "ridu-station", "thorddd", "rr-custom-homes", "thock-co", "seoulwalk", "cyberworlds", "nightline-90", "wirt-dash", "kslop"];
  await guest.addInitScript(() => {
    window.shift = 0;
    new PerformanceObserver(list => { for (const entry of list.getEntries()) window.shift += entry.value; }).observe({ type: "layout-shift", buffered: true });
  });
  const shows = async (path, list, wanted) => {
    if (path) await guest.goto(site + path);
    await guest.waitForFunction(([list, wanted]) => [...document.querySelectorAll(list)].map(link => link.pathname.split("/")[2]).join() === wanted, [list, wanted.join()]);
  };
  const [strip, index] = [".preview-link", ".specimen-label"];
  await shows("/", strip, defaults);
  await shows("/work/", index, defaults);

  await console_.signIn();
  await console_.go("Pages");
  const press = async (name, times = 1) => {
    for (let i = 0; i < times; i++) {
      const saved = page.waitForResponse(response => response.url().endsWith("/admin/locks") && response.request().method() === "PUT");
      await console_.button(name).click();
      assert.ok((await saved).ok());
    }
  };
  // The page that is open follows when it is looked at again.
  await press("Move SeoulWalk in Work up", 6);
  const answered = guest.waitForResponse("**/locks");
  await guest.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await answered;
  const work = ["seoulwalk", ...defaults.filter(slug => slug !== "seoulwalk")];
  await shows("", index, work);
  assert.deepEqual(await guest.locator(".specimen-number").allInnerTexts(), work.map((_, i) => String(i + 1).padStart(2, "0")));
  await shows("/", strip, defaults);

  await press("Move kslop in Landing up", 10);
  await page.getByRole("switch", { name: "Show Vinskal in Landing" }).click();
  await page.getByText("Vinskal is hidden from Landing.", { exact: true }).waitFor();
  const home = ["kslop", ...defaults.slice(1, -1)];
  // The exported page has the default order until the Worker answers.
  const html = await (await guest.goto(site + "/")).text();
  assert.ok(html.indexOf('href="/work/vinskal/"') < html.indexOf('href="/work/kslop/"'));
  await shows("", strip, home);
  assert.equal(await guest.evaluate(() => window.shift), 0);
  await guest.evaluate(() => scrollTo(0, document.body.scrollHeight));
  await guest.locator(strip).first().focus();
  await guest.keyboard.press("ArrowRight");
  assert.equal(await guest.evaluate(() => document.activeElement.pathname), "/work/corp/");

  // Work opens on its first project. A category keeps the order, the numbers and the arrow keys.
  await shows("/work/", index, work);
  await guest.locator('li[data-active="true"] .specimen-label[href="/work/seoulwalk/"]').waitFor();
  const listed = guest.locator(".specimens li[aria-hidden=false]");
  await guest.getByRole("button", { name: /^Category: / }).press("ArrowDown");
  await guest.getByRole("menuitemradio", { name: "Experiments", exact: true }).click();
  await guest.waitForFunction(() => document.querySelectorAll(".specimens li[aria-hidden=false]").length === 4);
  assert.deepEqual(await listed.locator(".specimen-number").allInnerTexts(), ["corp", "cyberworlds", "nightline-90", "wirt-dash"].map(slug => String(work.indexOf(slug) + 1).padStart(2, "0")));
  await listed.first().locator(index).focus();
  await guest.keyboard.press("ArrowDown");
  assert.equal(await guest.evaluate(() => document.activeElement.pathname), "/work/cyberworlds/");
  // The way on from a project is the list's.
  await guest.goto(site + "/work/seoulwalk/");
  await guest.locator('.article-end a:last-child[href="/work/vinskal/"]').waitFor();

  for (const name of ["Landing", "Work"]) {
    await console_.button(`Reset ${name} order`).click();
    await press("Confirm reset");
    await page.getByText(`${name} is back to its default order.`, { exact: true }).waitFor();
  }
  await shows("/", strip, defaults.slice(1));
  await shows("/work/", index, defaults);
  await visitor.close();
  await console_.close();
}

/** Any project turns into its pictures and back, from its row, the palette and its article, and never shows the wrong one first. */
async function unwritten() {
  const env = localWorker();
  const console_ = await open(env);
  const visitor = await open(env, "desktop", { scale: 1 });
  const { page } = console_;
  const { page: guest } = visitor;
  const prose = guest.locator(".article-lead, .chapter-copy");
  const pictures = guest.locator(".pictures figure");
  await guest.addInitScript(() => {
    window.prose = window.pictures = 0;
    new MutationObserver(() => {
      if (document.querySelector(".article-lead, .chapter-copy")) window.prose++;
      if (document.querySelector(".pictures")) window.pictures++;
    }).observe(document, { childList: true, subtree: true });
  });
  /** Loads a project afresh. Only one of its two pages may ever have been in the document. */
  const visit = async (slug, only) => {
    await guest.goto(`${site}/work/${slug}/`);
    await guest.locator(only === "pictures" ? ".pictures" : ".article-lead").waitFor();
    await wait(300);
    assert.equal(await guest.evaluate(other => window[other], only === "pictures" ? "prose" : "pictures"), 0, slug);
  };
  const said = text => page.getByRole("status").getByText(text, { exact: true }).waitFor();
  const heard = async () => {
    const answered = guest.waitForResponse("**/locks");
    await guest.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await answered;
  };

  await visit("wirt-dash", "pictures");
  await visit("vinskal", "prose");
  // The page doesn't need the Worker to know which one it is by default, or that it isn't locked.
  await guest.route("**/locks", route => route.abort());
  await visit("wirt-dash", "pictures");
  await guest.unroute("**/locks");
  errors.splice(0).forEach(error => assert.match(error, /ERR_FAILED/));

  await console_.signIn();
  await console_.go("Pages");
  const filter = page.getByRole("group", { name: "Filter" }).getByRole("button", { name: /^Unwritten/ });
  const row = slug => page.locator(".route", { hasText: `/work/${slug}/` });
  await filter.click();
  assert.deepEqual(await page.locator(".route .name strong").allInnerTexts(), ["Wirt Dash\nPics only", "Fuh You Dev Tycoon\nPics only"]);
  await page.getByRole("group", { name: "Filter" }).getByRole("button", { name: /^All/ }).click();

  await visit("vinskal", "prose");
  await page.getByRole("switch", { name: "Vinskal is unwritten (pics only)", checked: false }).click();
  await said("Vinskal shows only its pictures.");
  await row("vinskal").getByText("Pics only", { exact: true }).waitFor();
  await heard();
  await pictures.first().waitFor();
  assert.equal(await prose.count(), 0);
  assert.equal(await pictures.count(), 4);
  // The device leads, whole and with its film on, and its pictures open in the inspector.
  assert.equal(await guest.locator(".device-stage .stage-device img").evaluate(async img => (await img.decode(), img.naturalWidth > 0)), true);
  await guest.locator(".pictures .plate").nth(1).click();
  await guest.getByRole("dialog").getByText("02 / 04").waitFor();
  await guest.keyboard.press("Escape");
  await visit("vinskal", "pictures");
  const saved = await (await env.SITE_CONTENT.get("locks", { type: "json" }));
  assert.deepEqual(saved.routes["project:vinskal"], { locked: false, note: "", showOnHome: true, showInProjects: true, unwritten: true });

  // The palette goes to the page's settings, and turns it back.
  await page.keyboard.press("Meta+k");
  await page.keyboard.type("vinskal article");
  await page.getByRole("option", { name: "Show the Vinskal article" }).click();
  await said("Vinskal shows its article.");
  await visit("vinskal", "prose");

  // The article says why an edit to it isn't on the page.
  await page.evaluate(() => { location.hash = "articles/wirt-dash"; });
  const mode = page.locator(".mode");
  await mode.getByText("Unwritten (Pics only)", { exact: true }).waitFor();
  const waiting = page.getByText("Not on the page", { exact: true });
  assert.equal(await waiting.count(), 7);
  await mode.getByRole("button", { name: "Article", exact: true }).click();
  await said("Wirt Dash shows its article.");
  assert.equal(await waiting.count(), 0);
  await visit("wirt-dash", "prose");
  await mode.getByRole("button", { name: "Pics only", exact: true }).click();
  await said("Wirt Dash shows only its pictures.");
  await visit("wirt-dash", "pictures");
  await visitor.close();
  await console_.close();
}

/** An article's links from the Console to its page, and one saved before they could be edited. */
async function links(engine) {
  const env = localWorker();
  const { links: repo, ...older } = articles.vinskal;
  await env.SITE_CONTENT.put("articles/vinskal", JSON.stringify({ updatedAt: new Date().toISOString(), version: "1", value: { ...older, title: "Saved before links" } }));
  const visitor = await open(env, "desktop", { scale: 1 });
  const { page: guest } = visitor;
  const shows = async (slug, wanted, title) => {
    await guest.goto(`${site}/work/${slug}/`);
    if (title) await guest.getByRole("heading", { level: 1, name: title }).waitFor();
    await guest.waitForFunction(wanted => JSON.stringify([...document.querySelectorAll(".article-links a")].filter(a => a.checkVisibility())
      .map(a => [a.textContent, a.getAttribute("href"), a.target])) === wanted, JSON.stringify(wanted));
  };
  const out = ({ label, href }) => [label + " ↗", href, "_blank"];
  await shows("vinskal", repo.map(out), "Saved before links");

  const { page, signIn, go, button, close } = await open(env, "desktop", { engine });
  await signIn();
  await go("Articles");
  await page.evaluate(() => { location.hash = "articles/vinskal"; });
  const editor = page.getByRole("group", { name: "Links", exact: true });
  const [label, url] = ["Label", "URL"].map(name => i => editor.getByLabel(`${name} of link ${i}`, { exact: true }));
  const saved = async () => {
    await page.locator("[data-save]").click();
    await page.locator(".articles .savebar").waitFor({ state: "detached" });
    return (await env.SITE_CONTENT.get("articles/vinskal", { type: "json" })).value;
  };
  const focus = () => page.evaluate(() => document.activeElement.ariaLabel ?? document.activeElement.textContent);
  await url(2).waitFor();
  assert.deepEqual([await url(1).inputValue(), await url(2).inputValue()], repo.map(({ href }) => href));
  assert.equal(await editor.getByText("Edited", { exact: true }).count(), 0);
  assert.equal(await page.locator(".savebar").count(), 0);

  await button("Add link").click();
  assert.equal(await focus(), "Label of link 3");
  await editor.getByText("Add a label", { exact: true }).waitFor();
  await page.keyboard.type("Case notes");
  await editor.getByText("Add a URL", { exact: true }).waitFor();
  for (const href of ["javascript:alert(1)", "//evil.com", "/\\evil.com", "http://vinskal.com", "vinskal.com"]) {
    await url(3).fill(href);
    await editor.getByText(/^Use an https/).waitFor();
    assert.equal(await url(3).getAttribute("aria-invalid"), "true", href);
    assert.equal(await page.locator("[data-save]").isDisabled(), true, href);
    await page.getByRole("alert").getByText("Fix the links", { exact: true }).waitFor();
  }
  await url(3).fill(" /links/ ");
  assert.equal(await url(3).inputValue(), "/links/");
  assert.equal(await editor.locator("[aria-invalid]").count(), 0);
  // The keyboard stays with the link that it moves, also once it can't go further.
  await button("Move link 3 up").press("Enter");
  assert.equal(await focus(), "Move link 2 up");
  await page.keyboard.press("Enter");
  assert.equal(await focus(), "Move link 1 down");
  await label(3).fill("The site");
  await page.locator(".changes summary").click();
  assert.deepEqual(await page.locator(".changes li").filter({ has: page.getByRole("heading", { name: "Links", exact: true }) }).locator("p").allTextContents(), [
    "Try the demo: https://vinskal.com/#/demo\nvinskal.com: https://vinskal.com",
    "Case notes: /links/\nTry the demo: https://vinskal.com/#/demo\nThe site: https://vinskal.com",
  ]);
  const wanted = [{ label: "Case notes", href: "/links/" }, repo[0], { label: "The site", href: repo[1].href }];
  assert.deepEqual((await saved()).links, wanted);
  await shows("vinskal", [["Case notes ↗", "/links/", ""], ...wanted.slice(1).map(out)]);

  await button("Remove link 1").press("Enter");
  assert.equal(await focus(), "Add link");
  assert.deepEqual((await saved()).links, wanted.slice(1));
  await shows("vinskal", wanted.slice(1).map(out));
  for (let i = 3; i <= 10; i++) await button("Add link").click();
  assert.equal(await button("Add link").isDisabled(), true);
  await page.getByTitle("Revert Links", { exact: true }).click();
  assert.equal(await editor.getByText("Edited", { exact: true }).count(), 0);
  await page.getByTitle("Revert Headline", { exact: true }).click();
  // Nothing differs from the repository, so there is nothing to keep.
  assert.equal(await saved(), null);
  await shows("vinskal", repo.map(out));
  await visitor.close();
  await close();
}

/** The public pages, as the Console's defaults leave them. */
async function publicPages(screen) {
  const { page, shoot, close } = await open(localWorker(), screen);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const { touch } = screens[screen];
  await page.goto(site + "/", { waitUntil: "networkidle" });
  await shoot("home");
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  await wait(1500);
  await shoot("home-strip");
  for (const slug of touch ? ["kslop"] : ["vinskal", "corp", "ridu-station", "kslop"]) {
    const card = page.locator(`.preview-link[href="/work/${slug}/"]`);
    await card.evaluate(el => el.scrollIntoView({ inline: "center", block: "nearest", behavior: "instant" }));
    await wait(400);
    if (!touch) {
      await card.hover();
      await page.waitForFunction(slug => {
        const film = document.querySelector(`.preview-link[href="/work/${slug}/"] video`);
        return film.currentTime > 0.6 && getComputedStyle(film).opacity === "1";
      }, slug);
      assert.equal(await page.locator('video[data-playing="true"]').count(), 1);
    }
    await shoot("home-strip-" + slug);
  }
  await page.goto(site + "/work/", { waitUntil: "networkidle" });
  await shoot("work");
  if (touch) await page.locator('li:has([href="/work/kslop/"])').evaluate(el => el.scrollIntoView({ block: "center" }));
  else await page.locator('.specimen-label[href="/work/kslop/"]').hover();
  await wait(1800);
  await shoot("work-kslop");
  await close();
}

/** Muted Chromium + WebKit regression coverage against the static export across desktop (1440x900) and mobile (390x844). */
async function regressions() {
  const base = articles.corp;
  for (const engine of ["chromium", "webkit"]) {
    for (const screen of ["desktop", "iphone"]) {
      const env = localWorker();
      const { page, go, close } = await open(env, screen, { engine, scale: screen === "iphone" ? 2 : 1 });
      const fetchedChunks = new Set();
      page.on("response", response => {
        const url = response.url();
        if (url.includes("/_next/static/chunks/") && url.endsWith(".js")) fetchedChunks.add(url);
      });

      // Sign-in shell loads before the lazy Console workspace chunk.
      await page.goto(origin + "/admin/");
      await page.getByLabel("Admin passphrase").waitFor();
      const preAuthChunks = fetchedChunks.size;
      await page.getByLabel("Admin passphrase").fill(env.ADMIN_SECRET);
      await page.getByRole("button", { name: "Sign in", exact: true }).click();
      await page.getByRole("heading", { level: 1, name: "Overview", exact: true }).waitFor();
      await page.getByText(/^\d+ ms$/).first().waitFor();
      assert.ok(fetchedChunks.size > preAuthChunks, `${engine}/${screen}: Console chunk should lazy-load on sign-in`);

      await go("Articles");
      const headline = page.getByLabel("Headline", { exact: true });
      const headlineMeter = page.locator(".copy").filter({ has: headline }).locator(".meter");
      const summary = page.getByLabel("Summary", { exact: true });
      const caption = page.getByLabel("Section 1 caption", { exact: true });
      const saveBtn = page.getByRole("button", { name: "Save article" });

      let articlePuts = 0;
      await page.route(api + "/admin/articles/corp", async route => {
        if (route.request().method() === "PUT") articlePuts++;
        await route.fallback();
      });

      // 1. Per-field character-limit meters (normal / >=85% amber / >limit error blocking save).
      await headline.fill("a".repeat(169));
      await headlineMeter.getByText("169 / 200", { exact: true }).waitFor();
      assert.equal(await headlineMeter.getAttribute("data-tone"), null);
      assert.equal(await saveBtn.isEnabled(), true);

      await headline.fill("a".repeat(170));
      await headlineMeter.getByText("170 / 200", { exact: true }).waitFor();
      assert.equal(await headlineMeter.getAttribute("data-tone"), "amber");
      assert.equal(await saveBtn.isEnabled(), true);

      await headline.fill("a".repeat(201));
      await headlineMeter.getByText("201 / 200", { exact: true }).waitFor();
      assert.equal(await headlineMeter.getAttribute("data-tone"), "red");
      assert.equal(await saveBtn.isDisabled(), true);
      await page.getByRole("alert").getByText("Shorten the field to 200 characters", { exact: true }).waitFor();
      await page.keyboard.press("Control+s");
      assert.equal(articlePuts, 0);

      await headline.fill(base.title);
      await summary.fill(base.summary + " Extra line.");
      await caption.fill("Updated caption");

      // 2. Collapsible "Changes vs. repo" panel accuracy + zero diff rows mounted while collapsed.
      const panel = page.locator(".changes");
      await panel.getByText("Changes vs. repo 2", { exact: true }).waitFor();
      assert.equal(await panel.locator("li").count(), 0);
      await panel.locator("summary").click();
      await panel.locator("li").nth(1).waitFor();
      assert.deepEqual(await panel.getByRole("heading").allTextContents(), ["Summary", "Section 1 caption"]);
      const summaryRow = panel.getByRole("listitem").filter({ has: page.getByRole("heading", { name: "Summary", exact: true }) });
      assert.deepEqual(await summaryRow.locator("p").allTextContents(), [base.summary, base.summary + " Extra line."]);
      assert.deepEqual(await summaryRow.locator("mark").allTextContents(), ["", " Extra line."]);

      // 3. Per-field Revert restores only the targeted field while keeping other edits intact.
      await page.getByTitle("Revert Summary", { exact: true }).click();
      await panel.getByText("Changes vs. repo 1", { exact: true }).waitFor();
      assert.equal(await summary.inputValue(), base.summary);
      assert.equal(await caption.inputValue(), "Updated caption");
      assert.deepEqual(await panel.getByRole("heading").allTextContents(), ["Section 1 caption"]);

      // 4. Cmd/Ctrl+S vs ? shortcuts sheet vs Cmd/Ctrl+K palette precedence & mutual exclusion.
      const palette = page.locator('dialog[aria-label="Go to or do"]');
      const sheet = page.locator(".shortcuts");
      await caption.focus();
      await page.keyboard.type("?");
      assert.equal(await sheet.count(), 0);
      await caption.fill("Updated caption");

      await page.locator("#article h2").first().click();
      // Help must still work with a draft open and the network gone.
      await page.route("**/*.js", route => route.abort());
      await page.keyboard.press("?");
      await sheet.waitFor();
      assert.equal(await caption.inputValue(), "Updated caption");
      await page.keyboard.press("Control+s");
      assert.equal(articlePuts, 0);

      await page.keyboard.press("Control+k");
      await palette.waitFor();
      await sheet.waitFor({ state: "detached" });
      assert.equal(await page.locator("dialog[open]").count(), 1);
      await page.keyboard.type("?");
      assert.equal(await sheet.count(), 0);
      await page.keyboard.press("Control+s");
      assert.equal(articlePuts, 0);
      await page.keyboard.press("Escape");
      await palette.waitFor({ state: "detached" });

      const savedReq = page.waitForRequest(req => req.url().endsWith("/admin/articles/corp") && req.method() === "PUT");
      await page.keyboard.press(engine === "webkit" ? "Meta+s" : "Control+s");
      await savedReq;
      await page.locator(".articles .savebar").waitFor({ state: "detached" });
      assert.equal(articlePuts, 1);

      // 5. Secret-free JSON snapshot export payload validation.
      await summary.fill("Unsaved draft excluded from snapshot");
      await go("Overview");
      const [download] = await Promise.all([
        page.waitForEvent("download"),
        page.getByRole("button", { name: "Export snapshot", exact: true }).click(),
      ]);
      const stream = await download.createReadStream();
      const chunks = [];
      for await (const chunk of stream) chunks.push(chunk);
      const text = Buffer.concat(chunks).toString("utf8");
      const data = JSON.parse(text);
      assert.equal(download.suggestedFilename(), `kaush-site-console-snapshot-${data.exportedAt.slice(0, 10)}.json`);
      assert.equal(text, JSON.stringify(data, null, 2));
      assert.deepEqual(Object.keys(data), ["version", "exportedAt", "locks", "content"]);
      assert.equal(data.content.articles.corp.frames[0].caption, "Updated caption");
      assert.equal(data.content.articles.corp.summary, base.summary);
      const cookies = (await page.context().cookies()).map(c => c.value).filter(Boolean);
      assert.ok(cookies.length > 0, `${engine}/${screen}: expected session cookie`);
      for (const secret of [env.ADMIN_SECRET, ...cookies, "cookie", "authorization", "passkey", "credential", "token", "expiresAt"]) {
        assert.ok(!text.toLowerCase().includes(secret.toLowerCase()), `${engine}/${screen}: snapshot leaked ${secret}`);
      }
      if (screen === "iphone") {
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390, `${engine}/iphone overflows`);
      }
      await close();
    }
  }
}

/** The Console while Spotify is up and while it fails, and the way from a page's row to its article and back. */
async function services(screen) {
  const env = localWorker();
  const { page, button, shoot, go, signIn, close } = await open(env, screen);
  const told = text => page.locator(".toast").getByText(text, { exact: true }).waitFor();
  // A toast would stand in front of what is shot.
  const quiet = async () => {
    await page.locator(".toast").getByRole("button", { name: "Dismiss" }).click();
    await page.locator(".toast > div").waitFor({ state: "detached" });
  };
  await signIn();
  const rows = page.locator(".games-up > li");
  const spotify = rows.filter({ hasText: "Spotify Worker" });
  const checked = () => page.waitForFunction(() => ![...document.querySelectorAll(".games-up > li")].some(row => row.textContent.includes("Checking")));
  await checked();
  await spotify.getByText(/^\d+ ms$/).waitFor();
  await spotify.evaluate(row => row.closest("section").scrollIntoView({ block: "center" }));
  await shoot("services-healthy");

  await go("CD Rack");
  await button("Pin").first().click();
  await button("Visible").last().click();
  await button("Move Sunday drive up").click();
  await page.keyboard.press("Control+s");
  await told("Saved. Live within a minute.");
  await go("Articles");
  await page.evaluate(() => { location.hash = "articles/kslop"; });
  await page.locator("#article").getByRole("heading", { level: 2, name: "kslop" }).waitFor();
  await page.getByLabel("Summary", { exact: true }).fill("A small storefront for games made in a weekend.");
  await page.keyboard.press("Control+s");
  await page.locator(".articles .savebar").waitFor({ state: "detached" });
  await quiet();

  const failing = route => route.fulfill({ status: 502, headers: { "Access-Control-Allow-Origin": origin }, json: { error: "Playlists unavailable" } });
  await page.route("https://api.site.test:8792/**", failing);
  await go("Overview");
  await page.reload();
  await page.getByRole("heading", { name: "Overview", exact: true }).waitFor();
  await checked();
  await spotify.getByText("502", { exact: true }).waitFor();
  await spotify.evaluate(row => row.closest("section").scrollIntoView({ block: "center" }));
  await shoot("services-502");
  await go("CD Rack");
  const banner = page.locator(".rack .banner");
  await banner.getByText("Playlists unavailable · Follow-up check (502)", { exact: true }).waitFor();
  assert.deepEqual(await page.locator(".playlist strong").allInnerTexts(), ["list0", "list2", "list1"]);
  await shoot("rack-502");
  await button("Pin").last().click();
  await shoot("rack-502-draft");
  await page.unroute("https://api.site.test:8792/**", failing);
  await button("Retry").click();
  await told("Playlists loaded from Spotify.");
  await banner.waitFor({ state: "detached" });
  assert.deepEqual(await page.locator(".playlist strong").allInnerTexts(), ["Night shift", "Sunday drive", "After hours"]);
  assert.equal(await button("Pinned").count(), 2);
  await quiet();
  await shoot("rack-recovered");

  await go("Pages");
  const row = page.locator('[id="pages/kslop"]');
  await row.getByText("Edited", { exact: true }).waitFor();
  await row.scrollIntoViewIfNeeded();
  await row.evaluate(el => el.scrollIntoView({ block: "center" }));
  await shoot("pages-edited");
  await row.getByRole("link", { name: "Edit kslop article" }).click();
  await page.getByRole("heading", { level: 1, name: "Articles", exact: true }).waitFor();
  assert.equal(await page.evaluate(() => location.hash), "#articles/kslop");
  await shoot("pages-to-article");
  // Next keeps its own state in the history, and a draft wouldn't outlive the page load it can ask for.
  await page.evaluate(() => { window.stayed = true; });
  await page.goBack();
  await page.waitForFunction(() => document.activeElement.id === "pages/kslop");
  await shoot("pages-back");
  await page.goForward();
  await page.getByRole("heading", { level: 1, name: "Articles", exact: true }).waitFor();
  assert.equal(await page.evaluate(() => window.stayed), true);
  await close();
}

/** When the services were last checked, the pages with a live override, the workspaces that hold a draft, and a rename that is called off. */
async function drafts(engine, screen) {
  const { page, button, shoot, go, signIn, close } = await open(localWorker(), screen, { engine });
  const shot = name => shoot(`${engine}-${name}`);
  const phone = screens[screen].width <= 960;
  const passkeys = ["Desk PC", "iPhone", "Backup key"].map((label, i) =>
    ({ id: `passkey${i}-registered`, label, createdAt: "2026-09-01T12:00:00.000Z", lastUsedAt: i ? "2026-12-20T12:00:00.000Z" : null }));
  await page.route(api + "/admin/passkeys", route => route.request().method() === "GET"
    ? route.fulfill({ headers: { "Access-Control-Allow-Origin": origin, "Access-Control-Allow-Credentials": "true" }, json: { passkeys } }) : route.fallback());
  await signIn();
  const services = page.locator("section", { has: page.locator(".games-up") }).last();
  await services.getByText(/^Checked \d+:\d\d [AP]M$/).waitFor();
  await services.locator("li", { hasText: "ThorDDD" }).getByText(/^\d+ ms$/).waitFor();
  await services.evaluate(el => el.scrollIntoView({ block: "center" }));
  await shot("services-checked");

  await go("Articles");
  await page.evaluate(() => { location.hash = "articles/kslop"; });
  await page.locator("#article").getByRole("heading", { level: 2, name: "kslop" }).waitFor();
  const summary = page.getByLabel("Summary", { exact: true });
  await summary.fill("A small storefront for games made in a weekend.");
  await page.keyboard.press("Control+s");
  await page.locator(".articles .savebar").waitFor({ state: "detached" });
  // A toast would stand in front of what is shot.
  await page.locator(".toast").getByRole("button", { name: "Dismiss" }).click();
  await page.locator(".toast > div").waitFor({ state: "detached" });
  await go("Pages");
  await page.getByRole("group", { name: "Filter" }).getByRole("button", { name: "Edited 1", exact: true }).click();
  assert.deepEqual(await page.locator(".route").evaluateAll(all => all.map(row => row.id)), ["pages/kslop"]);
  await shot("pages-edited-only");

  await go("Articles");
  await summary.fill("A draft.");
  await go("CD Rack");
  await button("Pin").first().click();
  if (phone) await button("Menu").press("Enter");
  const menu = page.getByRole("navigation", { name: "Console" });
  for (const name of ["Articles", "CD Rack"]) await menu.getByRole("link", { name }).getByRole("img", { name: "Unsaved changes" }).waitFor();
  // Tab says the keyboard is in use, so there is a ring. WebKit here never lets Tab stop at a link.
  await page.keyboard.press("Tab");
  await menu.getByRole("link").first().focus();
  await page.keyboard.press("ArrowDown");
  assert.equal(await menu.getByRole("link", { name: "Pages" }).evaluate(el => el === document.activeElement && el.matches(":focus-visible")), true);
  await shot("menu-unsaved");
  if (phone) await page.keyboard.press("Escape");
  await page.keyboard.press("Control+k");
  const palette = page.getByRole("dialog", { name: "Go to or do" });
  const unsaved = palette.getByRole("option").filter({ hasText: "Unsaved" });
  await unsaved.nth(1).waitFor();
  await shot("palette-unsaved");
  await page.keyboard.type("unsaved");
  assert.deepEqual(await palette.getByRole("option").locator("> span:first-of-type").allInnerTexts(), ["Articles", "CD Rack"]);
  await shot("palette-unsaved-only");
  await page.keyboard.press("Escape");
  await palette.waitFor({ state: "detached" });

  await go("Access & Passkeys");
  await button("Rename").nth(1).click();
  await page.getByLabel("Passkey name").fill("Travel phone");
  await shot("access-rename");
  await page.keyboard.press("Escape");
  assert.equal(await page.evaluate(() => document.activeElement.closest("li")?.id + " " + document.activeElement.textContent), "access/passkey1-registered Rename");
  await shot("access-rename-escaped");
  await close();
}

/** The pills over the articles, the rack and the games, a new game's Title, and the shortcuts sheet. */
async function filters(engine, screen) {
  const env = localWorker();
  const put = (key, value) => env.SITE_CONTENT.put(key, JSON.stringify({ updatedAt: new Date().toISOString(), version: "1", value }));
  await put("articles/kslop", { ...articles.kslop, summary: "A small storefront for games made in a weekend." });
  await put("playlists", { pinned: ["list0"], hidden: ["list2"], order: [] });
  const { page, button, shoot, go, signIn, close } = await open(env, screen, { engine });
  const shot = name => shoot(`${engine}-${name}`);
  const press = async name => {
    await page.getByRole("group", { name: "Filter" }).getByRole("button", { name, exact: true }).click();
    await page.mouse.move(0, 0);
  };
  await signIn();

  await go("Articles");
  await shot("filters-articles");
  await page.getByLabel("Summary", { exact: true }).fill("A draft.");
  await press("Unsaved 1");
  const listed = () => page.locator(".articles .item > :first-child").allInnerTexts();
  assert.deepEqual(await listed(), [articles.corp.title]);
  await shot("filters-articles-unsaved");
  await press("Edited 1");
  assert.deepEqual(await listed(), [articles.kslop.title]);
  await page.evaluate(() => { location.hash = "articles/vinskal"; });
  await page.getByRole("button", { name: `All ${Object.keys(articles).length}`, exact: true, pressed: true }).waitFor();
  assert.equal((await listed()).length, Object.keys(articles).length);

  await go("CD Rack");
  const playlists = page.locator(".playlist strong");
  await playlists.nth(2).waitFor();
  await shot("filters-rack");
  await press("Pinned 1");
  await button("Pinned").click();
  await press("Pinned 0");
  assert.equal(await playlists.count(), 0);
  await shot("filters-rack-none");
  await press("Visible 2");
  await button("Visible").first().click();
  assert.deepEqual(await playlists.allInnerTexts(), ["Night shift", "After hours"]);
  assert.equal(await page.locator(".rack .order").count(), 0);
  await shot("filters-rack-kept");

  await go("World Games");
  await shot("filters-games");
  await press("Featured 3");
  assert.equal(await page.locator(".games .item").count(), 3);
  assert.equal(await page.locator(".games .order").count(), 0);
  await shot("filters-games-featured");
  await page.evaluate(() => scrollTo(0, 0));
  await button("Add game").click();
  const name = page.getByLabel("Title", { exact: true });
  assert.equal(await name.evaluate(el => el === document.activeElement), true);
  await shot("filters-games-add");
  await page.keyboard.type("Brand new");
  assert.equal(await name.inputValue(), "Brand new");

  await page.getByRole("heading", { level: 1, name: "World Games" }).click();
  await page.keyboard.press("?");
  await page.getByRole("dialog", { name: "Keyboard shortcuts" }).waitFor();
  await shot("filters-shortcuts");
  await page.keyboard.press("Escape");
  await go("Overview");
  const release = Promise.withResolvers();
  await page.route("**/*.js", async route => { await release.promise; await route.fallback(); });
  await button("Import backup…").click();
  const pending = page.locator(".overview button[aria-disabled=true]", { hasText: "Import backup…" });
  await pending.waitFor();
  const query = page.getByRole("combobox", { name: "Go to or do" });
  if (screen === "desktop") {
    await page.keyboard.press("Control+k");
    await query.fill("article");
  } else await go("Articles");
  release.resolve();
  await pending.waitFor({ state: "detached" });
  if (screen === "desktop") assert.ok(await query.isVisible(), `${engine}: a late import replaced the palette`);
  else assert.equal(await page.locator("dialog").count(), 0, `${engine}: a late import opened over Articles`);
  await close();
}

const each = check => Promise.all(Object.keys(screens).map(check));
try {
  if (!part || ["links", "drafts", "filters", "regressions"].includes(part)) webkitBrowser = await launchWebKit();
  // Run one group at a time so screenshot work cannot stall a held request past its deadline.
  if (!part || part === "screens") {
    await each(withoutPasskeys);
    await each(withPasskeys);
    await each(publicPages);
    await lightAbout();
    console.log("Without the browser's JSON helpers, one press registered a passkey and it signed in.");
    console.log("Both gate states, sign-in, every workspace and the quick sheet fit on four screens.");
  }
  if (!part || part === "visibility") {
    await visibility();
    console.log("Fuh You Dev Tycoon never showed on / or /work/, with the Worker held back or not. Switches, presets, ⌘K, drafts and ⌘S work, and the public lists follow.");
  }
  if (!part || part === "order") {
    await order();
    console.log("Landing and Work each followed the order set in the Console, with hidden projects out, categories and arrow keys intact and no layout shift, until each was reset.");
  }
  if (!part || part === "unwritten") {
    await unwritten();
    console.log("Unwritten turned a project into its pictures and back, from its row, ⌘K and its article, and no visit showed the wrong one first.");
  }
  if (!part || part === "links") {
    await Promise.all(["chromium", "webkit"].map(links));
    console.log("In Chromium and WebKit, links added, edited, moved, removed and reverted in the Console showed on the article, unsafe ones couldn't be saved, and an older override kept the repository's.");
  }
  if (!part || part === "services") {
    await Promise.all(["desktop", "iphone"].map(services));
    // Each screen asks for what is playing once, and for the playlists and then their status.
    const refused = errors.splice(0);
    assert.equal(refused.length, 6, refused.join("\n"));
    assert.ok(refused.every(text => /status of 502/.test(text)), refused.join("\n"));
    console.log("With Spotify answering 502, Overview said so and the CD rack stayed editable by ID until a retry. A page's row opened its article, and Back returned to the row.");
  }
  if (!part || part === "drafts") {
    await Promise.all(["chromium", "webkit"].flatMap(engine => ["desktop", "iphone"].map(screen => drafts(engine, screen))));
    console.log("In Chromium and WebKit, Overview said when it checked, Pages narrowed to its live override, both drafts showed in the menu and ⌘K, and Escape called off a rename.");
  }
  if (!part || part === "filters") {
    await Promise.all(["chromium", "webkit"].flatMap(engine => ["desktop", "iphone"].map(screen => filters(engine, screen))));
    console.log("In Chromium and WebKit, the articles, the rack and the games narrowed by pill and kept the row just changed, a link beat a filter, and Add game started at its Title.");
  }
  if (!part || part === "entrance") {
    await each(entrance);
    console.log("The hold, five taps and the shortcut open the way in from every page. Taps, drags and holds elsewhere don't.");
  }
  if (!part || part === "regressions") {
    await regressions();
    console.log("Muted Chromium and WebKit verified meters, revert, diff panel, shortcut precedence and secret-free snapshots across desktop and mobile.");
  }
  assert.deepEqual(errors, []);
} finally {
  await Promise.all([browser.close(), webkitBrowser?.close()]);
}
