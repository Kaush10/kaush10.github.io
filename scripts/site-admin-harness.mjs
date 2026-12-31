// Build with NEXT_PUBLIC_SITE_ADMIN_API_URL=https://api.site.test:8793 and
// NEXT_PUBLIC_SPOTIFY_API_URL=https://api.site.test:8792. Every host stays in Playwright.
import { realpathSync } from "node:fs";
import { join } from "node:path";
import { staticResponse } from "./serve-export.mjs";
import worker from "../workers/site-admin/src/index.mjs";
import { memoryEnv } from "../workers/site-admin/memory-kv.mjs";

export const site = "https://site.test";
export const admin = "https://admin.site.test";
export const api = "https://api.site.test:8793";

export const out = realpathSync(join(import.meta.dirname, "../out"));

export function serveStatic(route, url) {
  const request = route.request();
  return route.fulfill(staticResponse(out, url.pathname, request.method(), request.headers().range));
}

export function localWorker() {
  return memoryEnv({ ALLOWED_ORIGINS: site, ADMIN_ORIGINS: admin });
}

// The browser supplies Origin and cookies. Only the storage behind SiteAccess is in memory.
// Playwright WebKit's synthetic route.fulfill drops Set-Cookie headers, so mirror them into the
// context's real cookie jar on WebKit while letting WebKit decide when to send Cookie headers.
export function serve(page, env) {
  const isWebKit = page.context().browser()?.browserType().name() === "webkit";
  return page.route("**/*", async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin === site || url.origin === admin) {
      return serveStatic(route, url);
    }
    if (url.origin === api) {
      const headers = { ...await request.allHeaders() };
      if (isWebKit && !headers.cookie && request.method() !== "OPTIONS" && url.pathname !== "/locks") {
        const stored = await page.context().cookies(url.href);
        if (stored.length) headers.cookie = stored.map(({ name, value }) => `${name}=${value}`).join("; ");
      }
      const response = await worker.fetch(new Request(url, {
        method: request.method(), headers, body: request.postDataBuffer(),
      }), env);
      const resHeaders = Object.fromEntries(response.headers);
      if (isWebKit) {
        const setCookie = response.headers.get("set-cookie");
        if (setCookie) {
          delete resHeaders["set-cookie"];
          const [pair, ...attrs] = setCookie.split(/;\s*/);
          const eq = pair.indexOf("=");
          const name = pair.slice(0, eq);
          const value = pair.slice(eq + 1);
          const maxAge = attrs.find(attr => /^max-age=/i.test(attr));
          const sameSite = attrs.find(attr => /^samesite=/i.test(attr))?.split("=")[1];
          if (maxAge && Number(maxAge.split("=")[1]) <= 0) {
            await page.context().clearCookies({ name, domain: url.hostname });
          } else {
            await page.context().addCookies([{
              name, value, url: url.origin, httpOnly: true, secure: true,
              ...(sameSite ? { sameSite } : {}),
            }]);
          }
        }
      }
      return route.fulfill({ status: response.status, headers: resHeaders, body: Buffer.from(await response.arrayBuffer()) });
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

/** How a locked door is lit: its ground, ink, form controls and dot, and whether anything inverts it. */
export function doorLight(page) {
  return page.locator("[data-door]").evaluate(door => {
    const style = el => getComputedStyle(el);
    return {
      ground: style(door).backgroundColor, ink: style(door).color, controls: style(door).colorScheme,
      dot: style(door.querySelector("[data-tone]")).backgroundColor,
      filters: [document.documentElement, door, document.querySelector("[data-home-mark] img")].map(el => style(el).filter).join(),
    };
  });
}
export const LIGHT = { ground: "rgb(238, 238, 234)", ink: "rgb(20, 20, 19)", controls: "light", dot: "rgb(196, 122, 0)", filters: "none,none,none" };
export const DARK = { ground: "rgb(0, 0, 0)", ink: "rgb(237, 237, 237)", controls: "dark", dot: "rgb(245, 165, 36)", filters: "none,none,none" };

export async function authenticator(cdp, credential) {
  await cdp.send("WebAuthn.enable");
  const { authenticatorId } = await cdp.send("WebAuthn.addVirtualAuthenticator", { options: {
    protocol: "ctap2", transport: "internal", hasResidentKey: true, hasUserVerification: true,
    isUserVerified: true, automaticPresenceSimulation: true,
  } });
  if (credential) await cdp.send("WebAuthn.addCredential", { authenticatorId, credential });
  return async () => (await cdp.send("WebAuthn.getCredentials", { authenticatorId })).credentials[0];
}
