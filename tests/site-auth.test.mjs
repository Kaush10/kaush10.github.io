import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import ts from "typescript";
import { lockedByDefault, routeDefaults } from "../src/content/locks.mjs";

const source = readFileSync(new URL("../src/lib/site-auth.ts", import.meta.url), "utf8");
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
});

const bytes = (...values) => Uint8Array.from(values).buffer;
const plain = view => Array.from(new Uint8Array(view.buffer ?? view));

/** The module as a browser without the WebAuthn JSON helpers runs it. */
function browser({ respond, storage, options, credential, locks, userAgent = "", maxTouchPoints = 0 } = {}) {
  const seen = { posts: [] };
  class PublicKeyCredential {
    getClientExtensionResults() { return {}; }
  }
  const answer = async ({ publicKey }) => {
    seen.publicKey = publicKey;
    if (credential instanceof Error) throw credential;
    return Object.assign(new PublicKeyCredential(), credential);
  };
  const navigator = { userAgent, maxTouchPoints, credentials: { create: answer, get: answer } };
  const fetch = async (url, init) => {
    const body = init.body && JSON.parse(init.body);
    seen.posts.push([url, body]);
    return Response.json(url.endsWith("/locks") ? locks : url.endsWith("/options") ? options : { passkeys: [] });
  };
  const api = {};
  const document = Object.assign(new EventTarget(), { hidden: false });
  const window = Object.assign(new EventTarget(), { PublicKeyCredential }, storage);
  new Function("exports", "require", "window", "document", "navigator", "PublicKeyCredential", "fetch", outputText)(
    api, id => id.endsWith("locks.mjs") ? { lockedByDefault, routeDefaults } : { siteApi: "https://worker.example" }, window, document, navigator, PublicKeyCredential, respond ?? fetch);
  return { api, seen, document };
}

test("registration decodes base64url options and encodes the attestation without the JSON helpers", async () => {
  const { api, seen } = browser({
    // "-_-_" is only valid in the URL-safe alphabet. "_w" has its padding dropped.
    options: {
      challenge: "-_-_", rp: { id: "kaushrajesh.com" }, user: { id: "_w", name: "kaush", displayName: "Kaush Rajesh" },
      excludeCredentials: [{ type: "public-key", id: "AQID", transports: ["internal"] }],
    },
    credential: {
      id: "_-8", rawId: bytes(255, 239), type: "public-key",
      response: { clientDataJSON: bytes(251, 255, 191), attestationObject: bytes(255), getTransports: () => ["internal", "hybrid"] },
    },
  });
  await api.ceremony("token", "iPad");
  assert.deepEqual(plain(seen.publicKey.challenge), [251, 255, 191]);
  assert.deepEqual(plain(seen.publicKey.user.id), [255]);
  assert.equal(seen.publicKey.user.displayName, "Kaush Rajesh");
  assert.deepEqual(plain(seen.publicKey.excludeCredentials[0].id), [1, 2, 3]);
  assert.deepEqual(seen.publicKey.excludeCredentials[0].transports, ["internal"]);
  assert.deepEqual(seen.posts[1], ["https://worker.example/admin/passkeys/register/verify", {
    id: "_-8", rawId: "_-8", type: "public-key", clientExtensionResults: {}, label: "iPad",
    response: { clientDataJSON: "-_-_", attestationObject: "_w", transports: ["internal", "hybrid"] },
  }]);
});

test("sign-in decodes the allowed credentials and encodes the assertion, with or without a user handle", async () => {
  for (const [userHandle, encoded] of [[bytes(1, 2, 3), "AQID"], [null, undefined]]) {
    const { api, seen } = browser({
      options: { challenge: "AQID", rpId: "kaushrajesh.com", userVerification: "required", allowCredentials: [{ type: "public-key", id: "_-8" }] },
      credential: {
        id: "_-8", rawId: bytes(255, 239), type: "public-key",
        response: { clientDataJSON: bytes(1), authenticatorData: bytes(255, 255), signature: bytes(48, 1), userHandle },
      },
    });
    await api.ceremony();
    assert.deepEqual(plain(seen.publicKey.challenge), [1, 2, 3]);
    assert.deepEqual(plain(seen.publicKey.allowCredentials[0].id), [255, 239]);
    assert.equal(seen.publicKey.userVerification, "required");
    const [url, body] = seen.posts[1];
    assert.equal(url, "https://worker.example/auth/passkey/verify");
    assert.equal(body.response.userHandle, encoded);
    assert.equal(body.response.authenticatorData, "__8");
    assert.equal(body.response.signature, "MAE");
  }
});

