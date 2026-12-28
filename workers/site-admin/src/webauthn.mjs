import { Buffer } from "node:buffer";
import { createHash } from "node:crypto";

export const hash = bytes => createHash("sha256").update(bytes).digest();
const encode = bytes => bytes.toString("base64url");
export const user = { id: encode(hash("kaush")), name: "kaush", displayName: "Kaush Rajesh" };

export function check(condition) {
  if (!condition) throw new Error("Invalid credential.");
}

function decode(value) {
  check(typeof value === "string" && value.length);
  const bytes = Buffer.from(value, "base64url");
  check(encode(bytes) === value);
  return bytes;
}

// Definite-length CBOR for attestation objects, COSE keys and authenticator extensions.
function cbor(bytes) {
  let offset = 0;
  function take(length) {
    const start = offset;
    offset += length;
    check(offset <= bytes.length);
    return bytes.subarray(start, offset);
  }
  function read(depth) {
    check(depth < 12);
    const head = take(1)[0];
    const type = head >> 5;
    const size = head & 31;
    check(size <= 26);
    const length = size < 24 ? size : take(1 << (size - 24)).readUIntBE(0, 1 << (size - 24));
    if (type === 0) return length;
    if (type === 1) return -1 - length;
    if (type === 2) return take(length);
    if (type === 3) return take(length).toString();
    if (type === 7 && (size === 20 || size === 21)) return size === 21;
    if (type === 7 && (size === 22 || size === 23)) return size === 22 ? null : undefined;
    check((type === 4 || type === 5) && length <= bytes.length - offset);
    if (type === 4) return Array.from({ length }, () => read(depth + 1));
    const map = new Map();
    for (let i = 0; i < length; i++) {
      const key = read(depth + 1);
      check(!map.has(key));
      map.set(key, read(depth + 1));
    }
    return map;
  }
  const value = read(0);
  return { value, offset };
}

function publicKey(key) {
  const first = key.get(-1);
  const second = key.get(-2);
  check(Buffer.isBuffer(second));
  if (key.get(3) === -7) {
    const y = key.get(-3);
    check(key.get(1) === 2 && first === 1 && second.length === 32 && Buffer.isBuffer(y) && y.length === 32);
    return { kty: "EC", crv: "P-256", x: encode(second), y: encode(y) };
  }
  check(key.get(3) === -257 && key.get(1) === 3 && Buffer.isBuffer(first) && first.length >= 256);
  return { kty: "RSA", n: encode(first), e: encode(second) };
}

function importKey(jwk) {
  const algorithm = jwk.kty === "EC" ? { name: "ECDSA", namedCurve: "P-256" }
    : { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" };
  return crypto.subtle.importKey("jwk", jwk, algorithm, false, ["verify"]);
}

function checkTransports(list) {
  check(Array.isArray(list) && list.every(t => ["usb", "nfc", "ble", "internal", "hybrid", "smart-card"].includes(t)));
}

/** Check a legacy KV import before it becomes the coordinator's permanent copy. */
export async function checkPasskeys(keys) {
  const dated = value => typeof value === "string" && !Number.isNaN(Date.parse(value));
  check(Array.isArray(keys));
  const ids = new Set();
  for (const key of keys) {
    check(decode(key.id).length <= 1023 && !ids.has(key.id));
    ids.add(key.id);
    check(typeof key.rpId === "string" && key.rpId && typeof key.label === "string");
    check(dated(key.createdAt) && (key.lastUsedAt === null || dated(key.lastUsedAt)));
    check(Number.isSafeInteger(key.signCount) && key.signCount >= 0 && key.signCount <= 0xffffffff);
    checkTransports(key.transports ?? []);
    await importKey(key.jwk);
  }
}

// WebAuthn encodes ECDSA as a DER sequence. Web Crypto expects two fixed-width integers.
function rawSignature(der) {
  check(der[0] === 0x30 && der[1] === der.length - 2);
  const raw = Buffer.alloc(64);
  let offset = 2;
  for (const end of [32, 64]) {
    check(der[offset++] === 2);
    const size = der[offset++];
    check(size >= 1 && size <= 33 && offset + size <= der.length && der[offset] < 128);
    const pad = der[offset] === 0 && size > 1 ? 1 : 0;
    check(size - pad <= 32 && (!pad || der[offset + 1] >= 128));
    der.copy(raw, end - size + pad, offset + pad, offset + size);
    offset += size;
  }
  check(offset === der.length);
  return raw;
}

export function clientData(body, origin, register) {
  check(body.type === "public-key" && (body.rawId === undefined || body.rawId === body.id));
  const bytes = decode(body.response.clientDataJSON);
  const data = JSON.parse(bytes.toString());
  check(data.type === (register ? "webauthn.create" : "webauthn.get") && data.origin === origin && !data.crossOrigin);
  check(decode(data.challenge).length === 32);
  return { challenge: data.challenge, clientHash: hash(bytes) };
}

function authenticator(data, rpId, register) {
  check(data.subarray(0, 32).equals(hash(rpId)));
  const flags = data[32];
  check((flags & 5) === 5 && Boolean(flags & 64) === register && (!(flags & 16) || (flags & 8)));
  return data.readUInt32BE(33);
}

function extensions(data, offset) {
  if (data[32] & 128) {
    const ext = cbor(data.subarray(offset));
    check(ext.value instanceof Map);
    offset += ext.offset;
  }
  check(offset === data.length);
}

export async function registration({ id, response }, rpId) {
  const bytes = decode(response.attestationObject);
  const { value, offset } = cbor(bytes);
  // We request no attestation and make no trust decision based on the statement.
  check(offset === bytes.length && value instanceof Map && typeof value.get("fmt") === "string");
  const data = value.get("authData");
  check(Buffer.isBuffer(data));
  const signCount = authenticator(data, rpId, true);
  const length = data.readUInt16BE(53);
  check(length > 0 && length <= 1023 && encode(data.subarray(55, 55 + length)) === id);
  const key = cbor(data.subarray(55 + length));
  extensions(data, 55 + length + key.offset);
  const jwk = publicKey(key.value);
  await importKey(jwk);
  const transports = response.transports ?? [];
  checkTransports(transports);
  return { id, rpId, jwk, signCount, transports };
}

export async function assertion(response, key, clientHash) {
  check(response.userHandle == null || response.userHandle === "" || response.userHandle === user.id);
  const data = decode(response.authenticatorData);
  const count = authenticator(data, key.rpId, false);
  extensions(data, 37);
  const signature = decode(response.signature);
  const ec = key.jwk.kty === "EC";
  const algorithm = ec ? { name: "ECDSA", hash: "SHA-256" } : "RSASSA-PKCS1-v1_5";
  check(await crypto.subtle.verify(algorithm, await importKey(key.jwk),
    ec ? rawSignature(signature) : signature, Buffer.concat([data, clientHash])));
  check(count > key.signCount || (count === 0 && key.signCount === 0));
  return count;
}
