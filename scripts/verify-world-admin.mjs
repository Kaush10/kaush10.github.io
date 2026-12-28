import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { resolveStaticPath } from "./verify-world.mjs";
import { SOFTWARE_GL, settled } from "./world/capture.mjs";
import worker from "../workers/site-admin/src/index.mjs";
import { admin as origin, api, localWorker } from "./site-admin-harness.mjs";
import { launchChrome } from "./launch-chrome.mjs";

const shots = process.argv[2] || ".verify-shots";
const env = localWorker();
const browser = await launchChrome(SOFTWARE_GL, { headless: true });
let page;
async function setup() {
  page = await browser.newPage({
    viewport: { width: 1360, height: 960 }, deviceScaleFactor: 2, reducedMotion: "reduce",
  });
  page.setDefaultTimeout(12000);
  page.on("pageerror", e => errors.push(e.message));
  await page.route("**/*", handleRoute);
}
const errors = [];
const capture = async name => {
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: join(shots, name + "@2x.png"), timeout: 60000 });
};
const button = name => page.getByRole("button", { name, exact: true });
const open = view => page.getByRole("navigation", { name: "Console" }).getByRole("link", { name: view }).click();
/** Saved, and the notice put away so the next save's is its own. */
const saved = async () => {
  await page.getByText("Saved. Live within a minute.", { exact: true }).waitFor();
  await button("Dismiss").click();
};
let playing = false;
let cover;

async function handleRoute(route) {
  const req = route.request();
  const url = new URL(req.url());
  if (url.href === origin + "/cover.png") return route.fulfill({ contentType: "image/png", body: cover });
  if (url.origin === origin) {
    const path = resolveStaticPath("out", url.pathname);
    return route.fulfill({ path });
  }
  if (url.origin === api) {
    const headers = await req.allHeaders();
    const response = await worker.fetch(new Request(url, { method: req.method(), headers, body: req.postDataBuffer() }), env);
    return route.fulfill({ status: response.status, headers: Object.fromEntries(response.headers),
      body: Buffer.from(await response.arrayBuffer()) });
  }
  if (url.origin === "https://api.site.test:8792") {
    const playlists = ["Night shift", "After hours", "Sunday drive"].map((name, i) => ({
      id: "list" + i, name, description: "", trackCount: 24 + i, spotifyUrl: "https://open.spotify.com/playlist/list" + i, coverUrl: cover ? origin + "/cover.png" : null,
    }));
    return route.fulfill({ headers: { "Access-Control-Allow-Origin": origin }, json: url.pathname === "/playlists"
      ? { playlists } : { isPlaying: playing, artist: "Test artist", album: "Studio", title: "Rain",
        trackUrl: "https://open.spotify.com/track/test" } });
  }
  return route.abort();
}

