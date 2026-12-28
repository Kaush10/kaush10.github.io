import { useEffect, useRef, type RefObject } from "react";

export const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";

/** Autoplays a film in view, unless the visitor paused it or prefers reduced motion. */
export function useViewportVideo(player: RefObject<HTMLVideoElement | null>) {
  const resume = useRef(true);
  useEffect(() => {
    const el = player.current!;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    let visible = false;
    let allowed = false;
    let autoPaused = false;
    const onPause = () => {
      if (!autoPaused) resume.current = false;
      autoPaused = false;
    };
    const onPlay = () => { resume.current = true; };
    if (el.controls) {
      el.addEventListener("play", onPlay);
      el.addEventListener("pause", onPause);
    }
    function sync() {
      const next = visible && !reduced.matches && !document.hidden;
      if (next === allowed && visible && !document.hidden) return;
      // Capture a visitor's pause only once, before the first automatic pause.
      if (allowed && !next) resume.current = !el.paused;
      allowed = next;
      el.autoplay = allowed && resume.current;
      if (el.autoplay) void el.play().catch(() => {});
      else if (!el.paused) {
        autoPaused = true;
        el.pause();
      }
    }
    const observer = new IntersectionObserver(entries => {
      visible = entries.at(-1)!.isIntersecting;
      sync();
    });
    observer.observe(el);
    reduced.addEventListener("change", sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      el.removeEventListener("play", onPlay);
      el.removeEventListener("pause", onPause);
      observer.takeRecords();
      observer.disconnect();
      reduced.removeEventListener("change", sync);
      document.removeEventListener("visibilitychange", sync);
      el.autoplay = false;
      el.pause();
    };
  }, [player]);
  // Choosing a chapter is also a pause, even when motion is already reduced.
  function pause() {
    const video = player.current!;
    resume.current = false;
    video.removeAttribute("autoplay");
    video.pause();
  }
  function toggle() {
    const video = player.current!;
    if (video.error) video.load();
    if (!video.paused) return pause();
    resume.current = true;
    void video.play().catch(() => {});
  }
  return { pause, toggle };
}
