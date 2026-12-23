import { Buffer } from "node:buffer";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { locks as registry } from "./content.mjs";
import { error, readBytes } from "./media.mjs";
import { assertion, check, clientData, hash, registration, user } from "./webauthn.mjs";

const now = () => Math.floor(Date.now() / 1000);
const date = seconds => new Date(seconds * 1000).toISOString();
const json = value => Response.json(value);
const descriptor = ({ id, transports }) => ({ type: "public-key", id, transports });
const label = value => typeof value === "string" ? value.replace(/\p{C}/gu, "").trim().slice(0, 64) : "";

function sign(payload, secret) {
  const key = createHmac("sha256", secret).update("site-admin/session/v1").digest();
  return createHmac("sha256", key).update("v1." + payload).digest("base64url");
}

function issue(secret, credId, epoch) {
  const iat = now();
  const exp = iat + 7 * 86400;
  const payload = Buffer.from(JSON.stringify({ sub: "kaush", credId, epoch, iat, exp })).toString("base64url");
  return json({ token: "v1." + payload + "." + sign(payload, secret), expiresAt: date(exp) });
}

function session(header, secret, keys, epoch) {
  if (timingSafeEqual(hash(header), hash("Bearer " + secret))) return { authenticated: true, method: "secret" };
  const match = /^Bearer v1\.([\w-]+)\.([\w-]{43})$/.exec(header);
  if (!match || !timingSafeEqual(Buffer.from(match[2]), Buffer.from(sign(match[1], secret)))) return;
  const claims = JSON.parse(Buffer.from(match[1], "base64url"));
  if (claims.sub !== "kaush" || claims.epoch !== epoch || claims.exp <= now() || !keys.some(k => k.id === claims.credId)) return;
  return { authenticated: true, method: "passkey", credentialId: claims.credId, expiresAt: date(claims.exp) };
}

function updateLocks(current, routes) {
  if (!routes || typeof routes !== "object" || Array.isArray(routes) || !Object.keys(routes).length) return;
  const next = { ...current.routes };
  for (const [key, value] of Object.entries(routes)) {
    if (!Object.hasOwn(next, key) || typeof value?.locked !== "boolean") return;
    const { locked, note = "" } = value;
    if (typeof note !== "string" || note.trim().length > 160) return;
    next[key] = { locked, note: note.trim() };
  }
  return { updatedAt: new Date().toISOString(), routes: next };
}

async function body(request) {
  const bytes = await readBytes(request, 64 * 1024);
  return bytes && new Response(bytes).json().catch(() => null);
}

// One coordinator for the single account. KV alone cannot atomically consume
// challenges or guarantee that a different edge sees a revocation immediately.
export class SiteAccess {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
  }

  fetch(request) {
    return this.ctx.blockConcurrencyWhile(() => this.handle(request));
  }

  async get(key) {
    return await this.ctx.storage.get(key) ?? this.env.SITE_CONTENT.get(key, { type: "json" });
  }

  async put(key, value) {
    await this.env.SITE_CONTENT.put(key, JSON.stringify(value));
    await this.ctx.storage.put(key, value);
  }

  async handle(request) {
    const { ADMIN_SECRET: secret, SITE_CONTENT: kv } = this.env;
    const { pathname } = new URL(request.url);
    const action = request.method + " " + pathname;
    const origin = request.headers.get("Origin");
    const rpId = new URL(origin || request.url).hostname;
    const keys = await this.get("passkeys") ?? [];
    const available = keys.filter(key => key.rpId === rpId);
    if (action === "GET /locks") {
      return json({ ...registry(await this.get("locks")), hasPasskeys: (origin ? available : keys).length > 0 });
    }
    if (!secret) return error(503, "Admin access is not configured.");
    const epoch = await this.get("auth_epoch") ?? 0;
    const login = action === "POST /auth/passkey/options" || action === "POST /auth/passkey/verify";
    if (!login) {
      const current = session(request.headers.get("Authorization") ?? "", secret, keys, epoch);
      if (!current) return error(401, "Sign in again or check your passphrase.");
      if (action === "GET /auth/session") return json(current);
      if (action === "GET /admin/session") return json({ authenticated: true });
    }

    if (action === "POST /admin/sessions/revoke-all") {
      await this.put("auth_epoch", epoch + 1);
      return json({ revoked: true });
    }
    if (action === "GET /admin/locks") return json(registry(await this.get("locks")));
    if (action === "PUT /admin/locks") {
      const locks = updateLocks(registry(await this.get("locks")), (await body(request))?.routes);
      if (!locks) return error(400, "Invalid route or lock settings.");
      await this.put("locks", locks);
      return json(locks);
    }

    const list = () => json({ passkeys: keys.map(({ id, label, createdAt, lastUsedAt }) => ({ id, label, createdAt, lastUsedAt })) });
    if (action === "GET /admin/passkeys") return list();
    const edit = /^(PATCH|DELETE) \/admin\/passkeys\/([\w-]+)$/.exec(action);
    if (edit) {
      const index = keys.findIndex(key => key.id === edit[2]);
      if (index < 0) return error(404, "Passkey not found.");
      if (edit[1] === "DELETE") keys.splice(index, 1);
      else {
        const name = label((await body(request))?.label);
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
      const record = { purpose, origin, epoch, expires: now() + 300 };
      await kv.put("challenge:" + challenge, JSON.stringify(record), { expirationTtl: 300 });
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
    const invalid = () => error(400, "Passkey verification failed. Try again.");
    let client;
    try {
      client = clientData(credential, origin, register);
    } catch {
      return invalid();
    }
    const key = "challenge:" + client.challenge;
    const record = await kv.get(key, { type: "json" });
    if (record?.origin !== origin || record.purpose !== purpose || record.epoch !== epoch || record.expires <= now()) return invalid();
    // Retain a spent marker through expiry, even if KV still returns a deleted record.
    const spent = (await this.ctx.storage.get("spent") ?? []).filter(item => item.expires > now());
    if (spent.some(item => item.key === key)) return invalid();
    await this.ctx.storage.put("spent", [...spent, { key, expires: record.expires }]);
    await kv.delete(key);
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
    await this.put("passkeys", keys);
    return register ? list() : issue(secret, credential.id, epoch);
  }
}
