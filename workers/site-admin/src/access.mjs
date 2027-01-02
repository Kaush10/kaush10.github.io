import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { contentKey, locks as registry, references, saveContent, validOrder } from "./content.mjs";
import { error, mediaKey, readBytes } from "./media.mjs";
import { assertion, check, checkPasskeys, clientData, hash, registration, user } from "./webauthn.mjs";

const now = () => Math.floor(Date.now() / 1000);
const date = seconds => new Date(seconds * 1000).toISOString();
const json = value => Response.json(value);
const descriptor = ({ id, transports }) => ({ type: "public-key", id, transports });
const label = value => typeof value === "string" ? value.replace(/\p{C}/gu, "").trim().slice(0, 64) : "";

const limits = new Map([
  ["POST /auth/passkey/options", 10],
  ["POST /auth/passkey/verify", 10],
  ["POST /auth/recovery", 5],
]);

function limited(seconds) {
  return Response.json({ error: "Too many attempts. Try again later." }, {
    status: 429, headers: { "Retry-After": String(seconds) },
  });
}

function withCookie(value, id = "", ttl = 0) {
  return Response.json(value, { headers: {
    "Set-Cookie": `__Host-site_session=${id}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${ttl}`,
  } });
}

const sessionKey = (secret, id) => createHmac("sha256", secret).update(id).digest("base64url");

/** Each change names only the settings and lists it changes. The rest stay as they were saved. */
function updateLocks(current, body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) return;
  if (Object.keys(body).some(key => !["routes", "order", "expected"].includes(key))) return;
  if (body.expected !== undefined && body.expected !== null && typeof body.expected !== "string") return;
  const { routes = {}, order = {} } = body;
  if (!routes || typeof routes !== "object" || Array.isArray(routes) || !validOrder(order, current.routes)
    || !Object.keys({ ...routes, ...order }).length) return;
  const next = { ...current.routes };
  for (const [key, value] of Object.entries(routes)) {
    if (!Object.hasOwn(next, key) || !value || typeof value !== "object" || !Object.keys(value).length) return;
    const saved = next[key];
    if (Object.entries(value).some(([name, setting]) => !Object.hasOwn(saved, name) || typeof setting !== typeof saved[name])) return;
    const route = { ...saved, ...value };
    route.note = route.note.trim();
    if (route.note.length > 160) return;
    next[key] = route;
  }
  // Consecutive writes can land in the same millisecond.
  const updatedAt = new Date(Math.max(Date.now(), new Date(current.updatedAt).getTime() + 1)).toISOString();
  return { updatedAt, routes: next, order: { ...current.order, ...order } };
}

const TOO_LARGE = Symbol("too-large");

async function body(request) {
  const bytes = await readBytes(request, 64 * 1024);
  if (!bytes) return TOO_LARGE;
  return new Response(bytes).json().catch(() => null);
}

