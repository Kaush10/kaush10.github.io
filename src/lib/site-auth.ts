import { lockedByDefault, routeDefaults } from "@/content/locks.mjs";
import { crossfades, leave } from "./fade";
import { siteApi } from "./site-api";

if (typeof window !== "undefined") {
  for (const [store, key] of [
    ["localStorage", "paper.admin.token"], ["localStorage", "site.passkey"], ["sessionStorage", "world.studio"],
  ] as const) {
    try {
      window[store].removeItem(key);
    } catch {
      // Each storage area can be disabled independently.
    }
  }
}

/** A project can be listed on the landing page and in Work, a room in the nav. `showInProjects` keeps the name it was saved under. */
export type Placement = "showOnHome" | "showInProjects" | "showInNav";
/** An `unwritten` project shows its pictures without the article. */
export type Lock = { locked: boolean; note: string; unwritten?: boolean } & { [place in Placement]?: boolean };
export type LockChanges = Record<string, Partial<Lock>>;
/** The projects on the front page and in Work, first to last. One that a list leaves out comes after, so an empty list is the site's own order. */
export type ListOrder = { home: string[]; work: string[] };
export type RouteLocks = { updatedAt: string | null; routes: Record<string, Lock>; order: ListOrder };
export type Locks = RouteLocks & { hasPasskeys: boolean; adminOrigin?: string };
export type Device = { id: string; label: string; createdAt: string; lastUsedAt: string | null };
export type SessionInfo = { authenticated: true; method: "secret" | "passkey"; credentialId?: string; expiresAt: string };

/** The page a lock covers, and the lock that covers a page. Work's own lock is still saved as `projects`. */
export const lockPath = (route: string) => (route === "projects" ? "/work/" : "/" + route.replace("project:", "work/") + "/");
export const publicPage = (route: string) => "https://kaushrajesh.com" + lockPath(route);
export function lockRoute(path: string) {
  const [room, slug, ...rest] = path.split("/").filter(Boolean);
  if (rest.length || (slug && room !== "work")) return;
  if (slug) return "project:" + slug;
  return room === "work" ? "projects" : room;
}

export function inOrder<T extends { slug: string }>(projects: T[], order: string[]) {
  const place = ({ slug }: T) => order.includes(slug) ? order.indexOf(slug) : order.length;
  return [...projects].sort((a, b) => place(a) - place(b));
}

/** The Console has its own root layout, so getting there is always a page load. */
export function openConsole() {
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  if (crossfades()) location.assign("/admin/");
  else leave("/admin/");
}

/** `fetch` rejects with a TypeError when the Worker can't be reached, and a DOMException when it times out. */
export const unreachable = (error: unknown) => error instanceof TypeError || error instanceof DOMException;
export function explain(error: unknown) {
  if (unreachable(error)) return "Couldn’t reach the Worker. Check your connection and try again.";
  return error instanceof Error ? error.message : "Request failed.";
}

// The quick sheet needs a synchronous hint. Only the Worker can check the cookie.
let expiresAt: string | undefined;
let sessionVersion = 0;
let nextCheck = 0;
let confirmedCheck = 0;
export const savedToken = () => expiresAt;
export class SignedOut extends Error {
  constructor(message = "Sign in again.") { super(message); }
}
class LockConflict extends Error {}

