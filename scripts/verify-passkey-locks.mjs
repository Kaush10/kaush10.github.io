// See site-admin-harness.mjs for the build variables.
import assert from "node:assert/strict";
import { join } from "node:path";
import { admin as adminOrigin, api, authenticator, DARK, doorLight, LIGHT, localWorker, serve, site as origin } from "./site-admin-harness.mjs";
import { SOFTWARE_GL, settled } from "./world/capture.mjs";
import { launchChrome } from "./launch-chrome.mjs";
import { articles } from "../src/content/article-copy.mjs";

const shots = process.argv[2] || ".verify-shots/passkeys";
const env = localWorker();
const consoleUrl = adminOrigin + "/admin/";

/** The projects that start locked. */
const closed = [
  ["cyberworlds", "Cyberworlds", "Locked while rebuilding in Unreal Engine 5."],
  ["fuhdev", "Fuh You Dev Tycoon", "Locked until Dev looks up from his phone."],
];
const desktop = { width: 1440, height: 900 };
const mobile = { width: 390, height: 844 };
const browser = await launchChrome(SOFTWARE_GL, { headless: true });
const errors = [];
async function fresh(context) {
  context ??= await browser.newContext({ viewport: desktop, deviceScaleFactor: 2, reducedMotion: "reduce" });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  page.on("pageerror", error => errors.push(error.message));
  await serve(page, env);
  return page;
}

async function sessionCookie(page) {
  const cookies = await page.context().cookies(api);
  return cookies.find(cookie => cookie.name === "__Host-site_session");
}

async function capture(page, screen) {
  for (const [device, size] of Object.entries({ desktop, mobile })) {
    await page.setViewportSize(size);
    await page.evaluate(() => document.fonts.ready);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), size.width);
    await page.screenshot({ path: join(shots, screen + "-" + device + "@2x.png") });
  }
  await page.setViewportSize(desktop);
}

const button = (page, name) => page.getByRole("button", { name, exact: true });
const open = (page, view) => page.getByRole("navigation", { name: "Console" }).getByRole("link", { name: view }).click();
/** An article's door has the article's links where the others lead to the Console. */
async function gate(page, light) {
  await page.locator("[data-door]").getByText("Locked", { exact: true }).waitFor();
  const slug = new URL(page.url()).pathname.match(/^\/work\/(.+)\/$/)?.[1];
  const links = slug ? articles[slug].links : [{ label: "Site Console", href: consoleUrl }];
  assert.deepEqual(await page.locator("[data-door] section a").evaluateAll(all => all.map(a =>
    ({ label: a.textContent, href: a.getAttribute("href"), target: a.target }))),
  links.map(link => ({ ...link, target: link.href.startsWith("/") ? "" : "_blank" })));
  assert.equal(await page.getByLabel("Admin passphrase").count(), 0);
  assert.equal(await button(page, "Unlock with Passkey").count(), 0);
  assert.deepEqual(await doorLight(page), light);
}

async function coldVisit() {
  const page = await fresh();
  let models = 0;
  page.on("request", req => { if (req.url().includes("/world/models/")) models++; });
  await page.goto(origin + "/world/");
  await gate(page, DARK);
  assert.equal(await page.locator("canvas").count(), 0);
  assert.equal(models, 0);
  return page;
}