test("refusals say what happened, and nothing is sent to verify", async () => {
  const cases = [["NotAllowedError", /cancelled or timed out/], ["InvalidStateError", /already has a passkey/], ["SecurityError", /^Error: Bad domain$/]];
  for (const [name, message] of cases) {
    const { api, seen } = browser({ options: { challenge: "AQID", user: { id: "AQID" } }, credential: new DOMException("Bad domain", name) });
    await assert.rejects(api.ceremony("token"), message);
    assert.equal(seen.posts.length, 1);
  }
  const empty = browser({ options: { hasPasskeys: false } });
  await assert.rejects(empty.api.ceremony(), /connect your first passkey/);
});

test("a new passkey is named after its device, and an iPad posing as a Mac is still an iPad", () => {
  const safari = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15";
  for (const [userAgent, maxTouchPoints, label] of [
    [safari, 5, "iPad"], [safari, 0, "Mac"],
    ["Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15", 5, "iPhone"],
    ["Mozilla/5.0 (iPad; CPU OS 16_0 like Mac OS X) AppleWebKit/605.1.15", 5, "iPad"],
    ["Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36", 0, "Windows"],
    ["Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36", 5, "Android"],
  ]) assert.equal(browser({ userAgent, maxTouchPoints }).api.deviceLabel(), label);
});

test("locks and pages name each other, and pages without a lock have none", () => {
  const { api } = browser();
  for (const [route, path] of [["world", "/world/"], ["projects", "/work/"], ["project:corp", "/work/corp/"]]) {
    assert.equal(api.lockPath(route), path);
    assert.equal(api.lockRoute(path), route);
  }
  for (const path of ["/", "/work/corp/demo/", "/about/more/"]) assert.equal(api.lockRoute(path), undefined);
});

const shown = { showOnHome: true, showInProjects: true, unwritten: false };
const open = { locked: false, note: "" };
const world = { locked: true, note: "Locked while under renovation." };
const cyberworlds = { locked: true, note: "Locked while rebuilding in Unreal Engine 5." };
const fuhdev = { locked: true, note: "Locked until Dev looks up from his phone.", showOnHome: false, showInProjects: false, unwritten: true };
/** Nothing has said more about it than that it is only pictures. */
const wirt = { ...open, ...shown, unwritten: true };
/** What a Worker deployed before Cyberworlds was locked and pages could be hidden says, until someone saves a lock. */
const older = { updatedAt: null, routes: { world, links: open, "project:cyberworlds": open, "project:corp": open } };
const later = { ...older, updatedAt: "2026-12-25T00:00:00.000Z" };

test("new defaults hold before the Worker knows them, and a saved setting is respected", async () => {
  const before = await browser({ locks: older }).api.readLocks();
  assert.deepEqual(before.routes, {
    world: { ...world, showInNav: true }, links: { ...open, showInNav: true },
    "project:cyberworlds": { ...cyberworlds, ...shown }, "project:corp": { ...open, ...shown }, "project:fuhdev": fuhdev,
    "project:wirt-dash": wirt,
  });
  assert.deepEqual((await browser({ locks: later }).api.readLocks()).routes, { ...before.routes, "project:cyberworlds": { ...open, ...shown } });
  // A lock saved before pages could be hidden says nothing about where the page is listed.
  const known = { ...later, routes: { ...older.routes, "project:fuhdev": open } };
  assert.deepEqual((await browser({ locks: known }).api.readLocks()).routes["project:fuhdev"], { ...fuhdev, ...open });
  const listed = { ...later, routes: { ...older.routes, "project:fuhdev": { ...open, ...shown }, links: { ...open, showInNav: false } } };
  const { routes } = await browser({ locks: listed }).api.readLocks();
  assert.deepEqual([routes["project:fuhdev"], routes.links], [{ ...open, ...shown }, { ...open, showInNav: false }]);
});

test("the first save brings along the new defaults the Worker will take, and later ones only what changed", async () => {
  const put = async (locks, route, lock) => {
    const { api, seen } = browser({ locks });
    await api.saveLock("test-only", route, lock);
    return seen.posts.at(-1);
  };
  const url = "https://worker.example/admin/locks";
  assert.deepEqual(await put(older, "links", { locked: true }), [url, { expected: null, routes: { world, "project:cyberworlds": cyberworlds, links: { locked: true } } }]);
  assert.deepEqual(await put(older, "project:cyberworlds", { locked: false }), [url, { expected: null, routes: { world, "project:cyberworlds": { ...cyberworlds, locked: false } } }]);
  assert.deepEqual(await put(later, "project:corp", { showOnHome: false }), [url, { routes: { "project:corp": { showOnHome: false } } }]);
});

