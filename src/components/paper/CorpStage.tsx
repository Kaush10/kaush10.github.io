"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { preload } from "react-dom";
import { Arrow } from "@/components/Arrow";
import Image from "next/image";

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

const POSTER_SRCSET = "/stages/corp-1000.webp 1000w, /stages/corp.webp 2000w";
const POSTER_SIZES = "(min-width: 768px) 720px, 92vw";

function WorkspacePoster() {
  preload("/stages/corp.webp", {
    as: "image",
    imageSrcSet: POSTER_SRCSET,
    imageSizes: POSTER_SIZES,
    fetchPriority: "high",
  });
  return (
    <a
      id="demo"
      href="/work/corp/demo/"
      className="group block overflow-hidden rounded-xl bg-[#0a0b0c] text-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink"
    >
      <picture>
        <source srcSet={POSTER_SRCSET} sizes={POSTER_SIZES} />
        <Image
          src="/stages/corp.webp"
          alt=""
          unoptimized
          loading="eager"
          decoding="async"
          fetchPriority="high"
          width={2000}
          height={1700}
          className="mx-auto h-auto w-full max-w-[720px] motion-safe:transition-transform motion-safe:duration-500 group-hover:scale-[1.025]"
        />
      </picture>
      <span className="flex items-center justify-between gap-3 border-t border-white/15 px-4 py-4 sm:px-7 sm:py-5">
        <span aria-hidden className="flex items-center gap-2.5 font-mono text-[10px] tracking-[.12em] text-white/70 uppercase">
          <span className="size-1.5 rounded-full bg-[#8aaff8] shadow-[0_0_10px_#8aaff8]" />
          <span className="hidden sm:inline">Interactive demo</span><span className="sm:hidden">Demo</span>
        </span>
        <span className="rounded-full bg-paper px-4 py-3 text-[13px] font-medium tracking-tight text-ink transition-colors group-hover:bg-white sm:px-6 sm:text-[15px]">
          Open Corp Workspace ↗
        </span>
      </span>
    </a>
  );
}

export function CorpStage({ expanded = false }: { expanded?: boolean }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const loaded = useRef<{ doc: Document; startupPath: string } | null>(null);
  const [selection, setSelection] = useState<number | null>(null);
  const scene = selection ?? 0;
  const [tour, setTour] = useState(false);
  const [paused, setPaused] = useState<boolean | null>(null);
  const playbackButton = useRef<HTMLButtonElement>(null);

  function currentScene() {
    if (selection !== null) return selection;
    const query = new URLSearchParams(window.location.search).get("scene");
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
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const pause = paused ?? (!tour && reduced);
    setPaused(pause);
    if (pause || reduced) post({ type: "corp-playback", paused: pause });
    show(currentScene(), tour);
  });

  useEffect(() => {
    const iframe = frame.current;
    if (!iframe) return;
    let input: AbortController | undefined;
    const stopTour = () => setTour(false);
    function connect() {
      input?.abort();
      input = new AbortController();
      const doc = iframe?.contentDocument;
      doc?.addEventListener("pointerdown", stopTour, { signal: input.signal, capture: true });
      doc?.addEventListener("keydown", stopTour, { signal: input.signal, capture: true });
      onLoad();
    }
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
    if (doc?.readyState === "complete" && doc.URL !== "about:blank") connect();
    iframe.addEventListener("load", connect);
    window.addEventListener("pagehide", stopTour);
    window.addEventListener("message", sync);
    return () => {
      input?.abort();
      iframe.removeEventListener("load", connect);
      window.removeEventListener("pagehide", stopTour);
      window.removeEventListener("message", sync);
    };
  }, []);

  useEffect(() => {
    if (!expanded) return;
    const motion = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    function pause() {
      if (motion.matches) { setPaused(true); setTour(false); }
    }
    motion?.addEventListener("change", pause);
    return () => motion?.removeEventListener("change", pause);
  }, [expanded]);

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

  if (!expanded) return <WorkspacePoster />;
  return (
    <section id="demo" aria-label="Corp sample workspace" className="corp-stage expanded">
      <div className="stage-bar">
        <div role="group" aria-label="Workspace scene" className="scene-buttons">
          {scenes.slice(0, directory).map(({ name }, index) => (
            <button key={name} aria-pressed={scene === index} onClick={() => show(index)}>{name}</button>
          ))}
        </div>
        <button aria-pressed={scene === directory} onClick={() => show(directory)}>Agents</button>
        {!tour && <button onClick={() => {
          playbackButton.current?.focus();
          if (paused) playback(false);
          show(currentScene(), true);
        }}>Play tour</button>}
        <button ref={playbackButton} onClick={() => playback(!paused)}>{paused ? "Play" : "Pause"}</button>
        <a href="/work/corp/#demo"><Arrow direction="left" /> Article</a>
      </div>
      <div className="corp-viewport">
        <iframe
          title="Corp with fictional projects and agents"
          ref={frame}
          src="/company-demo/?preview=1#%2Fapps%2Fcompany%2FS59"
        />
      </div>
    </section>
  );
}
