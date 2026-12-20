"use client";

import { useEffect, useRef, useState } from "react";

const scenes = [
  { name: "Now", route: "now" },
  { name: "Agents", route: "people" },
  { name: "Work", route: "work" },
  { name: "Releases", route: "releases" },
];

export function CorpStage({ expanded = false }: { expanded?: boolean }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [scene, setScene] = useState(0);
  const [playing, setPlaying] = useState(false);

  function show(index: number, play: boolean) {
    setScene(index);
    setPlaying(play);
    frame.current?.contentWindow?.postMessage({
      type: "portfolio-preview",
      path: "/apps/company/" + scenes[index].route,
      playing: play,
    }, window.location.origin);
  }

  useEffect(() => {
    function sync(event: MessageEvent) {
      if (event.origin !== window.location.origin || event.source !== frame.current?.contentWindow || event.data?.type !== "corp-route") return;
      const route = event.data.path.split("/")[3];
      const index = scenes.findIndex(item => item.route === route);
      if (index >= 0) setScene(index);
      else if (/^S\d+$/.test(route)) setScene(1);
    }
    window.addEventListener("message", sync);
    return () => window.removeEventListener("message", sync);
  }, []);

  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) show((scene + 1) % scenes.length, true);
    }, 9000);
    return () => window.clearInterval(timer);
  }, [scene, playing]);

  return (
    <section id="demo" aria-label="Corp sample workspace" className={expanded ? "corp-stage expanded" : "corp-stage"}>
      <div className="stage-bar">
        <div role="group" aria-label="Workspace scene" className="scene-buttons">
          {scenes.map(({ name }, index) => (
            <button key={name} aria-pressed={scene === index} onClick={() => show(index, false)}>{name}</button>
          ))}
        </div>
        <button onClick={() => show(scene, !playing)}>{playing ? "Pause" : "Play tour"}</button>
        {expanded
          ? <a href="/projects/corp/#demo">← Article</a>
          : <a href={`/projects/corp/demo/?scene=${scenes[scene].route}`}>Expand ↗</a>}
      </div>
      <iframe
        title="Corp with fictional projects and agents"
        ref={frame}
        src="/company-demo/?preview=1#%2Fapps%2Fcompany%2Fnow"
        onLoad={() => {
          const route = expanded && new URLSearchParams(window.location.search).get("scene");
          const first = scenes.findIndex(item => item.route === route);
          show(first < 0 ? scene : first, playing);
        }}
      />
      {!expanded && <p className="stage-note">Sample workspace. Open a ticket or send a local reply. Reload to reset.</p>}
    </section>
  );
}
