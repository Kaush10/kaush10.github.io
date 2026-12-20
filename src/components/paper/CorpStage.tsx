"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";

const scenes = [
  { name: "Now", route: "now" },
  { name: "Agents", route: "people" },
  { name: "Work", route: "work" },
  { name: "Releases", route: "releases" },
];

// The demo stores its local URL in the hash but reports only the pathname.
function startupPath(doc: Document) {
  try {
    return decodeURIComponent(doc.location.hash.slice(1)).split(/[?#]/, 1)[0];
  } catch {
    return "";
  }
}

export function CorpStage({ expanded = false }: { expanded?: boolean }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const loaded = useRef<{ doc: Document; startupPath: string } | null>(null);
  const [selection, setSelection] = useState<number | null>(null);
  const scene = selection ?? 0;
  const [playing, setPlaying] = useState(false);

  function currentScene() {
    if (selection !== null || !expanded) return scene;
    const route = new URLSearchParams(window.location.search).get("scene");
    return Math.max(0, scenes.findIndex(item => item.route === route));
  }

  function show(index: number, play: boolean) {
    setSelection(index);
    setPlaying(play);
    const iframe = frame.current;
    if (!iframe || iframe.contentDocument !== loaded.current?.doc) return;
    iframe.contentWindow?.postMessage({
      type: "portfolio-preview",
      path: "/apps/company/" + scenes[index].route,
      playing: play,
    }, window.location.origin);
  }

  const onLoad = useEffectEvent(() => {
    const doc = frame.current?.contentDocument;
    if (!doc) return;
    loaded.current = { doc, startupPath: startupPath(doc) };
    show(currentScene(), playing);
  });

  useEffect(() => {
    const iframe = frame.current;
    if (!iframe) return;
    function sync(event: MessageEvent) {
      if (event.origin !== window.location.origin || !iframe?.contentWindow || event.source !== iframe.contentWindow) return;
      // A reload keeps the same window but replaces the document.
      const ready = loaded.current;
      if (!ready || iframe.contentDocument !== ready.doc) return;
      if (event.data?.type !== "corp-route" || typeof event.data.path !== "string") return;
      const route = /^\/apps\/company\/(\w+)(?:\/|$)/.exec(event.data.path)?.[1];
      if (!route) return;
      const index = /^S\d+$/.test(route) ? 1 : scenes.findIndex(item => item.route === route);
      if (index < 0) return;
      // The startup route can still be queued at load. Any new route ends startup.
      if (ready.startupPath === event.data.path) return;
      ready.startupPath = "";
      setSelection(index);
    }
    // The static page's iframe can finish loading before hydration.
    const doc = iframe.contentDocument;
    if (doc?.readyState === "complete" && doc.URL !== "about:blank") onLoad();
    iframe.addEventListener("load", onLoad);
    window.addEventListener("message", sync);
    return () => {
      iframe.removeEventListener("load", onLoad);
      window.removeEventListener("message", sync);
    };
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
        <button onClick={() => show(currentScene(), !playing)}>{playing ? "Pause" : "Play tour"}</button>
        {expanded
          ? <a href="/projects/corp/#demo">← Article</a>
          : <a href={`/projects/corp/demo/?scene=${scenes[scene].route}`}>Expand ↗</a>}
      </div>
      <iframe
        title="Corp with fictional projects and agents"
        ref={frame}
        src="/company-demo/?preview=1#%2Fapps%2Fcompany%2Fnow"
      />
      {!expanded && <p className="stage-note">Sample workspace. Open a ticket or send a local reply. Reload to reset.</p>}
    </section>
  );
}
