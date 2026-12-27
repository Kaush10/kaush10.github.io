import assert from "node:assert/strict";
import { register } from "node:module";
import { Server } from "node:http";
import test from "node:test";
import { chromium } from "playwright-core";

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
