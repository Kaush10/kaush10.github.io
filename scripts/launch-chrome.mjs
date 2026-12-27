import { chromium } from "playwright-core";

/** Every check drives Chrome through here, so that none of them can be heard. */
export function launchChrome(args = [], options = {}) {
  return chromium.launch({
    headless: true,
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" }),
    ...options,
    args: ["--mute-audio", ...args],
  });
}
