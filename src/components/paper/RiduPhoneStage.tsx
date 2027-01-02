"use client";

import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { preload } from "react-dom";
import topDrawer from "@/content/projects/ridu-station/screen-top-drawer.webp";
import { moveFocus } from "./keyboard";
import { useViewportVideo } from "./motion";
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

function chapterAt(seconds: number) {
  return Math.max(0, chapters.findLastIndex(([start]) => seconds >= start));
}

function playedIn(i: number, seconds: number) {
  const start = chapters[i][0];
  const end = chapters[i + 1]?.[0] ?? duration;
  return Math.min(1, Math.max(0, (seconds - start) / (end - start)));
}

export function RiduPhoneStage() {
  const stage = useRef<HTMLElement>(null);
  const player = useRef<HTMLVideoElement>(null);
  const { pause, toggle: togglePlayback } = useViewportVideo(player);
  const expand = useRef<HTMLButtonElement>(null);
  const timeLabel = useRef<HTMLSpanElement>(null);
  const slider = useRef<HTMLInputElement>(null);
  const segmentBars = useRef<(HTMLSpanElement | null)[]>([]);
  const chapterBar = useRef<HTMLElement>(null);
  const timeRef = useRef(0);
  const lastSecRef = useRef(0);
  const chapterRef = useRef(0);
  const [chapter, setChapter] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [source, setSource] = useState<"stream" | "copy" | "failed">("stream");
  const [loading, setLoading] = useState(false);
  const pendingSeek = useRef<number | null>(null);
  const failed = source === "failed";
  const attachPlayer = useCallback((video: HTMLVideoElement | null) => {
    player.current = video;
    // The exported video can fail before React attaches its error listener.
    if (video?.error) setSource("failed");
  }, []);

  // Drive scrubber, playhead, and timestamp directly via refs to avoid 33Hz React re-renders.
  function syncPlayhead(seconds: number) {
    timeRef.current = seconds;
    const ch = chapterAt(seconds);
    for (let i = 0; i < chapters.length; i++) {
      const bar = segmentBars.current[i];
      if (bar) bar.style.transform = `scaleX(${playedIn(i, seconds).toFixed(4)})`;
    }
    if (chapterBar.current) {
      chapterBar.current.style.transform = `scaleX(${playedIn(ch, seconds).toFixed(4)})`;
    }
    if (slider.current) slider.current.value = String(seconds);
    const sec = Math.floor(seconds);
    if (sec !== lastSecRef.current || ch !== chapterRef.current) {
      lastSecRef.current = sec;
      const label = timestamp(seconds);
      if (timeLabel.current) timeLabel.current.textContent = label;
      slider.current?.setAttribute("aria-valuetext", `${label}, ${chapters[ch][1]}`);
    }
    if (ch !== chapterRef.current) {
      chapterRef.current = ch;
      setChapter(ch);
    }
  }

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

  // Keep the active chapter's progress bar aligned right after React swaps the chapter element.
  useEffect(() => {
    if (chapterBar.current) {
      chapterBar.current.style.transform = `scaleX(${playedIn(chapter, timeRef.current).toFixed(4)})`;
    }
  }, [chapter]);

  // timeupdate fires about four times a second, too coarse for the playhead.
  useEffect(() => {
    if (!playing || loading || failed) return;
    let last = -1;
    let frame = requestAnimationFrame(function follow() {
      if (!document.hidden && pendingSeek.current === null) {
        const current = player.current!.currentTime;
        if (Math.abs(current - last) >= 0.03) {
          last = current;
          syncPlayhead(current);
        }
      }
      frame = requestAnimationFrame(follow);
    });
    return () => cancelAnimationFrame(frame);
  }, [playing, loading, failed]);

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
    const escape = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") void exit();
    };
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("keydown", escape);
      for (const el of locked) el.removeAttribute("inert");
      button.focus({ preventScroll: true });
      window.scrollTo({ top, behavior: "instant" });
    };
  }, [expanded]);

  async function exit() {
    if (document.fullscreenElement === stage.current) {
      try {
        await document.exitFullscreen();
      } catch {
        setExpanded(document.fullscreenElement === stage.current);
      }
    } else setExpanded(false);
  }

  async function toggleSize() {
    if (expanded || document.fullscreenElement === stage.current) return exit();
    try {
      await stage.current!.requestFullscreen();
    } catch {
      setExpanded(true);
    }
  }

  function seek(seconds: number) {
    const video = player.current!;
    pause();
    syncPlayhead(seconds);
    setLoading(true);
    const canSeek = video.seekable.length && video.seekable.end(0) > 0;
    if (pendingSeek.current !== null || failed || (source === "stream" && !canSeek)) {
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
    if (failed) seek(timeRef.current);
    togglePlayback();
  }

  function scrub(event: KeyboardEvent) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const current = timeRef.current;
    const ch = chapterRef.current;
    const back = Math.max(0, current - 1);
    const forward = Math.min(duration, current + 1);
    const target = {
      ArrowLeft: back,
      ArrowDown: back,
      ArrowRight: forward,
      ArrowUp: forward,
      PageDown: chapters[ch - 1]?.[0] ?? 0,
      PageUp: chapters[ch + 1]?.[0] ?? duration,
    }[event.key];
    if (target === undefined && event.key !== " ") return;
    event.preventDefault();
    if (target === undefined) toggle();
    // Seeking to the end twice would loop the film back to the start.
    else if (target !== current) seek(target);
  }

  preload(topDrawer.src, { as: "image", fetchPriority: "high" });

  const end = (i: number) => chapters[i + 1]?.[0] ?? duration;

  return (
    <section id="demo" ref={stage} className="ridu-player" aria-label="Ridu Station iPhone walkthrough"
      data-expanded={expanded}>
      <div className="stage-bar">
        <button onClick={toggle}>{failed ? "Retry" : playing ? "Pause" : "Play"}</button>
        <span ref={timeLabel} className="font-mono text-xs tabular-nums">{timestamp(0)}</span>
        <div className="ridu-scrubber">
          <div aria-hidden>
            {chapters.map(([start], i) => (
              <i key={start} style={{ flexGrow: end(i) - start }}>
                <span ref={(el) => { segmentBars.current[i] = el; }} style={{ transform: "scaleX(0)" }} />
              </i>
            ))}
          </div>
          <input ref={slider} type="range" min="0" max={duration} step="0.1" defaultValue={0} aria-label="Walkthrough position"
            aria-valuetext={`${timestamp(0)}, ${chapters[0][1]}`} onKeyDown={scrub}
            onChange={event => seek(event.target.valueAsNumber)} />
        </div>
        <span className="font-mono text-xs">{timestamp(duration)}</span>
        <button ref={expand} aria-expanded={expanded} onClick={toggleSize}>{expanded ? "Exit fullscreen" : "Expand ↗"}</button>
      </div>
      <div className="ridu-theater">
        <div className="ridu-phone" aria-busy={loading && !failed}>
          <button onClick={toggle} aria-label={failed ? "Retry walkthrough" : playing ? "Pause walkthrough" : "Play walkthrough"}>
            <video ref={attachPlayer} width={topDrawer.width} height={topDrawer.height} muted loop playsInline preload="metadata" poster={topDrawer.src}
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
              {chapter === i && <i ref={chapterBar} aria-hidden style={{ transform: "scaleX(0)" }} />}
            </button>
          )}
        </div>
      </div>
      <p className="stage-note">iPhone walkthrough. Pick a chapter to jump and pause.</p>
    </section>
  );
}
