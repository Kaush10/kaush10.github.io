"use client";

import { type RefObject, useEffect, useRef, useState } from "react";
import { useViewportVideo } from "./motion";

function release(video: HTMLVideoElement) {
  if (!video.hasAttribute("src")) return;
  video.pause();
  video.removeAttribute("src");
  video.load();
}

const LIGHT_WIDTH = 1200;

function lightestSharp(video: HTMLVideoElement, src: string, shape: number) {
  const shown = Math.max(video.clientWidth, video.clientHeight * shape) * devicePixelRatio;
  return shown <= LIGHT_WIDTH ? src.replace(".mp4", `-${LIGHT_WIDTH}.mp4`) : src;
}

/** Fills the frame around it. `focus` is where the subject sits, for a frame that crops the sides. */
export function Film({ src, active, focus, shape }: { src: string; active: boolean; focus?: string; shape?: number }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const video = ref.current!;
    return () => release(video);
  }, [src]);

  useEffect(() => {
    const video = ref.current!;
    if (!active) {
      if (!video.getAttribute("src")) return;
      // Hold the last frame while the cover fades out, then release the decoder.
      const onVisibility = () => { if (document.hidden) release(video); };
      const timer = window.setTimeout(() => release(video), 750);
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
        if (!video.src) video.src = shape ? lightestSharp(video, src, shape) : src;
        // A film that has faded away starts over, from the frame that its picture shows
        else if (getComputedStyle(video).opacity === "0") video.currentTime = 0;
        void video.play().catch(() => { /* The still stays visible if playback is blocked. */ });
      } else {
        video.pause();
        if (!motion.matches) release(video);
      }
    }
    let disposed = false;
    const observer = new IntersectionObserver(entries => {
      if (disposed) return;
      visible = entries.at(-1)!.isIntersecting;
      sync();
    });
    observer.observe(video);
    motion.addEventListener("change", sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      disposed = true;
      observer.disconnect();
      motion.removeEventListener("change", sync);
      document.removeEventListener("visibilitychange", sync);
      video.pause();
    };
  }, [active, src, shape]);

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
  const { toggle } = useViewportVideo(player);

  useEffect(() => {
    const video = player.current!;
    video.src = lightestSharp(video, "/previews/wirt-dash.mp4", 16 / 9);
  }, []);

  useEffect(() => {
    // The standalone game doesn't opt in to cross-document fades.
    const skipGame = ({ activation, viewTransition }: PageSwapEvent) => {
      if (activation?.entry.url === location.origin + "/wirt-dash/") viewTransition?.skipTransition();
    };
    window.addEventListener("pageswap", skipGame);
    return () => window.removeEventListener("pageswap", skipGame);
  }, []);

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
        poster="/prints/wirt-dash-alt.webp"
        aria-label="Wirt Dash gameplay racing the Gold ghost through After Hours"
        onClick={toggle}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onError={() => setPlaying(false)}
      />
    </section>
  );
}
