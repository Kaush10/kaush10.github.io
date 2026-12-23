import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { resolveStaticPath } from "./verify-world.mjs";
import { SOFTWARE_GL, settled } from "./world/capture.mjs";
import worker from "../workers/site-admin/src/index.mjs";
import { memoryKV } from "../workers/site-admin/memory-kv.mjs";

const shots = process.argv[2] || ".verify-shots";
const origin = "http://localhost:3000";
const env = { SITE_CONTENT: memoryKV(), ADMIN_SECRET: crypto.randomUUID() };
const browser = await chromium.launch({
  headless: true, windowsHide: true, channel: "chrome", args: SOFTWARE_GL,
});
const page = await browser.newPage({
  viewport: { width: 1360, height: 960 }, deviceScaleFactor: 2, reducedMotion: "reduce",
});
page.setDefaultTimeout(12000);
const errors = [];
page.on("pageerror", e => errors.push(e.message));
const capture = async name => {
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: join(shots, name + "@2x.png"), timeout: 60000 });
};
const button = name => page.getByRole("button", { name, exact: true });
const saved = () => page.getByText("Saved to Cloudflare KV.", { exact: true }).waitFor();
let playing = false;
let cover;

await page.route("**/*", async route => {
  const req = route.request();
  const url = new URL(req.url());
  if (url.origin === origin) {
    const path = resolveStaticPath("out", url.pathname);
    return route.fulfill({ path });
  }
  if (url.origin === "http://localhost:8791") {
    const headers = await req.allHeaders();
    const response = await worker.fetch(new Request(url, { method: req.method(), headers, body: req.postDataBuffer() }), env);
    return route.fulfill({ status: response.status, headers: Object.fromEntries(response.headers),
      body: Buffer.from(await response.arrayBuffer()) });
  }
  if (url.origin === "http://localhost:8792") {
    const playlists = ["Night shift", "After hours", "Sunday drive"].map((name, i) => ({
      id: "list" + i, name, trackCount: 24 + i, spotifyUrl: "https://open.spotify.com/playlist/list" + i, coverUrl: cover,
    }));
    return route.fulfill({ headers: { "Access-Control-Allow-Origin": origin }, json: url.pathname === "/playlists"
      ? { playlists } : { isPlaying: playing, artist: "Test artist", album: "Studio", title: "Rain",
        trackUrl: "https://open.spotify.com/track/test" } });
  }
  return route.abort();
});

try {
  await page.goto(origin + "/admin/");
  await page.getByLabel("Admin token").waitFor();
  await capture("login");
  await page.getByLabel("Admin token").fill(env.ADMIN_SECRET);
  await button("Sign in →").click();
  await page.getByText("Worker connected").waitFor();
  assert.equal(await page.evaluate(() => localStorage.length), 0);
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
  cover = image;
  await page.getByLabel("Cover art").setInputFiles({
    name: "cover.png", mimeType: "image/png", buffer: Buffer.from(image.split(",")[1], "base64"),
  });
  await page.getByAltText("Game cover").evaluate(img => img.decode());
  await page.getByLabel("Hover audio").setInputFiles({
    name: "hover.webm", mimeType: "audio/webm", buffer: Buffer.from(audio),
  });
  await page.locator("audio").evaluate(audio => audio.play());
  await page.waitForFunction(() => document.querySelector("audio").ended);
  await button("Save games").click();
  await saved();
  const read = () => page.evaluate(async () => (await fetch("http://localhost:8791/content")).json());
  const { games } = await read();
  assert.equal(games[0].title, "Fortnite");
  assert.deepEqual(games.filter(g => g.featuredRank).sort((a, b) => a.featuredRank - b.featuredRank).map(g => g.title),
    ["Hollow Knight", "Zenless Zone Zero", "Fortnite"]);
  assert.ok(games[1].audioSrc && games[1].coverUrl);
  await page.reload();
  await page.getByText("Worker connected").waitFor();
  await button("DL Deadlock").click();
  await capture("games");
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
  await capture("mobile");
  await page.setViewportSize({ width: 1360, height: 960 });
  await button("Articles").click();
  await page.getByLabel("Headline").fill("Corp Studio");
  await page.getByLabel("Summary").fill("A workspace for daily priorities.");
  await page.getByLabel("Section 1 paragraph 1").fill("A revised first paragraph.");
  await page.evaluate(() => window.scrollTo(0, 0));
  await capture("article");
  await button("Save article").click();
  await saved();
  await button("Publish").click();
  await page.getByText(/Publishing is not configured/).waitFor();
  await button("Reset to default").click();
  assert.equal(await page.getByLabel("Headline").inputValue(), "Corp");
  await button("CD rack").click();
  await button("Move After hours up").click();
  await button("Pin").first().click();
  await button("Visible").last().click();
  await capture("rack");
  await button("Save rack").click();
  await saved();
  assert.deepEqual((await read()).playlistsConfig, { pinned: ["list1"], hidden: ["list2"], order: ["list1", "list0", "list2"] });
  await button("Sign out").click();
  assert.equal(await page.evaluate(() => sessionStorage.length), 0);
  console.log("Sign-in, media playback, ordering, ranks, copy and playlists passed.");
  assert.match(readFileSync("out/projects/corp/index.html", "utf8"), /<span>Corp<\/span>/);
  await page.goto(origin + "/projects/corp/");
  await page.getByRole("heading", { name: "Corp Studio", exact: true }).waitFor();
  await page.getByText("A revised first paragraph.").waitFor();
  await capture("project");

  // Observe the real stage call without rewriting the exported bundle.
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Debugger.enable");
  const chunks = "_next/static/chunks";
  for (const file of readdirSync(join("out", chunks)).filter(f => f.endsWith(".js"))) {
    const js = readFileSync(join("out", chunks, file), "utf8");
    const match = /spin\((\w+)\)\{[^{}]{0,80}\.spin\(/.exec(js);
    if (!match) continue;
    const before = js.slice(0, match.index + match[0].indexOf("{") + 1).split("\n");
    await cdp.send("Debugger.setBreakpointByUrl", {
      url: [origin, chunks, file].join("/"), lineNumber: before.length - 1, columnNumber: before.at(-1).length,
      condition: `(window.lastSpin = ${match[1]}, false)`,
    });
  }
  await page.goto(origin + "/world/#turntable");
  await settled(page, "turntable");
  for (playing of [false, true, false]) {
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await page.getByText(playing ? "playing now" : "last played", { exact: true }).first().waitFor();
    await page.waitForFunction(value => window.lastSpin === value, playing);
    assert.equal(await page.locator(".plaque button[aria-pressed]").count(), 0);
    await capture(playing ? "playing" : "resting");
    console.log("isPlaying", playing, "spinning", await page.evaluate(() => window.lastSpin));
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
