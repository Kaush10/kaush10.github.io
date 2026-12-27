"use client";

import { type RefObject, useEffect, useRef, useState } from "react";
import { togglePlayback, useViewportVideo } from "./motion";

/** Fills the frame around it. `focus` is where the subject sits, for a frame that crops the sides. */
export function Film({ src, active, focus }: { src: string; active: boolean; focus?: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const video = ref.current!;
    if (!active) {
      if (!video.getAttribute("src")) return;
      // Hold the last frame while the cover fades out, then release the decoder.
      const release = () => {
        if (!video.getAttribute("src")) return;
        video.pause();
        video.removeAttribute("src");
        video.load();
      };
      const onVisibility = () => { if (document.hidden) release(); };
      const timer = window.setTimeout(release, 750);
      document.addEventListener("visibilitychange", onVisibility);
      return () => {
        clearTimeout(timer);
        document.removeEventListener("visibilitychange", onVisibility);
      };
    }
    const motion = matchMedia("(prefers-reduced-motion: no-preference)");
    let visible = false;
    function sync() {
      if (visible && motion.matches && !document.hidden) {
        if (!video.src) video.src = src;
        // A film that has faded away starts over, from the frame that its picture shows
        else if (getComputedStyle(video).opacity === "0") video.currentTime = 0;
        void video.play().catch(() => { /* The still stays visible if playback is blocked. */ });
      } else {
        video.pause();
        if (!motion.matches && video.src) {
          video.removeAttribute("src");
          video.load();
        }
      }
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });
    observer.observe(video);
    motion.addEventListener("change", sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      observer.disconnect();
      motion.removeEventListener("change", sync);
      document.removeEventListener("visibilitychange", sync);
      video.pause();
    };
  }, [active, src]);

  return (
    <video
      ref={ref}
      className="absolute -inset-px size-[calc(100%+2px)] max-w-none object-cover opacity-0 motion-safe:transition-opacity motion-safe:duration-300 motion-safe:data-[playing=true]:opacity-100"
      style={{ objectPosition: focus }}
      muted loop playsInline preload="metadata"
      aria-hidden
      data-playing={active && playing}
      onPlaying={() => setPlaying(true)}
      onPause={() => setPlaying(false)}
      onError={() => setPlaying(false)}
    />
  );
}

/** Decodes pictures inside during idle time so they never contend with initial paint, yet stay ready before hover. `content` is anything that changes when more come in. */
export function useWarmImages(root: RefObject<HTMLElement | null>, content?: unknown) {
  useEffect(() => {
    let cancelled = false;
    const start = () => {
      const images = Array.from(root.current?.querySelectorAll("img") ?? []);
      let next = 0;
      const run = () => {
        if (cancelled || next >= images.length) return;
        const img = images[next++];
        img.decode().catch(() => {}).finally(run);
      };
      // Decode two at a time to keep main-thread decode bursts tiny.
      for (let i = 0; i < 2; i++) run();
    };
    const hasIdle = typeof window.requestIdleCallback === "function";
    const idle = hasIdle
      ? window.requestIdleCallback(start, { timeout: 600 })
      : globalThis.setTimeout(start, 150);
    return () => {
      cancelled = true;
      if (hasIdle) window.cancelIdleCallback(idle as number);
      else globalThis.clearTimeout(idle);
    };
  }, [root, content]);
}

export function GameStage() {
  const player = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  useViewportVideo(player);

  function toggle() {
    togglePlayback(player.current!);
  }

  return (
    <section id="demo" className="film-stage" aria-label="Wirt Dash preview">
      <div className="stage-bar">
        <button type="button" aria-label={`${playing ? "Pause" : "Play"} gameplay preview`} onClick={toggle}>{playing ? "Pause" : "Play"}</button>
        <span className="mr-auto font-mono text-xs">Gameplay preview</span>
        <a href="/wirt-dash/">Play Wirt Dash ↗</a>
      </div>
      <video
        ref={player}
        muted loop playsInline preload="none"
        src="/previews/wirt-dash.mp4"
        poster="/prints/wirt-dash-alt.webp"
        aria-label="Wirt Dash gameplay racing the Gold ghost through Freefall"
        onClick={toggle}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
      />
    </section>
  );
}