export async function request(path: string, options: RequestInit = {}) {
  const version = sessionVersion;
  const check = nextCheck;
  const confirmed = confirmedCheck;
  const timeout = AbortSignal.timeout(options.body instanceof File ? 30000 : 10000);
  const response = await fetch(siteApi + path, {
    ...options, credentials: path === "/locks" ? "omit" : "include",
    redirect: "error", cache: "no-store", signal: options.signal ? AbortSignal.any([options.signal, timeout]) : timeout,
  });
  if (response.status === 401 && path !== "/auth/recovery") {
    void response.body?.cancel().catch(() => {});
    if (version === sessionVersion && (path === "/admin/session" ? check === nextCheck : confirmed === confirmedCheck)) sessionEnded();
    throw new SignedOut();
  }
  const data = await response.json();
  if (version !== sessionVersion && path.startsWith("/admin/")) throw new SignedOut();
  if (!response.ok) {
    const Failure = response.status === 409 && path === "/admin/locks" ? LockConflict : Error;
    throw new Failure(typeof data?.error === "string" && data.error ? data.error : "Request failed.");
  }
  if (path === "/admin/content") return (await import("./world-data")).parseWorldContent(data);
  if (path === "/locks" || path === "/admin/locks") checkLocks(data);
  return data;
}

