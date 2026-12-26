// The lock gate, the Site Console and the hidden way in, on four screens.
// Build with NEXT_PUBLIC_SITE_ADMIN_API_URL=http://localhost:8793 and
// NEXT_PUBLIC_SPOTIFY_API_URL=http://localhost:8792 first.
import assert from "node:assert/strict";
import { join } from "node:path";
import { resolveStaticPath } from "./verify-world.mjs";
import worker from "../workers/site-admin/src/index.mjs";
import { memoryEnv } from "../workers/site-admin/memory-kv.mjs";
import { launchChrome } from "./launch-chrome.mjs";

const shots = process.argv[2] || ".verify-shots/console";
/** `screens` or `entrance` runs only that half. */
const half = process.argv[3];
const origin = "http://localhost:3000";
const screens = {
  desktop: { width: 1440, height: 900 },
  "ipad-landscape": { width: 1194, height: 834, touch: true },
  "ipad-portrait": { width: 834, height: 1194, touch: true },
  iphone: { width: 390, height: 844, touch: true },
};
const browser = await launchChrome();
const errors = [];

/** A page whose site is the export and whose Worker is `env`, with no sockets for another run to hold. */
async function open(env, screen = "desktop", { helpers = true, scale = 2 } = {}) {
  const { width, height, touch = false } = screens[screen];
  const context = await browser.newContext({
    viewport: { width, height }, deviceScaleFactor: scale, hasTouch: touch, isMobile: touch, reducedMotion: "reduce",
  });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  page.on("pageerror", error => errors.push(screen + ": " + error.message));
  if (!helpers) await page.addInitScript(() => {
    delete PublicKeyCredential.parseCreationOptionsFromJSON;
    delete PublicKeyCredential.parseRequestOptionsFromJSON;
    delete PublicKeyCredential.prototype.toJSON;
  });
  await page.route("**/*", async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin === origin) return route.fulfill({ path: resolveStaticPath("out", url.pathname) });
    if (url.port === "8793") {
      const response = await worker.fetch(new Request(url, {
        method: request.method(), headers: await request.allHeaders(), body: request.postDataBuffer(),
      }), env);
      return route.fulfill({ status: response.status, headers: Object.fromEntries(response.headers), body: Buffer.from(await response.arrayBuffer()) });
    }
    if (url.port === "8792") return route.fulfill({ headers: { "Access-Control-Allow-Origin": origin }, json: {
      playlists: ["Night shift", "After hours", "Sunday drive"].map((name, i) => ({
        id: "list" + i, name, description: "", trackCount: 24 + i, spotifyUrl: "https://open.spotify.com/playlist/list" + i, coverUrl: null,
      })),
    } });
    return route.abort();
  });
  const cdp = await context.newCDPSession(page);
  const button = name => page.getByRole("button", { name, exact: true });
  return {
    page, cdp, button,
    async shoot(name) {
      await page.evaluate(() => document.fonts.ready);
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
    async authenticator(credential) {
      await cdp.send("WebAuthn.enable");
      const { authenticatorId } = await cdp.send("WebAuthn.addVirtualAuthenticator", { options: {
        protocol: "ctap2", transport: "internal", hasResidentKey: true, hasUserVerification: true,
        isUserVerified: true, automaticPresenceSimulation: true,
      } });
      if (credential) await cdp.send("WebAuthn.addCredential", { authenticatorId, credential });
      return async () => (await cdp.send("WebAuthn.getCredentials", { authenticatorId })).credentials[0];
    },
    touch: (type, x, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] }),
    close: () => context.close(),
  };
}

const secret = "a-long-admin-passphrase";
const card = page => page.locator("section[aria-labelledby=auth-title]");

/** A Worker with one passkey, enrolled by a browser that has no WebAuthn JSON helpers. */
async function enroll() {
  const env = memoryEnv({ ADMIN_SECRET: secret });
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
  assert.deepEqual(await page.evaluate(() => [localStorage.length, sessionStorage.length]), [1, 0]);
  const saved = await credential();
  await close();
  return { env, credential: saved };
}

/** `hasPasskeys: false`: the passphrase leads, and the card never moves. */
async function withoutPasskeys(screen) {
  const env = memoryEnv({ ADMIN_SECRET: secret });
  const { page, button, shoot, go, close } = await open(env, screen);
  let release;
  const held = new Promise(resolve => { release = resolve; });
  await page.route("**/locks", async route => { await held; await route.fallback(); }, { times: 1 });
  await page.goto(origin + "/world/");
  await page.getByText("Checking access…").waitFor();
  const before = await card(page).boundingBox();
  release();
  await page.getByText("No passkey registered yet", { exact: false }).waitFor();
  const after = await card(page).boundingBox();
  assert.deepEqual(after, before);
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
  await page.getByLabel("Admin passphrase").fill(secret);
  await button("Sign in").click();
  await button("Register Passkey on This Device").waitFor();
  await page.getByText(/^\d+ ms$/).first().waitFor({ state: "attached" });
  await shoot("overview-setup");
  await go("Access & Passkeys");
  await shoot("access-setup");
  await close();
}

