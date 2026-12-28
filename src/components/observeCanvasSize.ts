/** CSS pixels can stay the same when a window moves between displays. */
export function observeCanvasSize(element: Element, resize: () => void, signal: AbortSignal) {
  const observer = new ResizeObserver(resize);
  observer.observe(element);
  signal.addEventListener("abort", () => observer.disconnect());
  function watchDensity() {
    matchMedia(`(resolution: ${devicePixelRatio}dppx)`).addEventListener("change", () => {
      watchDensity();
      resize();
    }, { once: true, signal });
  }
  watchDensity();
}
