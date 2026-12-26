// Build with NEXT_PUBLIC_SITE_ADMIN_API_URL=http://localhost:8793 first.
import assert from "node:assert/strict";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join } from "node:path";
import { resolveStaticPath } from "./verify-world.mjs";
import { SOFTWARE_GL, settled } from "./world/capture.mjs";
import worker from "../workers/site-admin/src/index.mjs";
import { memoryEnv } from "../workers/site-admin/memory-kv.mjs";
import { launchChrome } from "./launch-chrome.mjs";

const shots = process.argv[2] || ".verify-shots/passkeys";
const origin = "http://localhost:3000";
const env = memoryEnv();
const mime = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2",
  ".wasm": "application/wasm", ".webp": "image/webp", ".glb": "model/gltf-binary", ".svg": "image/svg+xml", ".txt": "text/plain" };
const site = createServer(async (req, res) => {
  const path = resolveStaticPath("out", req.url);
  const file = path && await readFile(path).catch(() => null);
  if (!file) return res.writeHead(404).end();
  res.writeHead(200, { "Content-Type": mime[extname(path)] || "application/octet-stream" }).end(file);
});
const api = createServer(async (req, res) => {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const request = new Request("http://localhost:8793" + req.url, {
    method: req.method, headers: req.headers, body: chunks.length ? Buffer.concat(chunks) : undefined,
  });
  const result = await worker.fetch(request, env);
  res.writeHead(result.status, Object.fromEntries(result.headers)).end(Buffer.from(await result.arrayBuffer()));
});

/** The projects that start locked. */
const closed = [
  ["cyberworlds", "Cyberworlds", "Locked while rebuilding in Unreal Engine 5."],
  ["fuhdev", "Fuh You Dev Tycoon", "Locked until Dev looks up from his phone."],
];
const desktop = { width: 1440, height: 900 };
const mobile = { width: 390, height: 844 };
// Another checkout's dev server may hold localhost over IPv6. This one is served over IPv4.
const browser = await launchChrome([...SOFTWARE_GL, "--host-resolver-rules=MAP localhost 127.0.0.1"]);
const errors = [];
async function fresh() {
  const page = await browser.newPage({ viewport: desktop, deviceScaleFactor: 2, reducedMotion: "reduce" });
  page.setDefaultTimeout(15000);
  page.on("pageerror", error => errors.push(error.message));
  await page.route("http://localhost:8792/**", route => route.fulfill({
    headers: { "Access-Control-Allow-Origin": origin }, json: { playlists: [] },
  }));
  return page;
}

async function authenticator(page, credential) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  const { authenticatorId } = await cdp.send("WebAuthn.addVirtualAuthenticator", { options: {
    protocol: "ctap2", transport: "internal", hasResidentKey: true, hasUserVerification: true,
    isUserVerified: true, automaticPresenceSimulation: true,
  } });
  if (credential) await cdp.send("WebAuthn.addCredential", { authenticatorId, credential });
  return async () => (await cdp.send("WebAuthn.getCredentials", { authenticatorId })).credentials[0];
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
/** The gate leads with the passkey once there is one, and with the passphrase until then. */
const gate = page => button(page, "Unlock with Passkey").waitFor();
async function coldVisit(ready = gate) {
  const page = await fresh();
  let models = 0;
  page.on("request", req => { if (req.url().includes("/world/models/")) models++; });
  await page.goto(origin + "/world/");
  await ready(page);
  assert.equal(await page.locator("canvas").count(), 0);
  assert.equal(models, 0);
  return page;
}

