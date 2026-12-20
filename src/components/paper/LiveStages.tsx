"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import cover from "@/content/wirt-dash/cover.webp";

function lockBackground(container: HTMLElement) {
  const { style } = document.body;
  const { overflowX, overflowY } = style;
  style.overflow = "hidden";

  // Only undo inert flags we added to siblings along the path to the stage.
  const locked: HTMLElement[] = [];
  for (let node = container; node !== document.body && node.parentElement; node = node.parentElement) {
    for (const sibling of node.parentElement.children) {
      if (sibling instanceof HTMLElement && sibling !== node && !sibling.inert) {
        sibling.inert = true;
        locked.push(sibling);
      }
    }
  }
  return () => {
    style.overflowX = overflowX;
    style.overflowY = overflowY;
    for (const sibling of locked) sibling.inert = false;
  };
}

function wrapTab(container: HTMLElement, event: KeyboardEvent) {
  // Controls can be disabled or replaced while the demo runs.
  const items = Array.from(container.querySelectorAll<HTMLElement>("button:enabled, select:enabled, iframe"))
    .filter(item => item.tabIndex >= 0 && item.getClientRects().length);
  const first = items[0];
  const last = items.at(-1);
  const active = document.activeElement;
  if (!container.contains(active) || active === (event.shiftKey ? first : last)) {
    event.preventDefault();
    (event.shiftKey ? last : first)?.focus();
  }
}

function Stage({ title, controls, children }: { title: string; controls: ReactNode; children: ReactNode }) {
  const stage = useRef<HTMLElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const scroll = useRef<ScrollToOptions | null>(null);
  const pending = useRef(false);
  const [mode, setMode] = useState<"inline" | "native" | "fallback">("inline");
  const expanded = mode !== "inline";

  const syncFullscreen = useCallback(() => {
    const owner = document.fullscreenElement;
    if (owner) setMode(owner === stage.current ? "native" : "inline");
    else setMode(current => current === "native" ? "inline" : current);
  }, []);

  useEffect(() => {
    document.addEventListener("fullscreenchange", syncFullscreen);
    return () => document.removeEventListener("fullscreenchange", syncFullscreen);
  }, [syncFullscreen]);

  const toggleSize = useCallback(async () => {
    const container = stage.current;
    const owner = document.fullscreenElement;
    if (!container || pending.current || (owner && owner !== container)) return;
    if (!owner && expanded) return setMode("inline");
    if (!owner) scroll.current = { left: window.scrollX, top: window.scrollY, behavior: "instant" };
    if (!owner && !document.fullscreenEnabled) return setMode("fallback");

    pending.current = true;
    try {
      if (owner) await document.exitFullscreen();
      else await container.requestFullscreen();
    } catch {
      // Fall back on denied entry. A failed exit must leave the owner able to retry.
      if (!owner && !document.fullscreenElement) setMode("fallback");
    } finally {
      pending.current = false;
      syncFullscreen();
    }
  }, [expanded, syncFullscreen]);

  useEffect(() => {
    const container = stage.current;
    const button = trigger.current;
    if (mode === "inline" || !container || !button) return;

    const unlock = mode === "fallback" ? lockBackground(container) : undefined;
    button.focus({ preventScroll: true });
    const listeners = new AbortController();
    const options = { capture: true, signal: listeners.signal };

    const keydown = (event: KeyboardEvent) => {
      if (document.fullscreenElement && document.fullscreenElement !== container) return;
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        void toggleSize();
      } else if (event.key === "Tab") {
        wrapTab(container, event);
      }
    };

    // Keyboard events in the same-origin game don't bubble to its parent.
    const listenToGame = () => {
      container.querySelector("iframe")?.contentDocument?.addEventListener("keydown", keydown, options);
    };
    document.addEventListener("keydown", keydown, options);
    container.addEventListener("load", listenToGame, options);
    listenToGame();
    return () => {
      listeners.abort();
      unlock?.();
      if (!document.fullscreenElement && button.isConnected) {
        button.focus({ preventScroll: true });
        // Putting the fixed stage back into the article can shift the scroll anchor.
        if (scroll.current) window.scrollTo(scroll.current);
      }
      scroll.current = null;
    };
  }, [mode, toggleSize]);

  return (
    <section data-expanded={expanded} ref={stage} id="demo" className="live-stage" aria-label={title}>
      <div className="stage-bar">
        <span className="mr-auto font-mono text-xs">{title}</span>
        {controls}
        <button ref={trigger} onClick={toggleSize} aria-expanded={expanded}>
          {expanded ? "Exit fullscreen" : "Expand ↗"}
        </button>
      </div>
      {children}
    </section>
  );
}

