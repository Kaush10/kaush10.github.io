import assert from "node:assert/strict";
import { resolve } from "node:path";
import { after, before, test } from "node:test";
import { launchChrome } from "../scripts/launch-chrome.mjs";
import { serve } from "../scripts/serve-export.mjs";

let browser, server;
before(async () => {
  browser = await launchChrome();
  server = await serve(resolve(import.meta.dirname, "../out"));
});
after(async () => {
  await browser?.close();
  server?.close();
});

async function stage(t, { mobile = false, reducedMotion = "no-preference" } = {}) {
  const page = await browser.newPage({
    viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
    deviceScaleFactor: 2, isMobile: mobile, hasTouch: mobile, reducedMotion,
  });
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on("console", msg => { if (msg.type() === "error") errors.push(msg.text()); });
  page.on("pageerror", error => errors.push(error.message));
  page.on("response", res => { if (res.status() >= 400) errors.push(res.status() + " " + res.url()); });
  t.after(async () => {
    await page.close();
    assert.deepEqual(errors, []);
  });
  const article = `http://127.0.0.1:${server.address().port}/work/corp/`;
  await page.goto(article);
  const launch = page.getByRole("link", { name: "Open Corp Workspace ↗", exact: true });
  assert.equal(await launch.getAttribute("href"), "/work/corp/demo/");
  assert.equal(await page.locator("iframe").count(), 0);
  const poster = launch.locator("img");
  await poster.waitFor();
  assert.ok(await poster.evaluate(async img => { await img.decode(); return img.naturalWidth > 0; }));
  await launch.click();
  await page.waitForURL(article + "demo/");
  const host = page.locator("#demo");
  await host.evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
  const frame = await host.locator("iframe").elementHandle().then(el => el.contentFrame());
  const button = name => host.getByRole("button", { name, exact: true });
  await frame.locator(".k-turn-live").filter({ hasText: "restore.spec.ts" }).waitFor();
  assert.equal(await frame.evaluate(() => window.companyDemoLocation.pathname), "/apps/company/S59");
  assert.equal(await host.locator('.scene-buttons [aria-pressed="true"]').innerText(), "Chat");
  const portrait = frame.locator('img[src="/staff/S59.sm.svg"]').first();
  assert.ok(await portrait.evaluate(async img => { await img.decode(); return img.naturalWidth > 0; }));
  return { frame, host, button };
}

test("desktop opens a running chat, keeps the six scenes in sync and resolves a Needs You card", async t => {
  const { host, button, frame } = await stage(t);
  assert.deepEqual(await host.locator(".scene-buttons button").allTextContents(), ["Chat", "Now", "Work", "Releases", "Mail", "Full Picture"]);
  assert.ok(await frame.evaluate(() => innerWidth >= 1360));
  await frame.locator(".k-turn-live").filter({ hasText: "src/pages.ts" }).waitFor();
  await button("Pause").click();
  await frame.locator("html.paused").waitFor({ state: "attached" });
  const pausedAt = await frame.evaluate(() => window.companyDemoLocation.now);
  for (const [name, route] of [["Work", "work"], ["Releases", "releases"], ["Mail", "S59/mail"], ["Full Picture", "picture"], ["Chat", "S59"], ["Now", "now"]]) {
    await button(name).click();
    await frame.waitForURL(url => decodeURIComponent(url.hash.slice(1)).split("?")[0] === "/apps/company/" + route);
  }
  const names = frame.locator(".nw-seatgrid .k-seatcard-who b");
  await names.first().waitFor();
  assert.deepEqual((await names.allInnerTexts()).slice(0, 3), ["Mara Ellis", "Inez Park", "Jules Reed"]);
  assert.ok(await names.evaluateAll(nodes => nodes.every(n => n.scrollWidth <= n.clientWidth)));
  await frame.locator('[data-now-seats] [data-seat="6"]').click();
  await frame.locator('[data-now-seats][aria-valuenow="6"]').waitFor();
  await frame.locator(".nw-answer").first().click();
  await frame.locator("[data-option]").first().click();
  await frame.getByLabel("Send answer").click();
  await frame.locator("p").filter({ hasText: "Decision saved on" }).waitFor();
  assert.equal(await host.locator('.scene-buttons [aria-pressed="true"]').innerText(), "Chat");
  assert.equal(await frame.evaluate(() => window.companyDemoLocation.now), pausedAt);
  await button("Play").click();
  await host.page().waitForFunction(at => document.querySelector("#demo iframe").contentWindow.companyDemoLocation.now > at, pausedAt);
});

