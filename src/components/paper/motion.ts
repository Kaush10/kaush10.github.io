import { useEffect, type RefObject } from "react";

export const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";

/** Autoplays a film in view, unless the visitor paused it or prefers reduced motion. */
export function useViewportVideo(player: RefObject<HTMLVideoElement | null>) {
  useEffect(() => {
    const el = player.current!;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    let visible = false;
    let resume = true;
    function sync() {
      el.autoplay = visible && resume && !reduced.matches && !document.hidden;
      if (el.autoplay) void el.play().catch(() => {});
      else el.pause();
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (visible && !document.hidden) resume = !el.paused;
      visible = entry.isIntersecting;
      sync();
    });
    function onPreference() {
      if (visible && !document.hidden && reduced.matches) resume = !el.paused;
      sync();
    }
    function onVisibility() {
      if (visible && document.hidden) resume = !el.paused;
      sync();
    }
    observer.observe(el);
    reduced.addEventListener("change", onPreference);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      observer.disconnect();
      reduced.removeEventListener("change", onPreference);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [player]);
}

export function togglePlayback(video: HTMLVideoElement) {
  if (video.paused) void video.play().catch(() => {});
  else video.pause();
}