/** `hasPasskeys: true`: the passkey leads, and every workspace is laid out. */
async function withPasskeys(screen) {
  // One each. The Worker refuses a second authenticator whose counter hasn't moved on.
  const { env, credential } = await enroll();
  const { page, button, shoot, go, authenticator, close } = await open(env, screen);
  await authenticator(credential);
  await page.goto(origin + "/world/");
  await button("Unlock with Passkey").waitFor();
  assert.equal(await page.getByLabel("Admin passphrase").isVisible(), false);
  const before = await card(page).boundingBox();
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
  await page.getByRole("heading", { name: "Route locks" }).scrollIntoViewIfNeeded();
  await page.getByRole("switch", { name: "Lock World" }).evaluate(el => el.scrollIntoView({ block: "center" }));
  await shoot("route-locks");
  await go("Articles");
  await page.getByLabel("Summary").fill("A workspace for daily priorities.");
  await page.evaluate(() => scrollTo(0, 0));
  await shoot("articles");
  await go("World Games");
  await shoot("games");
  await go("CD Rack");
  await page.getByText("Night shift").waitFor();
  await shoot("rack");
  await page.goto(origin + "/projects/corp/");
  await page.locator(".article-header").waitFor();
  await page.keyboard.press("Control+Shift+Period");
  await page.getByRole("switch", { name: "Lock /projects/corp/" }).waitFor();
  await page.getByText("Connected", { exact: true }).waitFor();
  await shoot("quick-sheet");
  await close();
}

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

/** Every way in, and everything that must not be one. */
async function entrance(screen) {
  const { page, cdp, button, signIn, touch, close } = await open(memoryEnv({ ADMIN_SECRET: secret }), screen, { scale: 1 });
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
    const { x, y, width, height } = await page.getByRole("link", { name: "Home", exact: true }).boundingBox();
    assert.ok(x < 120 && y < 80, "the way home has left the corner");
    return [x + width / 2, y + height / 2];
  };
  const visit = async path => {
    await page.goto(origin + path, { waitUntil: "load" });
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
  };
  const console_ = () => page.waitForURL(origin + "/admin/");

  // Signed out, each way in leads to the sign-in.
  for (const path of ["/", "/projects/", "/projects/corp/", "/about/", "/links/", "/world/"]) {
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
  await visit("/projects/corp/");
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
  assert.equal(page.url(), origin + "/projects/corp/");
  assert.equal(await sheet.isVisible(), true);
  const toggle = checked => sheet.getByRole("switch", { name: "Lock /projects/corp/", checked });
  await toggle(false).waitFor();
  await Promise.all([page.waitForResponse(response => response.request().method() === "PUT"), toggle(false).click()]);
  await toggle(true).waitFor();
  await page.keyboard.press("Escape");
  await page.locator('dialog[aria-label="Site Console"]').waitFor({ state: "detached" });
  await page.keyboard.press("Control+Shift+Period");
  await toggle(true).waitFor();
  await button("Sign out").click();
  assert.deepEqual(await page.evaluate(() => [localStorage.getItem("site.passkey"), sessionStorage.getItem("world.studio")]), [null, null]);
  await page.reload();
  await button("Unlock").waitFor();
  await cdp.detach();
  await close();
}

/** /about/ in its light mode inverts the page. The gate must stay black there. */
async function lightAbout() {
  const env = memoryEnv({ ADMIN_SECRET: secret });
  await worker.fetch(new Request("http://localhost:8793/admin/locks", {
    method: "PUT", headers: { Origin: origin, Authorization: "Bearer " + secret }, body: JSON.stringify({ routes: { about: { locked: true } } }),
  }), env);
  const { page, shoot, close } = await open(env);
  await page.addInitScript(() => localStorage.setItem("theme", "light"));
  await page.goto(origin + "/about/");
  await page.getByText("No passkey registered yet", { exact: false }).waitFor();
  await shoot("gate-about-light");
  await close();
}

const each = check => Promise.all(Object.keys(screens).map(check));
try {
  await Promise.all([
    half !== "entrance" && Promise.all([each(withoutPasskeys), each(withPasskeys), lightAbout()]).then(() => {
      console.log("Without the browser's JSON helpers, one press registered a passkey and it signed in.");
      console.log("Both gate states, sign-in, every workspace and the quick sheet fit on four screens.");
    }),
    half !== "screens" && each(entrance).then(() => {
      console.log("The hold, five taps and the shortcut open the way in from every page. Taps, drags and holds elsewhere don't.");
    }),
  ]);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