try {
  await setup();
  await page.goto(origin + "/admin/");
  await page.getByLabel("Admin passphrase").waitFor();
  await capture("login");
  await page.getByLabel("Admin passphrase").fill(env.ADMIN_SECRET);
  await button("Sign in").click();
  await page.getByRole("heading", { level: 1, name: "Overview" }).waitFor();
  assert.equal(await page.evaluate(() => localStorage.length), 0);
  await open("World Games");
  await button("Move Fortnite up").click();
  await page.getByLabel("#1").selectOption("hollow-knight");
  await page.getByLabel("#2").selectOption("zenless-zone-zero");
  const { image, audio } = await page.evaluate(async () => {
    const canvas = document.createElement("canvas");
    canvas.width = 160;
    canvas.height = 192;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#182225";
    ctx.fillRect(0, 0, 160, 192);
    ctx.fillStyle = "#ff9d41";
    for (let i = 0; i < 12; i++) ctx.fillRect(14 + 11 * i, 12 + 3 * i, 7, 90 - 4 * i);
    ctx.font = "bold 23px sans-serif";
    ctx.fillText("DEADLOCK", 13, 172);
    const ac = new AudioContext();
    const tone = ac.createOscillator();
    const output = ac.createMediaStreamDestination();
    tone.connect(output);
    tone.start();
    const rec = new MediaRecorder(output.stream, { mimeType: "audio/webm" });
    const data = new Promise(resolve => rec.ondataavailable = e => resolve(e.data));
    rec.start();
    await new Promise(resolve => setTimeout(resolve, 550));
    rec.stop();
    await ac.close();
    return { image: canvas.toDataURL(), audio: Array.from(new Uint8Array(await (await data).arrayBuffer())) };
  });
  cover = Buffer.from(image.split(",")[1], "base64");
  const uploadCover = () => page.getByLabel("Cover art").setInputFiles({
    name: "cover.png", mimeType: "image/png", buffer: cover,
  });
  await uploadCover();
  await button("Remove cover art").waitFor();
  const discarded = page.waitForResponse(response => response.request().method() === "DELETE" && response.url().includes("/media/"));
  await uploadCover();
  assert.equal((await discarded).status(), 200);
  await page.getByAltText("Game cover").evaluate(img => img.decode());
  await page.getByLabel("Hover audio").setInputFiles({
    name: "hover.webm", mimeType: "audio/webm", buffer: Buffer.from(audio),
  });
  await page.locator("audio").evaluate(audio => audio.play());
  await page.waitForFunction(() => document.querySelector("audio").ended);
  await button("Save games").click();
  await saved();
  const read = () => page.evaluate(async url => (await fetch(url + "/content")).json(), api);
  const { games } = await read();
  assert.equal(games[0].title, "Fortnite");
  assert.deepEqual(games.filter(g => g.featuredRank).sort((a, b) => a.featuredRank - b.featuredRank).map(g => g.title),
    ["Hollow Knight", "Zenless Zone Zero", "Fortnite"]);
  assert.ok(games[1].audioSrc && games[1].coverUrl);
  await page.reload();
  await page.getByRole("heading", { level: 1, name: "World Games" }).waitFor();
  await page.getByRole("button", { name: /^DL Deadlock/ }).click();
  await capture("games");
  await button("Remove hover audio").click();
  await button("Save games").click();
  await saved();
  assert.equal((await read()).games[1].audioSrc, null);
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
  await capture("mobile");
  await page.setViewportSize({ width: 1360, height: 960 });
  await open("Articles");
  await page.getByLabel("Headline").fill("Corp Studio");
  await page.getByLabel("Summary").fill("A workspace for daily priorities.");
  for (const field of ["Section 1 heading", "Section 2 heading", "Closing heading"]) {
    await page.getByLabel(field, { exact: true }).fill(field);
  }
  await page.getByLabel("Section 1 paragraph 1").fill("A revised first paragraph.");
  await page.evaluate(() => window.scrollTo(0, 0));
  await capture("article");
  await button("Save article").click();
  await saved();
  // Two presses take the override off the site. The text it held can be put back.
  await button("Reset to Default").click();
  await button("Confirm reset").click();
  await saved();
  assert.equal(await page.getByLabel("Headline").inputValue(), "Corp");
  assert.equal((await read()).articles.corp, undefined);
  await button("Undo reset").click();
  await button("Save article").click();
  await saved();
  assert.equal((await read()).articles.corp.title, "Corp Studio");
  await open("Overview");
  await button("Trigger Site Publish").click();
  await page.getByText(/Publishing is not configured/).waitFor();
  await open("CD Rack");
  await button("Move After hours up").click();
  await button("Pin").first().click();
  await button("Visible").last().click();
  await capture("rack");
  await button("Save rack").click();
  await saved();
  assert.deepEqual((await read()).playlistsConfig, { pinned: ["list1"], hidden: ["list2"], order: ["list1", "list0", "list2"] });
  await open("Pages");
  await page.getByRole("switch", { name: "Lock World", checked: true }).click();
  await page.getByRole("switch", { name: "Lock World", checked: false }).waitFor();
  await button("Sign out").click();
  await page.getByLabel("Admin passphrase").waitFor();
  assert.equal(await page.evaluate(() => sessionStorage.length), 0);
  console.log("Sign-in, media playback, ordering, ranks, copy and playlists passed.");
  assert.match(readFileSync("out/work/corp/index.html", "utf8"), /<title>Corp · Kaush Rajesh<\/title>/);
  await page.goto(origin + "/work/corp/");
  await page.getByRole("heading", { name: "Corp Studio", exact: true }).waitFor();
  await page.getByText("A revised first paragraph.").waitFor();
  await capture("project");

  await page.goto(origin + "/world/#music");
  await settled(page, "music");
  const rack = page.locator(".strip.covers");
  await rack.getByRole("button", { name: "After hours" }).waitFor();
  assert.equal(await rack.getByRole("button", { name: "Sunday drive" }).count(), 0);
  await env.SITE_CONTENT.put("playlists", JSON.stringify({
    updatedAt: new Date().toISOString(), value: { pinned: [], hidden: ["list1"], order: [] },
  }));
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await rack.getByRole("button", { name: "Sunday drive" }).waitFor();
  assert.equal(await rack.getByRole("button", { name: "After hours" }).count(), 0);
  for (playing of [false, true, false]) {
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await page.getByText(playing ? "playing now" : "last played", { exact: true }).first().waitFor();
    await page.locator(`canvas[data-record="${playing ? "spinning" : "parked"}"]`).waitFor();
    assert.equal(await page.locator(".plaque .track button").count(), 0);
    await capture(playing ? "playing" : "resting");
    console.log("isPlaying", playing, "record", await page.locator("canvas").getAttribute("data-record"));
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