test("expanded chat honors reduced motion while still responding to a visitor", async t => {
  const { frame, button } = await stage(t, { reducedMotion: "reduce" });
  await button("Play").waitFor();
  const pausedAt = await frame.evaluate(() => window.companyDemoLocation.now);
  const composer = frame.locator("textarea[data-say]");
  await composer.fill("Check the phone layout");
  await composer.press("Enter");
  await frame.locator(".k-turn-live").filter({ hasText: "Read notebook.ts" }).waitFor();
  await frame.locator("p").filter({ hasText: "The 360 px check keeps the action in view" }).waitFor();
  assert.equal(await frame.evaluate(() => window.companyDemoLocation.now), pausedAt);
});

test("an explicit tour under reduced motion stays in sync across iframe reload", async t => {
  const { frame, button } = await stage(t, { reducedMotion: "reduce" });
  await button("Play tour").click();
  await frame.locator("html:not(.paused)").waitFor({ state: "attached" });
  await Promise.all([frame.waitForNavigation(), frame.evaluate(() => location.reload())]);
  await frame.locator("html:not(.paused)").waitFor({ state: "attached" });
  assert.ok(await button("Pause").isVisible());
});

test("phone chat stays at native scale and can switch back from the Now pager", async t => {
  const { frame, button } = await stage(t, { mobile: true });
  assert.ok(await frame.evaluate(() => innerWidth <= 390 && document.body.classList.contains("ph")));
  await button("Now").click();
  await frame.locator(".nw-seatgrid").waitFor();
  await button("Chat").click();
  await frame.locator("textarea[data-say]").waitFor();
});

test("phone Back from an agent returns to the list inside the workspace", async t => {
  const { frame, button, host } = await stage(t, { mobile: true });
  const url = host.page().url();
  await button("Agents").click();
  const agent = frame.locator(".ca-row[data-id=S60]");
  await agent.click();
  await frame.locator("textarea[data-say]").waitFor();
  await frame.locator(".ca-back").click();
  await agent.waitFor();
  assert.equal(host.page().url(), url);
  await host.page().waitForFunction(() => document.querySelector("#demo button[aria-pressed=true]").textContent === "Agents");
});

test("invalid preview messages cannot resume or navigate a paused workspace", async t => {
  const { frame, host } = await stage(t, { reducedMotion: "reduce" });
  await host.locator("iframe").evaluate(iframe => new Promise(done => {
    const child = iframe.contentWindow;
    child.addEventListener("message", function received(e) {
      if (e.data !== "end") return;
      child.removeEventListener("message", received);
      done();
    });
    for (const message of [
      { type: "corp-playback" },
      { type: "portfolio-preview", path: "https://other.invalid/apps/company/work", playing: true },
      { type: "portfolio-preview", path: "http://[", playing: true },
      { type: "portfolio-preview", path: "/apps/company/work", playing: "false" },
      "end",
    ]) child.postMessage(message, location.origin);
  }));
  assert.deepEqual(await frame.evaluate(() => [window.companyDemoLocation.pathname, document.documentElement.classList.contains("paused")]), ["/apps/company/S59", true]);
});

test("explicit Play survives reload under reduced motion", async t => {
  const { frame, button } = await stage(t, { reducedMotion: "reduce" });
  await button("Play").click();
  await frame.locator("html:not(.paused)").waitFor({ state: "attached" });
  await Promise.all([frame.waitForNavigation(), frame.evaluate(() => location.reload())]);
  await frame.locator("textarea[data-say]").waitFor();
  assert.ok(await button("Pause").isVisible());
  assert.equal(await frame.locator("html.paused").count(), 0);
});

test("keyboard tours transfer focus to Pause and stop when typing in chat", async t => {
  const { frame, button, host } = await stage(t);
  await button("Play tour").press("Enter");
  await button("Play tour").waitFor({ state: "detached" });
  assert.ok(await button("Pause").evaluate(el => document.activeElement === el));
  await frame.locator("textarea[data-say]").pressSequentially("draft");
  await button("Play tour").waitFor();
  assert.ok(await host.getByRole("button", { name: "Chat", pressed: true }).isVisible());
});

