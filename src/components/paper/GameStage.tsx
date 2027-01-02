"use client";

import { useEffect, useRef, useState } from "react";
import { preload } from "react-dom";
import { lightestSharp } from "./LiveStages";
import { useViewportVideo } from "./motion";
import "./game-stage.css";

export function GameStage() {
  const player = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const { toggle } = useViewportVideo(player);

  useEffect(() => {
    const video = player.current!;
    video.src = lightestSharp(video, "/previews/wirt-dash.mp4", 16 / 9);
  }, []);

  useEffect(() => {
    const skipGame = ({ activation, viewTransition }: PageSwapEvent) => {
      if (activation?.entry.url === location.origin + "/wirt-dash/") viewTransition?.skipTransition();
    };
    window.addEventListener("pageswap", skipGame);
    return () => window.removeEventListener("pageswap", skipGame);
  }, []);

  preload("/prints/wirt-dash-alt.webp", { as: "image", fetchPriority: "high" });

  return (
    <section id="demo" className="film-stage" aria-label="Wirt Dash preview">
      <div className="stage-bar">
        <button type="button" aria-label={`${playing ? "Pause" : "Play"} gameplay preview`} onClick={toggle}>{playing ? "Pause" : "Play"}</button>
        <span className="mr-auto font-mono text-xs">Gameplay preview</span>
        <a href="/wirt-dash/">Play Wirt Dash ↗</a>
      </div>
      <video
        ref={player}
        width={2560}
        height={1440}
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
