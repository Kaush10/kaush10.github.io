"use client";

import { useEffect, useRef, useState } from "react";
import visor from "@/content/projects/ridu-station/visor.webp";
import { useViewportVideo } from "./ProjectGallery";
import "./ridu-stage.css";

const walkthrough = "/previews/ridu-iphone-walkthrough.mp4";
const chapters = [
  [0, "Launch visor"],
  [3, "Today"],
  [6, "Medium drawer"],
  [9, "Expanded drawer"],
  [12, "Pull planner"],
  [16, "Refunds"],
  [18.5, "Agent preview"],
  [20, "Yixuan"],
  [23, "Boss dossier"],
] as const;

function timestamp(seconds: number) {
  return `0:${String(Math.floor(seconds)).padStart(2, "0")}`;
}

export function RiduPhoneStage() {
  const stage = useRef<HTMLElement>(null);
  const player = useRef<HTMLVideoElement>(null);
  useViewportVideo(player);
  const expand = useRef<HTMLButtonElement>(null);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [cacheVideo, setCacheVideo] = useState(false);
  const pendingSeek = useRef<number | null>(null);
  const chapter = chapters.findLastIndex(([start]) => time >= start);

  // On hosts without byte ranges, use a seekable local copy after the first jump.
  useEffect(() => {
    if (!cacheVideo) return;
    const controller = new AbortController();
    const video = player.current!;
    let url: string | undefined;
    async function load() {
      const response = await fetch(walkthrough, { signal: controller.signal });
      if (!response.ok) throw new Error("Walkthrough unavailable");
      const blob = await response.blob();
      if (controller.signal.aborted) return;
      url = URL.createObjectURL(blob);
      video.src = url;
      video.currentTime = pendingSeek.current ?? 0;
      pendingSeek.current = null;
    }
    load().catch(() => {
      if (controller.signal.aborted) return;
      // Clear a Play pressed while the copy was downloading.
      video.pause();
      setFailed(true);
    });
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [cacheVideo]);

  useEffect(() => {
    function sync() {
      setExpanded(document.fullscreenElement === stage.current);
    }
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);

  useEffect(() => {
    if (!expanded) return;
    const button = expand.current!;
    const top = window.scrollY;
    const locked: HTMLElement[] = [];
    // Some mobile browsers only offer fullscreen for the video itself.
    for (let el: HTMLElement | null = stage.current; el && el !== document.body; el = el.parentElement) {
      for (const sibling of el.parentElement!.children) {
        if (sibling instanceof HTMLElement && sibling !== el && !sibling.inert) {
          locked.push(sibling);
          sibling.setAttribute("inert", "");
        }
      }
    }
    button.focus({ preventScroll: true });
    return () => {
      for (const el of locked) el.removeAttribute("inert");
      button.focus({ preventScroll: true });
      window.scrollTo({ top, behavior: "instant" });
    };
  }, [expanded]);

  async function toggleSize() {
    if (document.fullscreenElement === stage.current) return document.exitFullscreen();
    if (expanded) return setExpanded(false);
    try {
      await stage.current!.requestFullscreen();
    } catch {
      setExpanded(true);
    }
  }

  function seek(seconds: number) {
    const video = player.current!;
    video.autoplay = false;
    video.pause();
    setTime(seconds);
    const canSeek = video.seekable.length && video.seekable.end(0) > 0;
    if (pendingSeek.current !== null || (!cacheVideo && video.readyState > 0 && !canSeek)) {
      if (pendingSeek.current === null) {
        // Unload the stream so the old position cannot play while the copy downloads.
        // The empty player keeps the latest Play or Pause, and the copy starts in that state.
        video.removeAttribute("src");
        video.load();
        // load() drops the pause event queued above.
        setPlaying(false);
      }
      pendingSeek.current = seconds;
      setCacheVideo(true);
    } else {
      video.currentTime = seconds;
    }
  }

  function togglePlayback() {
    const video = player.current!;
    if (video.paused) void video.play().catch(() => {});
    else video.pause();
  }

  return (
    <section id="demo" ref={stage} className="live-stage ridu-player" aria-label="Ridu Station iPhone walkthrough"
      data-expanded={expanded} onKeyDown={event => {
        if (event.key === "Escape" && expanded) void toggleSize();
      }}>
      <div className="stage-bar">
        <button disabled={failed} onClick={togglePlayback}>{playing ? "Pause" : "Play"}</button>
        <span className="font-mono text-xs tabular-nums">{timestamp(time)}</span>
        <input type="range" min="0" max="26" step="0.1" value={time} aria-label="Walkthrough position"
          aria-valuetext={`${timestamp(time)}, ${chapters[chapter][1]}`} disabled={failed}
          onChange={event => seek(event.target.valueAsNumber)} />
        <span className="font-mono text-xs">0:26</span>
        <button ref={expand} aria-expanded={expanded} onClick={toggleSize}>{expanded ? "Exit fullscreen" : "Expand ↗"}</button>
      </div>
      <div className="ridu-theater">
        <button className="ridu-phone" onClick={togglePlayback} disabled={failed}
          aria-label={playing ? "Pause walkthrough" : "Play walkthrough"}>
          <video ref={player} muted loop playsInline preload="metadata" poster={visor.src}
            src={walkthrough}
            onTimeUpdate={event => { if (pendingSeek.current === null) setTime(event.currentTarget.currentTime); }}
            onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onError={() => setFailed(true)} />
        </button>
        <div className="ridu-chapters" role="group" aria-label="Walkthrough chapters">
          {failed ? <p role="alert">Video unavailable. The iPhone screens are below.</p> :
            chapters.map(([start, name], i) =>
              <button key={start} aria-current={chapter === i ? "step" : undefined} onClick={() => seek(start)}>
                {name}<span aria-hidden>{timestamp(start)}</span>
              </button>
            )}
        </div>
      </div>
      <p className="stage-note">Rendered iPhone walkthrough. Select a chapter to pause.</p>
    </section>
  );
}
