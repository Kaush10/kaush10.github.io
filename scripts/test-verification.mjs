import assert from "node:assert/strict";
import fs from "node:fs";
import { register, syncBuiltinESMExports } from "node:module";
import { Server } from "node:http";
import test from "node:test";
import { launchChrome, launchWebKit } from "./launch-chrome.mjs";
import { chromium, webkit } from "playwright-core";

register("./world/ts-loader.mjs", import.meta.url);

for (const check of ["projects", "stages", "horizon"]) {
  test(check + " releases its listener when Chrome cannot start", async t => {
    const listen = t.mock.method(Server.prototype, "listen");
    t.after(() => listen.mock.calls[0]?.this.close());
    t.mock.method(chromium, "launch", async () => { throw new Error("Chrome unavailable"); });
    await assert.rejects(import("./verify-" + check + ".mjs"), /Chrome unavailable/);
    assert.equal(listen.mock.calls[0].this.listening, false);
  });
}

test("world admin closes Chrome when page setup fails", async t => {
  const close = t.mock.fn();
  t.mock.method(chromium, "launch", async () => ({
    async newPage() { throw new Error("page setup failed"); }, close,
  }));
  await assert.rejects(import("./verify-world-admin.mjs"), /page setup failed/);
  assert.equal(close.mock.callCount(), 1);
});

test("unknown console checks cannot report a successful empty run", async t => {
  const argv = process.argv;
  t.after(() => { process.argv = argv; });
  process.argv = [...argv.slice(0, 2), ".verify-shots", "typo"];
  t.mock.method(chromium, "launch", async () => ({ async close() {} }));
  await assert.rejects(import("./verify-site-console.mjs"), /Unknown check/);
});

test("browser options cannot override silent headless launches", async t => {
  for (const [engine, launch] of [[chromium, launchChrome], [webkit, launchWebKit]]) {
    t.mock.method(engine, "launch", async options => options);
    const options = await launch([], { headless: false });
    assert.equal(options.headless, true);
    if (engine === chromium || process.platform !== "linux") {
      assert.ok(options.args.includes("--mute-audio"));
    }
  }
});

test("a failed WebKit launch closes the console's Chrome", async t => {
  const close = t.mock.fn();
  t.mock.method(chromium, "launch", async () => ({ close }));
  t.mock.method(webkit, "launch", async () => { throw Error("WebKit unavailable"); });
  await assert.rejects(import("./verify-site-console.mjs?webkit"), /WebKit unavailable/);
  assert.equal(close.mock.callCount(), 1);
});

for (const [script, ...args] of [
  ["render-stages", "corp", "--light"], ["render-stages", "thorddd", "--draft"],
  ["render-seoulwalk", "--film"], ["shoot-stages", "corp", "--look"],
]) {
  test([script, ...args].join(" ") + " releases resources on failure", async t => {
    const argv = process.argv;
    process.argv = [...argv.slice(0, 2), ...args];
    const dirs = t.mock.method(fs, "mkdtempSync");
    syncBuiltinESMExports();
    const listen = t.mock.method(Server.prototype, "listen");
    t.after(() => {
      process.argv = argv;
      dirs.mock.restore();
      syncBuiltinESMExports();
      listen.mock.calls[0]?.this.close();
      for (const { result } of dirs.mock.calls) fs.rmSync(result, { recursive: true, force: true });
    });
    const close = t.mock.fn();
    const fail = () => { throw Error("capture failed"); };
    t.mock.method(chromium, "launch", script === "shoot-stages" ? fail : async () => ({ newPage: fail, close }));
    await assert.rejects(import("./" + script + ".mjs?" + args[0]), /capture failed/);
    if (script === "shoot-stages") assert.equal(listen.mock.calls[0].this.listening, false);
    else assert.equal(close.mock.callCount(), 1);
    for (const { result } of dirs.mock.calls) assert.ok(!fs.existsSync(result), result);
  });
}