const presets = [
  { name: "Balanced", fps: 60, rates: [48, 24], audio: "Opus" },
  { name: "Competitive 120Hz", fps: 120, rates: [64, 32], audio: "Raw PCM" },
  { name: "Maximum 99M", fps: 120, rates: [99, 48], audio: "Raw PCM" },
];
const screens = [
  { width: 2560, height: 1440 },
  { width: 1920, height: 1080 },
];
const states = {
  ready: ["Ready", "Ayn Thor is ready", "Start Dual-Screen"],
  connecting: ["Connecting", "Opening both streams", "Connecting…"],
  docked: ["Docked", "Live Dual-Display", "Stop & undock"],
  teardown: ["Teardown", "Restoring displays", "Restoring…"],
};

export function DockStage() {
  const [state, setState] = useState<keyof typeof states>("ready");
  const [dark, setDark] = useState(false);
  const [quality, setQuality] = useState(2);
  const [side, setSide] = useState(false);
  const layoutWidth = screens[0].width + (side ? screens[1].width : 0);
  const preset = presets[quality];
  const [status, heading, action] = states[state];

  useEffect(() => {
    if (state === "connecting" || state === "teardown") {
      const timer = setTimeout(() => setState(state === "connecting" ? "docked" : "ready"), 1500);
      return () => clearTimeout(timer);
    }
  }, [state]);

  return (
    <Stage title="ThorDDD / Simulation" controls={
      <button onClick={() => setDark(!dark)}>{dark ? "Light" : "Dark"}</button>
    }>
      <div className="dock" data-dark={dark} data-state={state}>
        <div className="dock-panel">
          <div className="geometry" data-side={side} aria-label="Monitor layout" style={{ height: "auto", aspectRatio: "1" }}>
            {screens.map(({ width, height }, i) => (
              <div key={width} style={{ aspectRatio: width / height, width: `${width / layoutWidth * 100}%` }}>
                <small>0{i + 1} / {i ? "Bottom" : "Top"}</small>
                <strong>{width} × {height}</strong>
                <span>{preset.fps} Hz · {preset.rates[i]} Mbps</span>
              </div>
            ))}
          </div>
          <div className="dock-info">
            <div role="status">
              <small>● {status}</small>
              <h2>{heading}</h2>
            </div>
            <p>USB 3.2 · {preset.audio} · Controller</p>
            <label>Quality preset
              <select disabled={state !== "ready"} value={quality} onChange={event => setQuality(Number(event.target.value))}>
                {presets.map(({ name }, i) => <option key={name} value={i}>{name}</option>)}
              </select>
            </label>
            <label>Second monitor
              <select disabled={state !== "ready"} value={side ? "right" : "below"} onChange={event => setSide(event.target.value === "right")}>
                <option value="below">Below · 0, 1440</option>
                <option value="right">Right · 2560, 0</option>
              </select>
            </label>
            <button disabled={state !== "ready" && state !== "docked"} onClick={() => setState(state === "ready" ? "connecting" : "teardown")}>
              {action}
            </button>
          </div>
        </div>
      </div>
      <p className="stage-note">Sample displays. This demo has no access to your devices.</p>
    </Stage>
  );
}

export function GameStage() {
  const [playing, setPlaying] = useState(false);
  return (
    <Stage title="Wirt Dash" controls={playing && <button onClick={() => setPlaying(false)}>Close game</button>}>
      {playing ? (
        <iframe className="game" title="Play Wirt Dash" src="/wirt-dash/" allowFullScreen onLoad={event => event.currentTarget.focus()} />
      ) : (
        <button className="game" onClick={() => setPlaying(true)}>
          <Image alt="" src={cover} unoptimized fill className="object-contain" />
          <span>Play here</span>
        </button>
      )}
      <p className="stage-note">Enter to select, arrows to move, Space to jump, Shift to dash. On a phone, tap Full screen and turn sideways.</p>
    </Stage>
  );
}