test("changing scenes dismisses an open proposal", async t => {
  const { frame, button } = await stage(t, { reducedMotion: "reduce" });
  await frame.locator(".ca-row[data-id=S66]").click();
  await frame.locator('a[href^="/proposals/"],a[data-href^="/proposals/"]').first().click();
  const dialog = frame.locator("dialog.demo-proposal");
  await dialog.waitFor();
  await button("Work").click();
  await frame.waitForURL(url => decodeURIComponent(url.hash).endsWith("/work"));
  assert.equal(await dialog.isVisible(), false);
});

test("paused agent files are visible and Escape gives focus back", async t => {
  const { frame, button, host } = await stage(t);
  await button("Pause").click();
  await frame.locator("[data-who]").click();
  const profile = frame.locator("[data-prof]");
  await profile.getByText("Files", { exact: true }).click();
  const memory = profile.locator("[data-cp-file=memory]");
  await memory.click();
  const dialog = frame.locator("dialog.ca-dialog[open]");
  await dialog.waitFor();
  assert.equal(await dialog.evaluate(el => getComputedStyle(el).opacity), "1");
  await host.page().keyboard.press("Escape");
  await dialog.waitFor({ state: "detached" });
  assert.ok(await memory.evaluate(el => document.activeElement === el));
});

test("pagehide suspends the workspace clock and restores it once on pageshow", async t => {
  const { frame, host } = await stage(t);
  const clock = host.page().clock;
  await clock.install();
  await frame.evaluate(() => location.reload());
  await frame.locator("textarea[data-say]").waitFor();
  const now = () => frame.evaluate(() => window.companyDemoLocation.now);
  const at = await now();
  await frame.evaluate(() => dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true })));
  await clock.fastForward(6000);
  assert.equal(await now(), at);
  await frame.evaluate(() => dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })));
  await clock.fastForward(2100);
  assert.equal(await now(), at + 2000);
});

test("only a sandboxed recorded page can forward its scroll to the chat", async t => {
  const { frame } = await stage(t, { reducedMotion: "reduce" });
  const forwarded = await frame.evaluate(() => {
    const child = document.createElement("iframe");
    child.className = "k-html-artifact-frame";
    child.setAttribute("sandbox", "allow-scripts");
    document.body.append(child);
    let count = 0;
    child.onwheel = () => count++;
    const send = (origin, jsonrpc) => dispatchEvent(new MessageEvent("message", {
      source: child.contentWindow, origin, data: { jsonrpc, method: "demo/scroll" },
    }));
    send(location.origin, "2.0");
    send("null", "1.0");
    send("null", "2.0");
    child.remove();
    return count;
  });
  assert.equal(forwarded, 1);
});

test("a non-page bookmark falls back to Chat and malformed links stay in the demo", async t => {
  const page = await browser.newPage();
  t.after(() => page.close());
  const origin = "http://127.0.0.1:" + server.address().port;
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto(origin + "/company-demo/#" + encodeURIComponent("blob:" + origin + "/missing"));
  assert.equal(await page.evaluate(() => window.companyDemoLocation.pathname), "/apps/company/S59");
  await page.locator("textarea[data-say]").waitFor({ timeout: 8000 });
  const blocked = await page.evaluate(() => {
    const link = document.createElement("a");
    link.dataset.href = "http://[";
    document.body.append(link);
    return !link.dispatchEvent(new MouseEvent("click", { cancelable: true, bubbles: true }));
  });
  assert.ok(blocked);
  assert.deepEqual(errors, []);
});

test("switching scenes dismisses the phone ticket panel before changing history", async t => {
  const { frame, button } = await stage(t, { mobile: true });
  await button("Work").click();
  await frame.locator("[data-corp-new]:visible").click();
  const panel = frame.locator("dialog.k-new-panel");
  await panel.waitFor();
  await button("Chat").click();
  await frame.locator("textarea[data-say]").waitFor();
  await panel.waitFor({ state: "detached", timeout: 2000 });
  assert.equal(await frame.evaluate(() => window.companyDemoLocation.pathname), "/apps/company/S59");
});