try {
  const world = await coldVisit();
  await world.getByText("Locked while under renovation.", { exact: true }).waitFor();
  await capture(world, "world");
  console.log("Cold World locked with zero model requests.");

  // Before anything has been saved, these are locked. Not hearing from the Worker doesn't open them.
  const reader = await fresh();
  const article = reader.locator(".article-header");
  for (const [slug, title, reason] of closed) {
    const note = reader.getByText(reason, { exact: true });
    await reader.goto(`${origin}/work/${slug}/`);
    await gate(reader, LIGHT);
    await note.waitFor();
    assert.equal(await article.count(), 0);
    await capture(reader, slug);
    await reader.route("**/locks", route => route.abort(), { times: 1 });
    await reader.reload();
    await button(reader, "Retry").waitFor();
    assert.equal(await article.count(), 0);
    await button(reader, "Retry").click();
    await gate(reader, LIGHT);
    await note.waitFor();
    console.log(`Cold ${title} locked with its own note, and stayed locked with the Worker out of reach.`);
  }
  const admin = await fresh(world.context());
  await admin.goto(origin + "/admin/");
  await admin.waitForURL(consoleUrl);
  await admin.getByLabel("Admin passphrase").waitFor();
  assert.equal(await button(admin, "Sign in with Passkey").count(), 0);
  await capture(admin, "login");
  await authenticator(await admin.context().newCDPSession(admin));
  await admin.getByLabel("Admin passphrase").fill(env.ADMIN_SECRET);
  await button(admin, "Sign in").click();
  await open(admin, "Access & Passkeys");
  assert.ok((await sessionCookie(admin))?.httpOnly);
  await admin.getByLabel("Device name").fill("Test Device");
  await button(admin, "Register Passkey").click();
  await admin.getByText("Test Device", { exact: true }).waitFor();
  await button(admin, "Sign out").click();
  await button(admin, "Sign in with Passkey").waitFor();
  assert.deepEqual(await doorLight(admin), DARK);
  assert.ok(!(await sessionCookie(admin)));
  assert.equal(await admin.evaluate(() => sessionStorage.length + localStorage.length), 0);
  await button(admin, "Sign in with Passkey").click();
  await open(admin, "Access & Passkeys");
  await admin.getByText("Test Device", { exact: true }).waitFor();
  await admin.getByText("This session", { exact: true }).waitFor();
  const cookie = await sessionCookie(admin);
  assert.ok(cookie?.httpOnly && cookie.secure && cookie.sameSite === "Lax");
  assert.equal(cookie.domain, new URL(api).hostname);
  await capture(admin, "access");
  console.log("Passphrase enrollment, sign-out and passkey-only Console sign-in passed.");

  // Headless tabs stay visible. Deliver the event the public tab gets on return.
  const session = world.waitForResponse(api + "/auth/session");
  await world.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  const status = await (await session).json();
  assert.deepEqual(Object.keys(status), ["authenticated"]);
  assert.equal(status.authenticated, true);
  await settled(world, "overview");
  await world.close();
  console.log("The public tab resumed World with only the authenticated flag.");

  const lock = (title, checked) => admin.getByRole("switch", { name: "Lock " + title, exact: true, checked });
  async function toggle(title, checked) {
    await lock(title, checked).click();
    await admin.getByText(title + (checked ? " is unlocked." : " is locked."), { exact: true }).waitFor();
  }
  await open(admin, "Pages");
  for (const [, title] of closed) await lock(title, true).waitFor();
  await lock(closed.at(-1)[1], true).evaluate(el => el.scrollIntoView({ block: "center" }));
  await capture(admin, "pages");

  await toggle("World", true);
  const guest = await fresh();
  await guest.goto(origin + "/world/");
  await settled(guest, "overview");
  await guest.close();
  await toggle("World", false);
  const locked = await coldVisit();
  const models = [];
  locked.on("request", req => { if (new URL(req.url()).pathname.endsWith(".glb")) models.push(req.url()); });
  const blockLocks = () => locked.route("**/locks", route => route.abort(), { times: 1 });
  await blockLocks();
  await locked.reload();
  await button(locked, "Retry").waitFor();
  assert.equal(await locked.locator("canvas").count(), 0);
  assert.deepEqual(models, []);
  await button(locked, "Retry").click();
  await gate(locked, DARK);
  await blockLocks();
  await Promise.all([
    locked.waitForEvent("requestfailed", req => req.url().endsWith("/locks")),
    locked.goto(origin + "/links/"),
  ]);
  await locked.getByRole("heading", { name: "Links", exact: true }).waitFor();
  console.log("World opened and re-locked. With locks blocked, World made zero GLB requests, Retry worked and Links opened.");
  for (const [slug, title] of closed) {
    await reader.goto(`${origin}/work/${slug}/`);
    await gate(reader, LIGHT);
    await toggle(title, true);
    await reader.reload();
    await article.waitFor();
    await toggle(title, false);
    await reader.reload();
    await gate(reader, LIGHT);
    console.log(`Saving World's lock left ${title} locked. The Console opened it to visitors and locked it again.`);
  }
  for (const [title, path] of [["Work", "/work/"], ["Links", "/links/"]]) {
    await toggle(title, false);
    await reader.goto(origin + path);
    await gate(reader, LIGHT);
    await toggle(title, true);
  }
  await reader.close();
  await toggle("Corp", false);
  await admin.getByLabel("Corp lock note").fill("Revising the case study.");
  await admin.locator(".route").filter({ hasText: "/work/corp/" }).getByText("Save", { exact: true }).click();
  await admin.locator(".route").filter({ hasText: "/work/corp/" }).getByText("Saved", { exact: true }).waitFor();
  // The row says so at once. The Worker's own answer comes with the message.
  await admin.getByText("Lock note saved.", { exact: true }).waitFor();
  await locked.goto(origin + "/work/corp/");
  await locked.getByText("Revising the case study.").waitFor();
  await gate(locked, LIGHT);
  await locked.close();
  console.log("A saved project note appeared on the public gate.");

  // /about/ is reached from the horizon without a page load, and its gate still holds.
  const crossing = await fresh();
  const cross = async () => {
    await crossing.goto(origin + "/");
    await crossing.evaluate(() => { window.sameDocument = true; });
    await crossing.locator('header a[href="/about/"]').click();
  };
  const about = crossing.getByRole("heading", { level: 1, name: "About & Resume", exact: true });
  const scene = crossing.locator(".hero-scene");
  await cross();
  await about.waitFor();
  await scene.waitFor({ state: "attached" });
  await toggle("About", false);
  await cross();
  await gate(crossing, DARK);
  assert.equal(await scene.count(), 0);
  await capture(crossing, "about");
  await crossing.reload();
  await gate(crossing, DARK);
  await cross();
  await gate(crossing, DARK);
  const recovery = await fresh(crossing.context());
  await recovery.goto(consoleUrl);
  await recovery.getByText("Use admin passphrase").click();
  await recovery.getByLabel("Admin passphrase").fill(env.ADMIN_SECRET);
  await button(recovery, "Sign in").click();
  await button(recovery, "Sign out").waitFor();
  await crossing.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await scene.waitFor({ state: "attached" });
  assert.equal(await crossing.evaluate(() => window.sameDocument), true);
  await button(recovery, "Sign out").click();
  await button(recovery, "Sign in with Passkey").waitFor();
  await crossing.evaluate(() => window.dispatchEvent(new Event("focus")));
  await gate(crossing, DARK);
  assert.equal(await scene.count(), 0);
  assert.equal(await crossing.evaluate(() => window.sameDocument), true);
  await recovery.getByText("Use admin passphrase").click();
  await recovery.getByLabel("Admin passphrase").fill(env.ADMIN_SECRET);
  await button(recovery, "Sign in").click();
  await button(recovery, "Sign out").waitFor();
  await crossing.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await scene.waitFor({ state: "attached" });
  await crossing.locator(".room-chrome").getByRole("link", { name: "Home" }).click();
  await crossing.locator(".acts").waitFor();
  assert.equal(await crossing.evaluate(() => window.sameDocument), true);
  console.log("About opens from the horizon in one document, locks there and on a hard load, and unlocks in place.");
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
