// Build with NEXT_PUBLIC_SITE_ADMIN_API_URL=https://api.site.test:8793 and
// NEXT_PUBLIC_SPOTIFY_API_URL=https://api.site.test:8792. Every host stays in Playwright.
import { resolveStaticPath } from "./verify-world.mjs";
import worker from "../workers/site-admin/src/index.mjs";
import { memoryEnv } from "../workers/site-admin/memory-kv.mjs";

export const site = "https://site.test";
export const admin = "https://admin.site.test";
export const api = "https://api.site.test:8793";

export function localWorker() {
  return memoryEnv({ ALLOWED_ORIGINS: site, ADMIN_ORIGINS: admin });
}

// The browser supplies Origin and cookies. Only the storage behind SiteAccess is in memory.
export function serve(page, env) {
  return page.route("**/*", async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin === site || url.origin === admin) {
      return route.fulfill({ path: resolveStaticPath("out", url.pathname) });
    }
    if (url.origin === api) {
      const response = await worker.fetch(new Request(url, {
        method: request.method(), headers: await request.allHeaders(), body: request.postDataBuffer(),
      }), env);
      return route.fulfill({ status: response.status, headers: Object.fromEntries(response.headers), body: Buffer.from(await response.arrayBuffer()) });
    }
    if (url.origin === "https://api.site.test:8792") return route.fulfill({ headers: { "Access-Control-Allow-Origin": request.headers().origin }, json: {
      playlists: ["Night shift", "After hours", "Sunday drive"].map((name, i) => ({
        id: "list" + i, name, description: "", trackCount: 24 + i, spotifyUrl: "https://open.spotify.com/playlist/list" + i, coverUrl: null,
      })),
    } });
    // The Console asks whether the games and their API are up. GitHub Pages lets any site ask.
    if (/(^|\.)kaushrajesh\.com$/.test(url.hostname)) return route.fulfill({ headers: { "Access-Control-Allow-Origin": "*" }, body: "" });
    return route.abort();
  });
}

export async function authenticator(cdp, credential) {
  await cdp.send("WebAuthn.enable");
  const { authenticatorId } = await cdp.send("WebAuthn.addVirtualAuthenticator", { options: {
    protocol: "ctap2", transport: "internal", hasResidentKey: true, hasUserVerification: true,
    isUserVerified: true, automaticPresenceSimulation: true,
  } });
  if (credential) await cdp.send("WebAuthn.addCredential", { authenticatorId, credential });
  return async () => (await cdp.send("WebAuthn.getCredentials", { authenticatorId })).credentials[0];
}
