const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Only WebKit knows this property. Its 26.0 crashes when some of these pages arrive in a view transition. */
export const NO_CROSSFADE = "(-webkit-nbsp-mode: space)";

/** Whether page loads on this origin cross-fade by themselves (see CrossFade.tsx). */
export const crossfades = () => "CSSViewTransitionRule" in window && !CSS.supports(NO_CROSSFADE);

/** Fades in what is about to be on the page, over the page's own ground. */
export function appear() {
  if (still()) return;
  for (const part of document.querySelectorAll("body > :not(.site-header, .veil)")) {
    part.animate({ opacity: [0, 1] }, { duration: 280, easing: "cubic-bezier(0.4, 0, 0.2, 1)" });
  }
}

/** Leaves by a veil in the next page's colour, for a page load that can't cross-fade. `paper` is for a page that leads to both. */
export function leave(href: string, to?: "paper") {
  if (document.querySelector(".leaving")) return;
  if (still()) return location.assign(href);
  const veil = document.body.appendChild(document.createElement("div"));
  veil.className = "leaving";
  if (to) veil.dataset.to = to;
  const fall = veil.animate({ opacity: [0, 1] }, { duration: 240, easing: "cubic-bezier(0.65, 0, 0.35, 1)", fill: "both" });
  let recovery = 0;
  const clear = () => {
    clearTimeout(recovery);
    window.removeEventListener("pagehide", hide);
    window.removeEventListener("pageshow", lift);
    veil.remove();
  };
  // A cancelled load or a 204 can leave this document in place.
  fall.oncancel = clear;
  fall.onfinish = () => {
    recovery = window.setTimeout(clear, 4000);
    location.assign(href);
  };
  function hide() {
    clearTimeout(recovery);
    fall.onfinish = null;
  }
  // Back can bring this same page back, with the veil still down.
  function lift({ persisted }: PageTransitionEvent) {
    if (!persisted) return;
    window.removeEventListener("pageshow", lift);
    if (still()) return clear();
    fall.onfinish = clear;
    fall.reverse();
  }
  window.addEventListener("pagehide", hide, { once: true });
  window.addEventListener("pageshow", lift);
}
