"use client";

import { useEffect, useLayoutEffect, useState, useSyncExternalStore } from "react";

type Theme = "light" | "dark";

// The theme lives on <html data-theme> for as long as /about/ is up: set before
// first paint by ThemeScript, or by ThemeToggle when coming from another room.
// Light mode inverts the whole page (see room.css). The room opens dark unless
// the visitor has chosen light.

const THEME_SCRIPT = `(function(){var t="dark";try{if(localStorage.getItem("theme")==="light")t="light"}catch(e){}document.documentElement.dataset.theme=t})()`;

/** Runs as the page is parsed. A browser never runs a script that arrives by navigation, and React warns about one, so there it is inert. */
export function ThemeScript() {
  return (
    <script
      type={typeof window === "undefined" ? "text/javascript" : "text/plain"}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }}
    />
  );
}

function savedTheme(): Theme {
  try {
    return localStorage.getItem("theme") === "light" ? "light" : "dark";
  } catch {
    return "dark";
  }
}

function readTheme(): Theme {
  if (typeof document === "undefined") return "dark";
  return document.documentElement.dataset.theme === "light" ? "light" : "dark";
}

function getServerTheme(): Theme {
  return "dark";
}

function syncThemeColor(theme: Theme) {
  // Browser chrome (e.g. Safari's toolbar tint) follows the page.
  document
    .querySelectorAll('meta[name="theme-color"]')
    .forEach((meta) =>
      meta.setAttribute("content", theme === "light" ? "#ffffff" : "#141416"),
    );
}

function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  syncThemeColor(theme);
}

function subscribe(onChange: () => void) {
  const observer =
    typeof MutationObserver !== "undefined"
      ? new MutationObserver(onChange)
      : null;
  observer?.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme"],
  });

  const onStorage = (event: StorageEvent) => {
    if (event.key !== "theme" && event.key !== null) return;
    try {
      if (event.storageArea !== localStorage) return;
    } catch {
      return;
    }
    const next: Theme = event.newValue === "light" ? "light" : "dark";
    if (readTheme() !== next) {
      applyTheme(next);
      onChange();
    } else {
      syncThemeColor(next);
    }
  };

  window.addEventListener("storage", onStorage);
  return () => {
    observer?.disconnect();
    window.removeEventListener("storage", onStorage);
  };
}

/**
 * The switch: a small pendant lamp hanging from the top edge of the screen,
 * like the page's other lamps. Lit in dark mode, an ink dot in light mode
 * (the page inverts). Clicking pulls its cord: it dips and springs back and
 * the bulb flickers.
 */
export function ThemeToggle() {
  const theme = useSyncExternalStore(
    subscribe,
    readTheme,
    getServerTheme,
  );
  // Counts pulls; it keys the lamp so each pull replays the animation, and
  // nothing plays on load.
  const [pulls, setPulls] = useState(0);

  // The choice stays saved, but the attribute leaves with the room.
  useLayoutEffect(() => {
    applyTheme(savedTheme());
    return () => { delete document.documentElement.dataset.theme; };
  }, []);

  useEffect(() => {
    syncThemeColor(theme);
  }, [theme]);

  const toggle = () => {
    const next: Theme = theme === "light" ? "dark" : "light";
    // Dark is the default, so only a light choice needs remembering.
    try {
      if (next === "light") localStorage.setItem("theme", "light");
      else localStorage.removeItem("theme");
    } catch {}
    applyTheme(next);
    setPulls((n) => n + 1);
  };

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={theme === "light"}
      aria-label={
        theme === "light" ? "Switch to dark mode" : "Switch to light mode"
      }
      title={theme === "light" ? "Dark mode" : "Light mode"}
      className="theme-lamp fixed top-0 right-3 z-[60] h-[calc(env(safe-area-inset-top)+3rem)] w-9 focus-visible:outline-none md:right-5"
    >
      <span aria-hidden className="room-chrome absolute inset-0 [--chrome-delay:0.9s]">
        <span key={pulls} className={`theme-lamp-hang ${pulls ? "is-pulled" : ""}`}>
          <span className="theme-lamp-cord" />
          <span className="theme-lamp-bulb" />
        </span>
      </span>
    </button>
  );
}