test("an order goes out alone, without the projects the Worker doesn't know, and a first save keeps the new defaults", async () => {
  const put = async locks => {
    const { api, seen } = browser({ locks });
    await api.saveLocks({}, { home: ["fuhdev", "corp"] });
    return seen.posts.at(-1)[1];
  };
  assert.deepEqual(await put(later), { routes: {}, order: { home: ["corp"] } });
  assert.deepEqual(await put(older), { expected: null, routes: { world, "project:cyberworlds": cyberworlds }, order: { home: ["corp"] } });
});

test("a saved order leads, new projects follow in theirs, and an older Worker or a bad list changes nothing", async () => {
  const order = { home: ["corp", "gone", "kslop"], work: [] };
  const replies = [later, { ...later, order }, { ...later, order: { home: "corp", work: [] } }, { ...later, order: { home: [] } }];
  const { api } = browser({ respond: () => Response.json(replies.shift()) });
  const projects = ["vinskal", "corp", "new", "kslop"].map(slug => ({ slug }));
  const listed = list => api.inOrder(projects, api.liveOrder()[list]).map(({ slug }) => slug);
  await api.readLocks();
  assert.deepEqual(listed("home"), ["vinskal", "corp", "new", "kslop"]);
  await api.readLocks();
  assert.deepEqual([listed("home"), listed("work")], [["corp", "kslop", "vinskal", "new"], ["vinskal", "corp", "new", "kslop"]]);
  await assert.rejects(api.readLocks());
  await assert.rejects(api.readLocks());
  assert.deepEqual(api.liveOrder(), order);
});

test("pages that ask at once share one answer, and hear when it changes", async t => {
  const { api, seen, document } = browser({ locks: later });
  let heard = 0;
  t.after(api.followRoutes(() => heard++));
  await Promise.all([api.readLocks(), api.readLocks()]);
  assert.equal(seen.posts.length, 1);
  assert.equal(heard, 1);
  assert.equal(api.liveRoutes()["project:fuhdev"].showOnHome, false);
  document.dispatchEvent(new Event("visibilitychange"));
  await api.readLocks();
  assert.equal(heard, 2);
});

const session = { authenticated: true, method: "secret", expiresAt: "2099-01-01T00:00:00.000Z" };

test("logout invalidates a pending verification even before the first hint", async () => {
  const pending = Promise.withResolvers();
  const { api } = browser({ respond: url => url.endsWith("/logout") ? Response.json({ revoked: true }) : pending.promise });
  const reading = api.verifySession();
  await api.logout();
  pending.resolve(Response.json(session));
  await assert.rejects(reading, api.SignedOut);
  assert.equal(api.savedToken(), undefined);
});

test("a late 401 for an old request cannot clear a new session", async () => {
  const pending = Promise.withResolvers();
  const { api } = browser({ respond: url => url.endsWith("/content") ? pending.promise : Response.json(session) });
  const old = api.request("/admin/content");
  await api.signIn("fixture");
  pending.resolve(new Response(null, { status: 401 }));
  await assert.rejects(old, api.SignedOut);
  assert.equal(api.savedToken(), session.expiresAt);
});

test("an invalid expiry cannot establish a session", async () => {
  const { api } = browser({ respond: () => Response.json({ ...session, expiresAt: "broken" }) });
  await assert.rejects(api.verifySession(), api.SignedOut);
  assert.equal(api.savedToken(), undefined);
});

test("caller cancellation reaches the request alongside its timeout", async () => {
  const controller = new AbortController();
  const { api } = browser({ respond: async (_, { signal }) => {
    controller.abort();
    signal.throwIfAborted();
    return Response.json({});
  } });
  await assert.rejects(api.request("/admin/content", { signal: controller.signal }), { name: "AbortError" });
});

test("blocked local storage does not prevent clearing the old session marker", () => {
  const removed = [];
  browser({ storage: {
    localStorage: { removeItem() { throw new DOMException("Blocked"); } },
    sessionStorage: { removeItem: key => removed.push(key) },
  } });
  assert.deepEqual(removed, ["world.studio"]);
});

test("corrupt lock data and unsafe console redirects leave the last good routes intact", async () => {
  const replies = [later, { ...later, routes: { world: { locked: "no" } } },
    { ...later, adminOrigin: "javascript:alert(1)" }, older];
  const { api } = browser({ respond: () => Response.json(replies.shift()) });
  const good = await api.readLocks();
  await assert.rejects(api.readLocks());
  await assert.rejects(api.readLocks());
  assert.equal(api.liveRoutes(), good.routes);
  assert.deepEqual((await api.readLocks()).routes["project:cyberworlds"], { ...cyberworlds, ...shown });
});

