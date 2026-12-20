"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";

const scenes = [
  { name: "Chat", route: "S59" },
  { name: "Now", route: "now" },
  { name: "Work", route: "work" },
  { name: "Releases", route: "releases" },
  { name: "Mail", route: "mail" },
  { name: "Full Picture", route: "picture" },
  { name: "Agents", route: "people" },
];
const directory = scenes.length - 1;

function sceneIndex(path: string) {
  const route = /^\/apps\/company\/(?:S\d+\/)?(\w+)(?:\/|$)/i.exec(path)?.[1];
  if (!route) return -1;
  // Older bookmarks can refer to agents who predate this roster.
  if (/^S\d+$/i.test(route)) return Number(route.slice(1)) < 59 ? directory : 0;
  return scenes.findIndex(item => item.route === route);
}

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
  const [tour, setTour] = useState(false);
  const [paused, setPaused] = useState(false);

  function currentScene() {
    if (selection !== null) return selection;
    const query = expanded ? new URLSearchParams(window.location.search).get("scene") : null;
    const requested = scenes.findIndex(item => item.route === query);
    if (requested >= 0) return requested;
    return Math.max(0, sceneIndex(loaded.current?.startupPath ?? ""));
  }

  function post(message: object) {
    const iframe = frame.current;
    if (iframe && iframe.contentDocument === loaded.current?.doc)
      iframe.contentWindow?.postMessage(message, window.location.origin);
  }

  function show(index: number, playing = false) {
    setSelection(index);
    setTour(playing);
    post({ type: "portfolio-preview", path: "/apps/company/" + scenes[index].route, playing });
  }

  function playback(pause: boolean) {
    setPaused(pause);
    post({ type: "corp-playback", paused: pause });
    if (tour) show(scene);
  }

  const onLoad = useEffectEvent(() => {
    const doc = frame.current?.contentDocument;
    if (!doc) return;
    loaded.current = { doc, startupPath: startupPath(doc) };
    if (paused || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      setPaused(true);
      post({ type: "corp-playback", paused: true });
    }
    show(currentScene(), tour);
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
      const index = sceneIndex(event.data.path);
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
    const motion = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    function pause() {
      if (motion.matches) { setPaused(true); setTour(false); }
    }
    motion?.addEventListener("change", pause);
    return () => motion?.removeEventListener("change", pause);
  }, []);

  const advanceTour = useEffectEvent(() => {
    if (document.hidden) return;
    const next = scene === directory ? scenes.findIndex(item => item.route === "work") : (scene + 1) % directory;
    show(next, true);
  });

  useEffect(() => {
    if (!tour) return;
    const timer = window.setInterval(advanceTour, 9000);
    return () => window.clearInterval(timer);
  }, [tour]);

  return (
    <section id="demo" aria-label="Corp sample workspace" className={expanded ? "corp-stage expanded" : "corp-stage"}>
      <div className="stage-bar">
        <div role="group" aria-label="Workspace scene" className="scene-buttons">
          {scenes.slice(0, directory).map(({ name }, index) => (
            <button key={name} aria-pressed={scene === index} onClick={() => show(index)}>{name}</button>
          ))}
        </div>
        <button aria-pressed={scene === directory} onClick={() => show(directory)}>Agents</button>
        {!tour && <button onClick={() => { if (paused) playback(false); show(currentScene(), true); }}>Play tour</button>}
        <button onClick={() => playback(!paused)}>{paused ? "Play" : "Pause"}</button>
        {expanded
          ? <a href="/projects/corp/#demo">← Article</a>
          : <a href={`/projects/corp/demo/?scene=${scenes[scene].route}`}>Expand ↗</a>}
      </div>
      <div className="corp-viewport">
        <iframe
          title="Corp with fictional projects and agents"
          ref={frame}
          src="/company-demo/?preview=1#%2Fapps%2Fcompany%2FS59"
        />
      </div>
      {!expanded && <p className="stage-note">Sample workspace. Open a ticket or send a local reply. Reload to reset.</p>}
    </section>
  );
}
