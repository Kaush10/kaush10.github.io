import { siteApi } from "./world-data";

const passkey = "site.passkey";
const passphrase = "world.studio";
export type Lock = { locked: boolean; note: string };
export type Locks = { routes: Record<string, Lock>; hasPasskeys: boolean };
export type Device = { id: string; label: string; createdAt: string; lastUsedAt: string | null };

export function savedToken(): string | undefined {
  try {
    const saved = JSON.parse(localStorage.getItem(passkey) ?? "null");
    if (typeof saved?.token === "string" && Date.parse(saved.expiresAt) > Date.now()) return saved.token;
    localStorage.removeItem(passkey);
    return sessionStorage.getItem(passphrase) ?? undefined;
  } catch {
    return;
  }
}

export function clearSession() {
  localStorage.removeItem(passkey);
  sessionStorage.removeItem(passphrase);
}

export async function request(path: string, token?: string, options: RequestInit = {}) {
  const response = await fetch(siteApi + path, {
    ...options, headers: { ...(token && { Authorization: "Bearer " + token }), ...options.headers },
    redirect: "error", cache: "no-store", signal: AbortSignal.timeout(options.body instanceof File ? 30000 : 10000),
  });
  if (response.status === 401 && token && savedToken() === token) clearSession();
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Request failed.");
  return data;
}

export function send(path: string, token?: string, body?: unknown, method = "POST") {
  return request(path, token, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
}

export async function verifySession(token: string) {
  const session = await request("/auth/session", token);
  if (session.authenticated !== true) throw new Error("Sign in again.");
  return session;
}

export async function signIn(token?: string) {
  if (token !== undefined) {
    const session = await verifySession(token);
    if (session.method === "secret") {
      clearSession();
      sessionStorage.setItem(passphrase, token);
    }
    return token;
  }
  const result = await ceremony();
  await verifySession(result.token);
  sessionStorage.removeItem(passphrase);
  localStorage.setItem(passkey, JSON.stringify(result));
  return result.token as string;
}

export async function ceremony(token?: string, label?: string) {
  if (!window.PublicKeyCredential?.parseRequestOptionsFromJSON) {
    throw new Error("Use a recent browser with passkey support or sign in with your passphrase.");
  }
  const path = token ? "/admin/passkeys/register/" : "/auth/passkey/";
  const options = await send(path + "options", token);
  if (options.hasPasskeys === false) throw new Error("Use your admin passphrase to connect your first passkey.");
  try {
    const credential = token
      ? await navigator.credentials.create({ publicKey: PublicKeyCredential.parseCreationOptionsFromJSON(options) })
      : await navigator.credentials.get({ publicKey: PublicKeyCredential.parseRequestOptionsFromJSON(options) });
    if (!(credential instanceof PublicKeyCredential)) throw new Error("No passkey selected.");
    return send(path + "verify", token, { ...credential.toJSON(), label });
  } catch (error) {
    if (error instanceof DOMException && error.name === "NotAllowedError") {
      throw new Error("Passkey request cancelled or timed out.");
    }
    throw error;
  }
}
