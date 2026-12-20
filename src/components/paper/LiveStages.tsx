"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";

function Film({ slug, active, label }: { slug: string; active: boolean; label?: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (!active) return;
    const video = ref.current!;
    const motion = matchMedia("(prefers-reduced-motion: no-preference)");
    let visible = false;
    function sync() {
      if (visible && motion.matches && !document.hidden) {
        // A visit to the index shouldn't download seven films.
        if (!video.src) video.src = `/previews/${slug}.mp4`;
        void video.play().catch(() => { /* The poster stays visible if playback is blocked. */ });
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
      className={label ? undefined : "absolute inset-0 size-full object-cover opacity-0 motion-safe:transition-opacity motion-safe:duration-300 motion-safe:data-[playing=true]:opacity-100"}
      muted loop playsInline preload="metadata"
      aria-label={label}
      aria-hidden={!label}
      poster={label || active ? `/prints/${slug}-alt.webp` : undefined}
      data-playing={active && playing}
      onPlaying={() => setPlaying(true)}
      onPause={() => setPlaying(false)}
      onError={() => setPlaying(false)}
    />
  );
}

export function ProjectCover({ slug, active, eager }: { slug: string; active: boolean; eager: boolean }) {
  return (
    <span className="project-cover relative block aspect-[850/548] overflow-hidden bg-[#e4e0d5]">
      <Image src={`/prints/${slug}.webp`} width={850} height={548} alt="" className="h-auto w-full" loading={eager ? "eager" : "lazy"} unoptimized />
      <Film slug={slug} active={active} />
    </span>
  );
}

export function DockStage() {
  return (
    <section id="demo" className="film-stage" aria-label="ThorDDD preview">
      <div className="stage-bar">
        <span className="mr-auto font-mono text-xs">USB docking simulation</span>
        <a href="https://github.com/Kaush10/ThorDDD" target="_blank" rel="noreferrer">Open ThorDDD ↗</a>
      </div>
      <Film slug="thorddd" active label="An Ayn Thor streams to a 2560 × 1440 monitor and a 1920 × 1080 monitor below it." />
    </section>
  );
}

export function GameStage() {
  return (
    <section id="demo" className="film-stage" aria-label="Wirt Dash preview">
      <div className="stage-bar">
        <span className="mr-auto font-mono text-xs">Gameplay preview</span>
        <a href="/wirt-dash/">Play Wirt Dash ↗</a>
      </div>
      <Film slug="wirt-dash" active label="Wirt Dash gameplay on the After Hours rooftops" />
    </section>
  );
}
