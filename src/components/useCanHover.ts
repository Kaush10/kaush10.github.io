"use client";

import { useSyncExternalStore } from "react";

const FINE_HOVER = "(hover: hover) and (pointer: fine)";

function subscribeFineHover(onChange: () => void) {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return () => {};
  }
  const query = window.matchMedia(FINE_HOVER);
  if (typeof query.addEventListener === "function") {
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }
  if (typeof query.addListener === "function") {
    query.addListener(onChange);
    return () => query.removeListener(onChange);
  }
  return () => {};
}

function getFineHoverSnapshot() {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia(FINE_HOVER).matches;
}

function getFineHoverServerSnapshot() {
  return false;
}

export function useCanHover() {
  return useSyncExternalStore(
    subscribeFineHover,
    getFineHoverSnapshot,
    getFineHoverServerSnapshot,
  );
}