test("a stale verification cannot overwrite the newer expiry", async () => {
  const pending = Promise.withResolvers();
  let first = true;
  const { api } = browser({ respond: () => first ? pending.promise : Response.json(session) });
  const old = api.verifySession();
  first = false;
  await api.verifySession();
  pending.resolve(Response.json({ ...session, expiresAt: "2098-01-01T00:00:00.000Z" }));
  await assert.rejects(old, api.SignedOut);
  assert.equal(api.savedToken(), session.expiresAt);
});

test("overlapping checks can confirm the same session in request order", async () => {
  const { api } = browser({ respond: () => Response.json(session) });
  assert.deepEqual(await Promise.all([api.verifySession(), api.verifySession()]), [session, session]);
});

test("older Safari refuses noncanonical options before prompting", async () => {
  for (const id of ["", "AA==", "+w", "/w", "A B", "AB"]) {
    const { api, seen } = browser({ options: { challenge: "AQID", allowCredentials: [{ id }] } });
    await assert.rejects(api.ceremony());
    assert.equal(seen.publicKey, undefined, id);
  }
});

test("a lock save and the queue behind it stop when the session changes", async () => {
  const pending = Promise.withResolvers();
  const started = Promise.withResolvers();
  const calls = [];
  const { api } = browser({ respond: (url, init) => {
    if (url.endsWith("/logout")) return Response.json({ revoked: true });
    if (!url.endsWith("/locks")) return Response.json(session);
    calls.push(init.method ?? "GET");
    started.resolve();
    return calls.length === 1 ? pending.promise : Response.json(later);
  } });
  const change = () => api.saveLocks({ world: { locked: false } });
  const old = Promise.allSettled([change(), change()]);
  await started.promise;
  await api.logout();
  await api.signIn("fixture");
  pending.resolve(Response.json(later));
  for (const result of await old) assert.ok(result.reason instanceof api.SignedOut);
  assert.deepEqual(calls, ["GET"]);
  await change();
  assert.deepEqual(calls, ["GET", "GET", "PUT"]);
});

test("an older unauthorized check cannot cancel a newer pending verification", async () => {
  const newer = Promise.withResolvers();
  let first = true;
  const { api } = browser({ respond: () => first ? new Response(null, { status: 401 }) : newer.promise });
  const old = api.verifySession();
  first = false;
  const next = api.verifySession();
  await assert.rejects(old, api.SignedOut);
  newer.resolve(Response.json(session));
  assert.deepEqual(await next, session);
  assert.equal(api.savedToken(), session.expiresAt);
});

test("a stale malformed session with the same expiry does not end the confirmed session", async () => {
  const pending = Promise.withResolvers();
  let first = true;
  const { api } = browser({ respond: () => first ? pending.promise : Response.json(session) });
  const old = api.verifySession();
  first = false;
  await api.verifySession();
  pending.resolve(Response.json({ expiresAt: session.expiresAt }));
  await assert.rejects(old, api.SignedOut);
  assert.equal(api.savedToken(), session.expiresAt);
});

test("a visible tab reads after a pre-hide request and ignores its late answer", async t => {
  const pending = Promise.withResolvers();
  let reads = 0;
  const { api, document } = browser({ respond: () => ++reads === 1 ? pending.promise : Response.json(later) });
  t.after(api.followRoutes(() => {}));
  const first = api.readLocks();
  document.hidden = true;
  document.dispatchEvent(new Event("visibilitychange"));
  assert.equal(reads, 1);
  document.hidden = false;
  document.dispatchEvent(new Event("visibilitychange"));
  const fresh = api.readLocks();
  pending.resolve(Response.json(older));
  await Promise.all([first, fresh]);
  assert.equal(reads, 2);
  assert.equal(api.liveRoutes()["project:cyberworlds"].locked, false);
});

test("damaged order or timestamps cannot replace the live routes", async () => {
  for (const bad of [{ updatedAt: "invalid" }, { order: { home: ["corp", "corp"], work: [] } }]) {
    const { api } = browser({ locks: { ...later, ...bad } });
    await assert.rejects(api.readLocks());
    assert.equal(api.liveRoutes(), undefined);
  }
});

test("a newer 401 ends the session even when an older check completed successfully", async () => {
  const pending = Promise.withResolvers();
  let first = true;
  const { api } = browser({ respond: () => first ? Response.json(session) : pending.promise });
  const old = api.verifySession();
  first = false;
  const next = api.verifySession();
  await old;
  pending.resolve(new Response(null, { status: 401 }));
  await assert.rejects(next, api.SignedOut);
  assert.equal(api.savedToken(), undefined);
});