export function send(path: string, body?: unknown, method = "POST") {
  return request(path, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
}

export function sessionEnded() {
  sessionVersion++;
  if (!expiresAt) return;
  expiresAt = undefined;
  window.dispatchEvent(new Event("site-logout"));
}

export async function logout() {
  const version = sessionVersion;
  await send("/admin/logout");
  if (version === sessionVersion) sessionEnded();
}

export function clearSession() {
  void logout().catch(error => {
    if (!(error instanceof SignedOut)) window.alert("Couldn’t sign out. " + explain(error));
  });
}

function checkLocks(data: Locks) {
  // A Worker deployed before the lists could be ordered doesn't send one.
  if (data) data.order ??= { home: [], work: [] };
  const origin = data?.adminOrigin;
  const flags = ["showOnHome", "showInProjects", "showInNav", "unwritten"] as const;
  if (!data?.routes || typeof data.routes !== "object" || Array.isArray(data.routes)
    || (data.updatedAt !== null && (typeof data.updatedAt !== "string" || Number.isNaN(Date.parse(data.updatedAt))))
    || (data.hasPasskeys !== undefined && typeof data.hasPasskeys !== "boolean")
    || (origin !== undefined && (typeof origin !== "string" || !origin.startsWith("https://")
      || !URL.canParse(origin) || new URL(origin).origin !== origin))
    || [data.order.home, data.order.work].some(list => !Array.isArray(list) || new Set(list).size !== list.length
      || list.some(slug => typeof slug !== "string" || !/^[a-z0-9-]+$/.test(slug)))
    || Object.values(data.routes).some(lock => typeof lock?.locked !== "boolean" || typeof lock.note !== "string"
      || flags.some(key => key in lock && typeof lock[key] !== "boolean"))) {
    throw new Error("Request failed.");
  }
}

/**
 * Until a lock has been saved, the Worker only repeats the defaults it was deployed with.
 * The ones in this build are newer, so they win. From then on the saved locks decide,
 * and the defaults only stand in for pages and settings that the Worker doesn't know yet.
 */
function current<T extends RouteLocks>(locks: T): T {
  const defaults: LockChanges = lockedByDefault;
  const routes = Object.keys({ ...locks.routes, ...defaults }).map(route =>
    [route, { ...routeDefaults(route), ...locks.routes[route], ...(!locks.updatedAt && defaults[route]) }]);
  return { ...locks, routes: Object.fromEntries(routes) };
}

/** The settings the public pages follow. Until the Worker answers there are none, and they keep to their defaults. */
let live: RouteLocks | undefined;
const followers = new Set<() => void>();
let reading: Promise<Locks> | undefined;
export function invalidateLocks() {
  reading = undefined;
}
function publish<T extends RouteLocks>(locks: T, before: RouteLocks | undefined): T {
  // Only order overlapping responses. A later read can legitimately return the defaults.
  if (live !== before && live?.updatedAt && (!locks.updatedAt || locks.updatedAt < live.updatedAt)) return { ...locks, ...live };
  live = locks;
  followers.forEach(changed => changed());
  return locks;
}
/** A page's gate, nav and lists ask at the same time, and share one answer. */
export function readLocks(): Promise<Locks> {
  if (reading) return reading;
  const before = live;
  const pending = request("/locks").then((data): Locks => {
    const locks = current<Locks>(data);
    return reading === pending ? publish(locks, before) : locks;
  }).finally(() => { if (reading === pending) reading = undefined; });
  return reading = pending;
}
export const liveRoutes = () => live?.routes;
export const liveOrder = () => live?.order;
const refresh = () => {
  if (document.hidden) invalidateLocks();
  else readLocks().catch(() => {});
};
export function followRoutes(changed: () => void) {
  if (siteApi && !followers.size) {
    refresh();
    document.addEventListener("visibilitychange", refresh);
  }
  followers.add(changed);
  return () => {
    followers.delete(changed);
    if (!followers.size) document.removeEventListener("visibilitychange", refresh);
  };
}
export const readAdminLocks = async (): Promise<RouteLocks> => current(await request("/admin/locks"));

let saving: Promise<unknown> = Promise.resolve();
/** Saves one after another, as the first one also stores the defaults and would undo a change made beside it. */
export function saveLocks(changes: LockChanges, order?: Partial<ListOrder>, review?: (locks: RouteLocks) => void): Promise<RouteLocks> {
  const version = sessionVersion;
  const save = async (retry: boolean): Promise<RouteLocks> => {
    if (version !== sessionVersion) throw new SignedOut();
    // The first save stores every route as the Worker knows it, so it has to bring this build's defaults.
    // The Worker refuses a save that names a page it doesn't know, so those are left out, of the lists too.
    const locks = await request("/admin/locks");
    review?.(current(locks));
    const { updatedAt, routes } = locks;
    const defaults: LockChanges = updatedAt ? {} : Object.fromEntries(Object.entries(lockedByDefault).filter(([route]) => route in routes));
    const merged = Object.entries(changes).map(([route, change]) => [route, { ...defaults[route], ...change }]);
    const lists = order && Object.entries(order).map(([list, slugs]) => [list, slugs.filter(slug => "project:" + slug in routes)]);
    // A second tab may have saved between this read and the write. Rebuild and review once.
    const expected = !updatedAt || review ? updatedAt : undefined;
    try {
      return await send("/admin/locks", { expected, routes: { ...defaults, ...Object.fromEntries(merged) }, order: lists && Object.fromEntries(lists) }, "PUT");
    } catch (error) {
      if (retry && error instanceof LockConflict) return save(false);
      throw error;
    }
  };
  const saved = saving.then(() => save(true));
  saving = saved.catch(() => {});
  return saved;
}

// Keep the quick sheet's call signatures without forwarding its hint as a credential.
export async function saveLock(_hint: string, route: string, lock: Partial<Lock>) {
  const before = live;
  return publish(current(await saveLocks({ [route]: lock })), before);
}
export const verifySession: (hint?: string) => Promise<SessionInfo> = async () => {
  const version = sessionVersion;
  const check = ++nextCheck;
  const session = await request("/admin/session");
  if (version !== sessionVersion || (check < confirmedCheck && session?.expiresAt !== expiresAt)) {
    throw new SignedOut();
  }
  if (session?.authenticated !== true || !["secret", "passkey"].includes(session.method)
    || typeof session.expiresAt !== "string" || !(Date.parse(session.expiresAt) > Date.now())) {
    if (check === nextCheck) sessionEnded();
    throw new SignedOut();
  }
  confirmedCheck = Math.max(check, confirmedCheck);
  expiresAt = session.expiresAt;
  return session;
};

export async function signIn(passphrase?: string) {
  const version = ++sessionVersion;
  if (passphrase === undefined) await ceremony();
  else await send("/auth/recovery", { passphrase });
  if (version !== sessionVersion) throw new SignedOut();
  return verifySession();
}

/** A name for the device in hand, to start a new passkey's label from. */
export function deviceLabel() {
  const { userAgent, maxTouchPoints } = navigator;
  // An iPad asks for desktop sites as a Mac. No Mac has a touchscreen.
  if (/iPad/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1)) return "iPad";
  // Android names Linux too, so it is asked about first.
  return ["iPhone", "Android", "Windows", "Linux"].find(name => userAgent.includes(name)) ?? "Mac";
}

