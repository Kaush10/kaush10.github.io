"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

type Theme = "light" | "dark";

// The theme lives on <html data-theme>, set before first paint by the script
// in app/(classic)/layout.tsx. Light mode inverts the whole page (see room.css). The
// site opens dark unless the visitor has chosen light.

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
      meta.setAttribute("content", theme === "light" ? "#ffffff" : "#000000"),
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
      <span
        key={pulls}
        aria-hidden
        className={`theme-lamp-hang room-chrome [--chrome-delay:0.5s] ${pulls ? "is-pulled" : ""}`}
      >
        <span className="theme-lamp-cord" />
        <span className="theme-lamp-bulb" />
      </span>
    </button>
  );
}