// One coordinator for the single account. KV alone cannot atomically consume
// challenges or guarantee that a different edge sees a revocation immediately.
export class SiteAccess {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    this.storage = ctx.storage;
  }

  fetch(request) {
    return this.ctx.blockConcurrencyWhile(() => this.handle(request));
  }

  async get(key, fallback) {
    const saved = await this.storage.get(key);
    if (saved != null) return key === "locks" ? registry(saved) : saved;
    const kv = this.env.SITE_CONTENT;
    const initial = await kv.get(key, { type: "json" });
    if (initial == null) {
      // Never initialize an empty store over an indexed but not yet readable record.
      const listing = await kv.list({ prefix: key, limit: 1 });
      if (listing.keys.some(item => item.name === key) || (!listing.keys.length && !listing.list_complete)) {
        throw new Error("Access record unavailable");
      }
    }
    const value = initial ?? fallback;
    if (key === "passkeys") await checkPasskeys(value);
    if (key === "auth_epoch" && (!Number.isSafeInteger(value) || value < 0)) throw new Error("Invalid session epoch.");
    const result = key === "locks" ? registry(value) : value;
    if (value != null) await this.storage.put(key, value);
    return result;
  }

  async put(key, value) {
    await this.storage.put(key, value);
    try {
      await this.env.SITE_CONTENT.put(key, JSON.stringify(value));
    } catch {
      await this.storage.put("mirror:" + key, true);
      await this.storage.setAlarm(Date.now() + 60000);
    }
  }

  alarm() {
    return this.ctx.blockConcurrencyWhile(async () => {
      const storage = this.storage;
      const kv = this.env.SITE_CONTENT;
      const mirrors = await storage.list({ prefix: "mirror:" });
      for (const name of mirrors.keys()) {
        const key = name.slice("mirror:".length);
        await kv.put(key, JSON.stringify(await storage.get(key)));
        await storage.delete(name);
      }
      const queue = await storage.list({ prefix: "prune:", limit: 2 });
      const [name, next] = queue.keys();
      if (!name) return;
      const due = Number(name.split(":")[1]);
      if (due > Date.now()) return storage.setAlarm(due);
      const used = await references(kv, storage);
      if (!used && Date.now() < due + 86_400_000) return storage.setAlarm(Date.now() + 300_000);
      const files = queue.get(name);
      for (const file of files.splice(0, 16)) {
        if (used && !used(file)) await kv.delete(file);
      }
      if (files.length) await storage.put(name, files);
      else await storage.delete(name);
      if (files.length || next) await storage.setAlarm(Date.now() + 60_000);
    });
  }

  async throttle(action, ip) {
    const time = now();
    const minute = Math.floor(time / 60);
    const saved = await this.storage.get("attempts");
    const counts = saved?.minute === minute ? saved.counts : new Map();
    const key = hash(action + ":" + ip).toString("base64url");
    const count = counts.get(key) ?? 0;
    if (count >= limits.get(action) || (!count && counts.size >= 512)) return limited(60 - time % 60);
    counts.set(key, count + 1);
    await this.storage.put("attempts", { minute, counts });
  }

  async issue(origin, epoch, credentialId) {
    const ttl = credentialId ? 7 * 86400 : 3600;
    const id = randomBytes(32).toString("base64url");
    const expires = now() + ttl;
    const info = { authenticated: true, method: credentialId ? "passkey" : "secret", credentialId, expiresAt: date(expires) };
    const sessions = (await this.storage.get("sessions") ?? []).filter(s => s.expires > now() && s.epoch === epoch);
    sessions.push({ key: sessionKey(this.env.ADMIN_SECRET, id), origin, epoch, expires, info });
    await this.storage.put("sessions", sessions.slice(-32));
    return withCookie(info, id, ttl);
  }

  async handle(request) {
    const { ADMIN_SECRET: secret } = this.env;
    const { pathname } = new URL(request.url);
    const action = request.method + " " + pathname;
    const origin = request.headers.get("Origin");
    const rpId = new URL(origin || request.url).hostname;
    if (limits.has(action)) {
      const denied = await this.throttle(action, request.headers.get("CF-Connecting-IP"));
      if (denied) return denied;
    }
    const keys = await this.get("passkeys", []);
    const available = keys.filter(key => key.rpId === rpId);
    if (action === "GET /locks") {
      return json({ ...await this.get("locks", null), hasPasskeys: (origin ? available : keys).length > 0 });
    }
    if (!secret) return error(503, "Admin access is not configured.");
    const epoch = await this.get("auth_epoch", 0);
    if (action === "POST /auth/recovery") {
      const payload = await body(request);
      if (payload === TOO_LARGE) return error(413, "Request body exceeds 64 KiB.");
      const passphrase = payload?.passphrase;
      if (typeof passphrase !== "string" || !timingSafeEqual(hash(passphrase), hash(secret))) {
        return error(401, "Check your passphrase.");
      }
      return this.issue(origin, epoch);
    }
    const login = action === "POST /auth/passkey/options" || action === "POST /auth/passkey/verify";
    let session;
    if (!login) {
      const id = /(?:^|;\s*)__Host-site_session=([\w-]{43})(?:;|$)/.exec(request.headers.get("Cookie"))?.[1];
      const key = id && sessionKey(secret, id);
      const sessions = await this.storage.get("sessions") ?? [];
      const current = key && sessions.find(s => s.key === key && s.epoch === epoch && s.expires > now());
      if (!current || (current.origin !== origin && action !== "GET /auth/session")
        || (current.info.credentialId && !keys.some(k => k.id === current.info.credentialId))) {
        return error(401, "Sign in again.");
      }
      session = current.key;
      if (action === "GET /auth/session" || action === "GET /admin/session") {
        return json(current.origin === origin ? current.info : { authenticated: true });
      }
      if (action === "POST /admin/logout") {
        await this.storage.put("sessions", sessions.filter(s => s !== current));
        return withCookie({ revoked: true });
      }
    }

    const key = pathname.startsWith("/admin/") && pathname.slice("/admin/".length);
    if (request.method === "PUT" && contentKey.test(key)) {
      return saveContent(request, key, this.env.SITE_CONTENT, this.storage);
    }
    if (request.method === "DELETE" && mediaKey.test(key)) {
      const used = await references(this.env.SITE_CONTENT, this.storage);
      if (!used || used(key)) return error(409, "Media may still be in use.");
      await this.env.SITE_CONTENT.delete(key);
      return json({ url: new URL("/" + key, request.url).href });
    }
    if (action === "POST /admin/sessions/revoke-all") {
      await this.put("auth_epoch", epoch + 1);
      return withCookie({ revoked: true });
    }
    if (action === "GET /admin/locks") return json(await this.get("locks", null));
    if (action === "PUT /admin/locks") {
      const current = await this.get("locks", null);
      const change = await body(request);
      if (change === TOO_LARGE) return error(413, "Request body exceeds 64 KiB.");
      if (change && typeof change === "object" && !Array.isArray(change)
        && change.expected !== undefined && change.expected !== null && typeof change.expected !== "string") {
        return error(400, "Invalid route, lock or order settings.");
      }
      if (change?.expected !== undefined && change.expected !== current.updatedAt) return error(409, "The site changed.");
      const locks = updateLocks(current, change);
      if (!locks) return error(400, "Invalid route, lock or order settings.");
      await this.put("locks", locks);
      return json(locks);
    }

    const list = () => json({ passkeys: keys.map(({ id, label, createdAt, lastUsedAt }) => ({ id, label, createdAt, lastUsedAt })) });
    if (action === "GET /admin/passkeys") return list();
    const edit = /^(PATCH|DELETE) \/admin\/passkeys\/([\w-]+)$/.exec(action);
    if (edit) {
      const index = keys.findIndex(key => key.id === edit[2]);
      if (index < 0) return error(404, "Passkey not found.");
      if (edit[1] === "DELETE") {
        keys.splice(index, 1);
        const sessions = await this.storage.get("sessions");
        await this.storage.put("sessions", sessions.filter(s => s.info.credentialId !== edit[2]));
      } else {
        const payload = await body(request);
        if (payload === TOO_LARGE) return error(413, "Request body exceeds 64 KiB.");
        const name = label(payload?.label);
        if (!name) return error(400, "Enter a device name.");
        keys[index].label = name;
      }
      await this.put("passkeys", keys);
      return list();
    }

    const register = !login;
    const purpose = register ? "register" : "authenticate";
    if (action === "POST /admin/passkeys/register/options" || action === "POST /auth/passkey/options") {
      if (login && !available.length) return json({ hasPasskeys: false });
      const challenge = randomBytes(32).toString("base64url");
      const time = now();
      const challenges = (await this.storage.get("challenges") ?? []).filter(c => c.expires > time && c.epoch === epoch);
      if (challenges.length >= 128) return limited(challenges[0].expires - time);
      challenges.push({ challenge, purpose, origin, epoch, session, expires: time + 300 });
      await this.storage.put("challenges", challenges);
      const credentials = available.map(descriptor);
      return json(register ? {
        challenge, rp: { id: rpId, name: user.displayName }, user,
        pubKeyCredParams: [-7, -257].map(alg => ({ type: "public-key", alg })),
        authenticatorSelection: { residentKey: "preferred", userVerification: "required" },
        attestation: "none", excludeCredentials: credentials,
      } : { challenge, rpId, userVerification: "required", allowCredentials: credentials });
    }
    if (action !== "POST /admin/passkeys/register/verify" && action !== "POST /auth/passkey/verify") {
      return error(404, "Unknown resource.");
    }
    const credential = await body(request);
    if (credential === TOO_LARGE) return error(413, "Request body exceeds 64 KiB.");
    const invalid = () => error(400, "Passkey verification failed. Try again.");
    let client;
    try {
      client = clientData(credential, origin, register);
    } catch {
      return invalid();
    }
    const challenges = await this.storage.get("challenges") ?? [];
    const record = challenges.find(c => c.challenge === client.challenge);
    if (!record || record.origin !== origin || record.purpose !== purpose || record.epoch !== epoch
      || record.session !== session || record.expires <= now()) return invalid();
    await this.storage.put("challenges", challenges.filter(c => c !== record));
    try {
      if (register) {
        check(!keys.some(k => k.id === credential.id));
        const device = await registration(credential, rpId);
        keys.push({ ...device, label: label(credential.label) || "Passkey " + device.id.slice(0, 6),
          createdAt: date(now()), lastUsedAt: null });
      } else {
        const device = available.find(k => k.id === credential.id);
        check(device);
        device.signCount = await assertion(credential.response, device, client.clientHash);
        device.lastUsedAt = date(now());
      }
    } catch {
      return invalid();
    }
    if (register) {
      await this.put("passkeys", keys);
      return list();
    }
    await this.storage.put("passkeys", keys);
    return this.issue(origin, epoch, credential.id);
  }
}