try {
  await Promise.all([once(site.listen(3000, "127.0.0.1"), "listening"), once(api.listen(8793, "127.0.0.1"), "listening")]);
  const admin = await coldVisit(page => page.getByText("No passkey registered yet", { exact: false }).waitFor());
  assert.equal(await button(admin, "Unlock with Passkey").count(), 0);
  await capture(admin, "world");
  console.log("Cold World locked with zero model requests.");

  // Before anything has been saved, these are locked. Not hearing from the Worker doesn't open them.
  const reader = await fresh();
  const article = reader.locator(".article-header");
  for (const [slug, title, reason] of closed) {
    const note = reader.getByText(reason, { exact: true });
    await reader.goto(`${origin}/projects/${slug}/`);
    await note.waitFor();
    assert.equal(await article.count(), 0);
    await capture(reader, slug);
    await reader.route("**/locks", route => route.abort(), { times: 1 });
    await reader.reload();
    await button(reader, "Retry").waitFor();
    assert.equal(await article.count(), 0);
    await button(reader, "Retry").click();
    await note.waitFor();
    console.log(`Cold ${title} locked with its own note, and stayed locked with the Worker out of reach.`);
  }
  await admin.goto(origin + "/admin/");
  await admin.getByLabel("Admin passphrase").waitFor();
  assert.equal(await button(admin, "Sign in with Passkey").count(), 0);
  await capture(admin, "login");
  const readDevice = await authenticator(admin);
  await admin.getByLabel("Admin passphrase").fill(env.ADMIN_SECRET);
  await button(admin, "Sign in").click();
  await open(admin, "Access & Passkeys");
  await admin.getByLabel("Device name").fill("Test Device");
  await button(admin, "Register Passkey").click();
  await admin.getByText("Test Device", { exact: true }).waitFor();
  await button(admin, "Sign out").click();
  assert.equal(await admin.evaluate(() => sessionStorage.length + localStorage.length), 0);
  await button(admin, "Sign in with Passkey").click();
  await open(admin, "Access & Passkeys");
  await admin.getByText("Test Device", { exact: true }).waitFor();
  await capture(admin, "access");
  console.log("Passphrase enrollment, sign-out and passkey-only Console sign-in passed.");

  const visitor = await coldVisit();
  await authenticator(visitor, await readDevice());
  await button(visitor, "Unlock with Passkey").click();
  await settled(visitor, "overview");
  await visitor.goto(origin + "/admin/");
  await button(visitor, "Sign out").waitFor();
  await visitor.close();
  console.log("Fresh-context passkey unlocked World in place and resumed the Console.");

  const page = (title, checked) => admin.getByRole("switch", { name: "Lock " + title, checked });
  for (const [, title] of closed) await page(title, true).waitFor();
  await page(closed.at(-1)[1], true).evaluate(el => el.scrollIntoView({ block: "center" }));
  await capture(admin, "route-locks");

  const toggle = checked => page("World", checked);
  await toggle(true).click();
  await toggle(false).waitFor();
  const guest = await fresh();
  await guest.goto(origin + "/world/");
  await settled(guest, "overview");
  await guest.close();
  await toggle(false).click();
  await toggle(true).waitFor();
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
  await gate(locked);
  await blockLocks();
  await Promise.all([
    locked.waitForEvent("requestfailed", req => req.url().endsWith("/locks")),
    locked.goto(origin + "/links/"),
  ]);
  await locked.getByRole("heading", { name: "Links", exact: true }).waitFor();
  console.log("World opened and re-locked. With locks blocked, World made zero GLB requests, Retry worked and Links opened.");
  for (const [slug, title] of closed) {
    await reader.goto(`${origin}/projects/${slug}/`);
    await gate(reader);
    await page(title, true).click();
    await admin.getByText(title + " is public.", { exact: true }).waitFor();
    await reader.reload();
    await article.waitFor();
    await page(title, false).click();
    await admin.getByText(title + " is locked.", { exact: true }).waitFor();
    await reader.reload();
    await gate(reader);
    console.log(`Saving World's lock left ${title} locked. The Console opened it to visitors and locked it again.`);
  }
  await reader.close();
  await admin.getByRole("switch", { name: "Lock Corp", exact: true }).click();
  await admin.getByLabel("Corp lock note").fill("Revising the case study.");
  await admin.locator(".route").filter({ hasText: "/projects/corp/" }).getByText("Save", { exact: true }).click();
  await admin.locator(".route").filter({ hasText: "/projects/corp/" }).getByText("Saved", { exact: true }).waitFor();
  await locked.goto(origin + "/projects/corp/");
  await locked.getByText("Revising the case study.").waitFor();
  await locked.getByText("Use admin passphrase").click();
  await locked.getByLabel("Admin passphrase").fill(env.ADMIN_SECRET);
  await button(locked, "Unlock").click();
  await locked.locator(".article-header").waitFor();
  console.log("Individual project note and passphrase recovery passed.");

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
  await admin.getByRole("switch", { name: "Lock About", exact: true }).click();
  await admin.getByRole("switch", { name: "Lock About", exact: true, checked: true }).waitFor();
  await cross();
  await gate(crossing);
  assert.equal(await scene.count(), 0);
  await capture(crossing, "about");
  await crossing.reload();
  await gate(crossing);
  await cross();
  await crossing.getByText("Use admin passphrase").click();
  await crossing.getByLabel("Admin passphrase").fill(env.ADMIN_SECRET);
  await button(crossing, "Unlock").click();
  await scene.waitFor({ state: "attached" });
  assert.equal(await crossing.evaluate(() => window.sameDocument), true);
  await crossing.getByRole("link", { name: "Home" }).click();
  await crossing.locator(".acts").waitFor();
  assert.equal(await crossing.evaluate(() => window.sameDocument), true);
  console.log("About opens from the horizon in one document, locks there and on a hard load, and unlocks in place.");
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  api.close();
  site.close();
}
