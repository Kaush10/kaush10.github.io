"use client";

import Image from "next/image";
import { type RefObject, useEffect, useRef, useState } from "react";
import { togglePlayback, useViewportVideo } from "./motion";

/** These have no film. Their plates carry real screens instead. */
const STILLS = ["thorddd", "fuhdev"];
/** Where a film's subject sits, for a frame that crops its sides. The rest are centered. */
const FOCUS: Record<string, string> = { vinskal: "14% 50%", "wirt-dash": "36% 50%" };

function Film({ slug, active }: { slug: string; active: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (!active) return;
    const video = ref.current!;
    const motion = matchMedia("(prefers-reduced-motion: no-preference)");
    let visible = false;
    function sync() {
      if (visible && motion.matches && !document.hidden) {
        if (!video.src) video.src = `/previews/${slug}.mp4`;
        void video.play().catch(() => { /* The print stays visible if playback is blocked. */ });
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
  }, [active, slug]);

  return (
    <video
      ref={ref}
      className="absolute -inset-px size-[calc(100%+2px)] max-w-none object-cover opacity-0 motion-safe:transition-opacity motion-safe:duration-300 motion-safe:data-[playing=true]:opacity-100"
      style={{ objectPosition: FOCUS[slug] }}
      muted loop playsInline preload="metadata"
      aria-hidden
      data-playing={active && playing}
      onPlaying={() => setPlaying(true)}
      onPause={() => setPlaying(false)}
      onError={() => setPlaying(false)}
    />
  );
}

/** Decodes every picture inside as soon as it arrives, so none is still blank the first time it is shown. */
export function useWarmImages(root: RefObject<HTMLElement | null>) {
  useEffect(() => {
    for (const image of root.current!.querySelectorAll("img")) image.decode().catch(() => {});
  }, [root]);
}

/**
 * `first` is the one that shows on arrival. The rest load right behind it, whether or not they are on screen.
 * `stage` swaps the print for its taller plate wherever paper.css sets the stage.
 */
export function ProjectCover({ slug, active, first = false, stage = false }: { slug: string; active: boolean; first?: boolean; stage?: boolean }) {
  return (
    <span className="project-cover relative block aspect-[850/548] overflow-hidden bg-[#e4e0d5]">
      <picture>
        {stage && <source media="(min-width: 900px) and (hover: hover)" srcSet={`/prints/${slug}-stage.webp`} />}
        <Image src={`/prints/${slug}.webp`} width={850} height={548} alt="" className="h-auto w-full" loading="eager" decoding="async" fetchPriority={first ? "high" : "low"} unoptimized />
      </picture>
      {!STILLS.includes(slug) && <Film slug={slug} active={active} />}
    </span>
  );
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
