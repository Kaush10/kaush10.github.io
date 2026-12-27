"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import topDrawer from "@/content/projects/ridu-station/screen-top-drawer.webp";
import { moveFocus } from "./keyboard";
import { togglePlayback, useViewportVideo } from "./motion";
import "./ridu-stage.css";

const walkthrough = "/previews/ridu-iphone-walkthrough.mp4";
const chapters = [
  [0, "Top Drawer"],
  [5, "Yixuan's discs"],
  [10, "Remielle's discs"],
  [15, "W-Engines"],
] as const;
const duration = 20;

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
  const [source, setSource] = useState<"stream" | "copy" | "failed">("stream");
  const [loading, setLoading] = useState(false);
  const pendingSeek = useRef<number | null>(null);
  const failed = source === "failed";
  const chapter = chapters.findLastIndex(([start]) => time >= start);

  // On hosts without byte ranges, use a seekable local copy after the first jump.
  useEffect(() => {
    if (source !== "copy") return;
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
      setSource("failed");
    });
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [source]);

  // timeupdate fires about four times a second, too coarse for the playhead.
  useEffect(() => {
    if (!playing) return;
    let last = -1;
    let frame = requestAnimationFrame(function follow() {
      if (!document.hidden && pendingSeek.current === null) {
        const current = player.current!.currentTime;
        if (Math.abs(current - last) >= 0.03) {
          last = current;
          setTime(current);
        }
      }
      frame = requestAnimationFrame(follow);
    });
    return () => cancelAnimationFrame(frame);
  }, [playing]);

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
    setLoading(true);
    const canSeek = video.seekable.length && video.seekable.end(0) > 0;
    if (pendingSeek.current !== null || failed || (source === "stream" && video.readyState > 0 && !canSeek)) {
      if (pendingSeek.current === null) {
        // Unload the stream so the old position cannot play while the copy downloads.
        // The empty player keeps the latest Play or Pause, and the copy starts in that state.
        video.removeAttribute("src");
        video.load();
        // load() drops the pause event queued above.
        setPlaying(false);
      }
      pendingSeek.current = seconds;
      setSource("copy");
    } else {
      video.currentTime = seconds;
    }
  }

  function toggle() {
    if (failed) seek(time);
    togglePlayback(player.current!);
  }

  function scrub(event: KeyboardEvent) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const back = Math.max(0, time - 1);
    const forward = Math.min(duration, time + 1);
    const target = {
      ArrowLeft: back,
      ArrowDown: back,
      ArrowRight: forward,
      ArrowUp: forward,
      PageDown: chapters[chapter - 1]?.[0] ?? 0,
      PageUp: chapters[chapter + 1]?.[0] ?? duration,
    }[event.key];
    if (target === undefined && event.key !== " ") return;
    event.preventDefault();
    if (target === undefined) toggle();
    // Seeking to the end twice would loop the film back to the start.
    else if (target !== time) seek(target);
  }

  const end = (i: number) => chapters[i + 1]?.[0] ?? duration;
  const played = (i: number) => Math.min(1, Math.max(0, (time - chapters[i][0]) / (end(i) - chapters[i][0])));

  return (
    <section id="demo" ref={stage} className="ridu-player" aria-label="Ridu Station iPhone walkthrough"
      data-expanded={expanded} onKeyDown={event => {
        if (event.key === "Escape" && expanded) void toggleSize();
      }}>
      <div className="stage-bar">
        <button onClick={toggle}>{failed ? "Retry" : playing ? "Pause" : "Play"}</button>
        <span className="font-mono text-xs tabular-nums">{timestamp(time)}</span>
        <div className="ridu-scrubber">
          <div aria-hidden>
            {chapters.map(([start], i) => <i key={start} style={{ flexGrow: end(i) - start, backgroundSize: `${played(i) * 100}%` }} />)}
          </div>
          <input type="range" min="0" max={duration} step="0.1" value={time} aria-label="Walkthrough position"
            aria-valuetext={`${timestamp(time)}, ${chapters[chapter][1]}`} onKeyDown={scrub}
            onChange={event => seek(event.target.valueAsNumber)} />
        </div>
        <span className="font-mono text-xs">{timestamp(duration)}</span>
        <button ref={expand} aria-expanded={expanded} onClick={toggleSize}>{expanded ? "Exit fullscreen" : "Expand ↗"}</button>
      </div>
      <div className="ridu-theater">
        <div className="ridu-phone" aria-busy={loading && !failed}>
          <button onClick={toggle} aria-label={playing ? "Pause walkthrough" : "Play walkthrough"}>
            <video ref={player} muted loop playsInline preload="metadata" poster={topDrawer.src}
              src={walkthrough}
              onLoadedData={() => setLoading(false)} onSeeked={() => setLoading(false)}
              onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onError={() => setSource("failed")} />
          </button>
          {failed ? <p role="alert">Video unavailable. The iPhone screens are below.</p> : loading && <p>Loading</p>}
        </div>
        <div className="ridu-chapters" role="group" aria-label="Walkthrough chapters"
          onKeyDown={event => moveFocus(event, "button", "xy")?.click()}>
          {chapters.map(([start, name], i) =>
            <button key={start} tabIndex={chapter === i ? 0 : -1} aria-current={chapter === i ? "step" : undefined} onClick={() => seek(start)}>
              {name}<span aria-hidden>{timestamp(start)}</span>
              {chapter === i && <i aria-hidden style={{ transform: `scaleX(${played(i)})` }} />}
            </button>
          )}
        </div>
      </div>
      <p className="stage-note">iPhone walkthrough. Pick a chapter to jump and pause.</p>
    </section>
  );
}
