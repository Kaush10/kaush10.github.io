"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type ReactNode } from "react";
import cover from "@/content/wirt-dash/cover.webp";

function Stage({ title, controls, children }: { title: string; controls: ReactNode; children: ReactNode }) {
  const stage = useRef<HTMLElement>(null);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    function change() {
      setExpanded(!!document.fullscreenElement);
    }
    document.addEventListener("fullscreenchange", change);
    return () => document.removeEventListener("fullscreenchange", change);
  }, []);

  async function toggleSize() {
    if (document.fullscreenElement) return document.exitFullscreen();
    if (expanded) return setExpanded(false);
    if (document.fullscreenEnabled && stage.current) {
      try {
        await stage.current.requestFullscreen();
        return;
      } catch { /* The host may deny native fullscreen. Fill its viewport instead. */ }
    }
    setExpanded(true);
  }

  return (
    <section data-expanded={expanded} ref={stage} id="demo" className="live-stage" aria-label={title}>
      <div className="stage-bar">
        <span className="mr-auto font-mono text-xs">{title}</span>
        {controls}
        <button onClick={toggleSize}>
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
          <div className="geometry" data-side={side} aria-label="Monitor layout">
            {screens.map(({ width, height }, i) => (
              <div key={width} style={{ aspectRatio: width / height, width: `${width / (side ? 4480 : 2560) * 100}%` }}>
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
        <iframe className="game" title="Play Wirt Dash" src="/wirt-dash/" onLoad={event => event.currentTarget.focus()} />
      ) : (
        <button className="game" onClick={() => setPlaying(true)}>
          <Image alt="" src={cover} unoptimized fill className="object-contain" />
          <span>Play here</span>
        </button>
      )}
      <p className="stage-note">Enter to select, arrows to move, Space to jump, Shift to dash. On a phone, turn sideways to play.</p>
    </Stage>
  );
}
