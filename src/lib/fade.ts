const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Only WebKit knows this property. Its 26.0 crashes when some of these pages arrive in a view transition. */
export const NO_CROSSFADE = "(-webkit-nbsp-mode: space)";

/** Whether page loads on this origin cross-fade by themselves (see CrossFade.tsx). */
export const crossfades = () => "CSSViewTransitionRule" in window && !CSS.supports(NO_CROSSFADE);

/** Fades in what is about to be on the page, over the page's own ground. */
export function appear() {
  if (!still()) document.body.animate({ opacity: [0, 1] }, { duration: 280, easing: "cubic-bezier(0.4, 0, 0.2, 1)" });
}

/** Leaves by a veil in the next page's colour, for a page load that can't cross-fade. `paper` is for a page that leads to both. */
export function leave(href: string, to?: "paper") {
  if (still()) return location.assign(href);
  const veil = document.body.appendChild(document.createElement("div"));
  veil.className = "leaving";
  if (to) veil.dataset.to = to;
  const fall = veil.animate({ opacity: [0, 1] }, { duration: 240, easing: "cubic-bezier(0.65, 0, 0.35, 1)", fill: "both" });
  fall.onfinish = () => location.assign(href);
  // Back can bring this same page back, with the veil still down.
  window.addEventListener("pageshow", function lift({ persisted }) {
    if (!persisted) return;
    window.removeEventListener("pageshow", lift);
    fall.onfinish = () => veil.remove();
    fall.reverse();
  });
}
