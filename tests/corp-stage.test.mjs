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
