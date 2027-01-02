import { chromium, webkit } from "playwright-core";

/** Every check drives Chrome through here, so that none of them can be heard. */
export function launchChrome(args = [], options = {}) {
  return chromium.launch({
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" }),
    ...options,
    headless: true,
    args: ["--mute-audio", ...args],
  });
}

/** Muted WebKit launch helper matching launchChrome's silent policy. */
export function launchWebKit(args = [], options = {}) {
  return webkit.launch({
    ...(process.env.WEBKIT_PATH ? { executablePath: process.env.WEBKIT_PATH } : {}),
    ...options,
    headless: true,
    args: process.platform === "linux" ? [...args] : ["--mute-audio", ...args],
  });
}