function toBytes(value: string) {
  const bytes = Uint8Array.from(atob(value.replaceAll("-", "+").replaceAll("_", "/")), char => char.charCodeAt(0));
  if (!bytes.length || toBase64url(bytes.buffer) !== value) throw new Error("Request failed.");
  return bytes;
}

function toBase64url(buffer: ArrayBuffer) {
  const binary = Array.from(new Uint8Array(buffer), byte => String.fromCharCode(byte)).join("");
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

const descriptors = (list?: PublicKeyCredentialDescriptorJSON[]) =>
  list?.map(({ id, transports }) => ({ type: "public-key", id: toBytes(id), transports }) as PublicKeyCredentialDescriptor);

// Older Safari has passkeys without these JSON helpers.
function creationOptions(json: PublicKeyCredentialCreationOptionsJSON): PublicKeyCredentialCreationOptions {
  if (typeof PublicKeyCredential.parseCreationOptionsFromJSON === "function") return PublicKeyCredential.parseCreationOptionsFromJSON(json);
  return {
    ...json, challenge: toBytes(json.challenge), user: { ...json.user, id: toBytes(json.user.id) },
    excludeCredentials: descriptors(json.excludeCredentials),
  } as PublicKeyCredentialCreationOptions;
}

function requestOptions(json: PublicKeyCredentialRequestOptionsJSON): PublicKeyCredentialRequestOptions {
  if (typeof PublicKeyCredential.parseRequestOptionsFromJSON === "function") return PublicKeyCredential.parseRequestOptionsFromJSON(json);
  return {
    ...json, challenge: toBytes(json.challenge), allowCredentials: descriptors(json.allowCredentials),
  } as PublicKeyCredentialRequestOptions;
}

function serialize(credential: PublicKeyCredential) {
  if (typeof credential.toJSON === "function") return credential.toJSON();
  const { id, rawId, type } = credential;
  const response = credential.response as AuthenticatorAttestationResponse & AuthenticatorAssertionResponse;
  const clientDataJSON = toBase64url(response.clientDataJSON);
  return {
    id, rawId: toBase64url(rawId), type, clientExtensionResults: credential.getClientExtensionResults(),
    response: response.attestationObject ? {
      clientDataJSON, attestationObject: toBase64url(response.attestationObject), transports: response.getTransports?.() ?? [],
    } : {
      clientDataJSON, authenticatorData: toBase64url(response.authenticatorData), signature: toBase64url(response.signature),
      userHandle: response.userHandle ? toBase64url(response.userHandle) : undefined,
    },
  };
}

const refusals: Record<string, string> = {
  NotAllowedError: "Passkey request cancelled or timed out.",
  InvalidStateError: "This device already has a passkey for this site.",
};

export async function ceremony(register = false, label?: string) {
  const version = sessionVersion;
  if (!window.PublicKeyCredential) {
    throw new Error("Use a recent browser with passkey support or sign in with your passphrase.");
  }
  const path = register ? "/admin/passkeys/register/" : "/auth/passkey/";
  const options = await send(path + "options");
  if (options.hasPasskeys === false) throw new Error("Use your admin passphrase to connect your first passkey.");
  let credential;
  try {
    credential = register
      ? await navigator.credentials.create({ publicKey: creationOptions(options) })
      : await navigator.credentials.get({ publicKey: requestOptions(options) });
  } catch (error) {
    if (error instanceof DOMException) throw new Error(refusals[error.name] ?? error.message);
    throw error;
  }
  if (!(credential instanceof PublicKeyCredential)) throw new Error("No passkey selected.");
  if (version !== sessionVersion) throw new SignedOut();
  return send(path + "verify", { ...serialize(credential), label });
}
