import { useSyncExternalStore } from "react";

const preference = () => matchMedia("(prefers-reduced-motion: reduce)");

function subscribe(change: () => void) {
  const query = preference();
  query.addEventListener("change", change);
  return () => query.removeEventListener("change", change);
}

export function useReducedMotion() {
  return useSyncExternalStore(subscribe, () => preference().matches, () => false);
}
