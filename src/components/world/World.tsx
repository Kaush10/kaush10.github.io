"use client";

import { useEffect, useRef, useState } from "react";
import { ROOMS } from "@/components/rooms";
import games from "@/content/games.json";
import { sleeve, useMusic } from "./music";
import type { Courtyard } from "./scene";

const stops = ["Overview", "Turntable", "Games", "Work Desk"] as const;
export type Station = (typeof stops)[number];
type Project = { slug: string; title: string; year: string };
const icons = [
  "M3 11 12 4l9 7M5 10v10h14V10M10 20v-6h4v6",
  "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M14 12a2 2 0 1 1-4 0 2 2 0 0 1 4 0M6 12a6 6 0 0 1 6-6",
  "M8 6h8q4 0 5 10c.4 4-2 5-6 0H9c-4 5-6.4 4-6 0Q4 6 8 6M6 11h4M8 9v4M15 12h.1M17 10h.1",
  "M12 7Q7 4 3 5v14q4-1 9 1 5-2 9-1V5q-4-1-9 2v13",
];

export function World({ projects }: { projects: Project[] }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const railRef = useRef<HTMLElement>(null);
  const railButtons = useRef<(HTMLButtonElement | null)[]>([]);
  const [scene, setScene] = useState<Courtyard>();
  const [fallback, setFallback] = useState(false);
  const [station, setStation] = useState<Station>("Overview");
  const [failedArtUrl, setFailedArtUrl] = useState<string | null>(null);
  const music = useMusic();
  const artSrc = music.art !== sleeve && failedArtUrl === music.art ? sleeve : music.art;

  useEffect(() => {
    if (fallback) return;
    let mounted = true;
    let view: Courtyard | undefined;
    const controller = new AbortController();
    function fail() {
      controller.abort();
      view?.dispose();
      view = undefined;
      if (mounted) {
        setScene(undefined);
        setFallback(true);
      }
    }
    const element = canvas.current;
    if (!element) {
      fail();
      return () => {
        mounted = false;
        controller.abort();
      };
    }
    function onContextLost(event: Event) {
      if (event.cancelable) event.preventDefault();
      fail();
    }
    element.addEventListener("webglcontextlost", onContextLost);
    async function start(target: HTMLCanvasElement) {
      const context = target.getContext("webgl2", { alpha: false, antialias: true });
      if (!context) return fail();
      const { mount } = await import("./scene");
      if (!mounted || controller.signal.aborted) return;
      view = await mount(target, context, setStation, controller.signal);
      if (mounted && !controller.signal.aborted) setScene(view);
      else {
        view.dispose();
        view = undefined;
      }
    }
    start(element).catch(() => {
      if (!controller.signal.aborted) fail();
    });
    return () => {
      mounted = false;
      controller.abort();
      element.removeEventListener("webglcontextlost", onContextLost);
      view?.dispose();
      view = undefined;
    };
  }, [fallback]);

  useEffect(() => {
    scene?.focus(station);
  }, [scene, station]);
  useEffect(() => {
    scene?.artwork(artSrc);
  }, [scene, artSrc]);
  useEffect(() => {
    function isEditableTarget(target: EventTarget | null) {
      if (!(target instanceof HTMLElement)) return false;
      if (target.isContentEditable) return true;
      const tag = target.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
      const contentEditable = target.getAttribute("contenteditable");
      return contentEditable === "" || contentEditable === "true" || contentEditable === "plaintext-only";
    }
    function canNavigateWithArrows(target: EventTarget | null) {
      const owner =
        target instanceof Node && target !== document && target !== document.documentElement && target !== document.body
          ? target
          : document.activeElement;
      if (!owner || owner === document.body || owner === document.documentElement) return true;
      if (owner === canvas.current) return true;
      if (railRef.current?.contains(owner)) return true;
      return false;
    }
    function navigate(event: KeyboardEvent) {
      if (event.defaultPrevented || event.isComposing) return;
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (isEditableTarget(event.target)) return;
      if (event.key === "Escape") {
        if (station !== "Overview") {
          event.preventDefault();
          setStation("Overview");
        }
        return;
      }
      if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
        if (!canNavigateWithArrows(event.target)) return;
        event.preventDefault();
        const delta = event.key === "ArrowRight" ? 1 : -1;
        const next = (stops.indexOf(station) + delta + stops.length) % stops.length;
        setStation(stops[next]);
        railButtons.current[next]?.focus();
      }
    }
    window.addEventListener("keydown", navigate);
    return () => window.removeEventListener("keydown", navigate);
  }, [station]);

  const cards = {
    Turntable: (
      <>
        <div className="track">
          {/* Spotify supplies remote, rotating image URLs on a static export. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={artSrc}
            alt=""
            width="80"
            height="80"
            onError={() => {
              if (artSrc !== sleeve) setFailedArtUrl(music.art);
            }}
          />
          <div>
            <small>{music.status}</small>
            <h3>{music.title}</h3>
            <p>{music.artist}</p>
            {music.album && <p>{music.album}</p>}
          </div>
        </div>
        {music.url && (
          <a className="row" href={music.url} target="_blank" rel="noreferrer">
            Open in Spotify <span>↗</span>
          </a>
        )}
      </>
    ),
    Games: games.map((game, index) => (
      <div className="game" key={index}>
        <b style={{ color: game.ink }}>{game.mark}</b>
        <div>
          {game.title ? (
            <>
              <small>
                {game.status} · {game.platform}
              </small>
              <h3>{game.title}</h3>
              <p>{game.note}</p>
            </>
          ) : (
            <p>Open slot</p>
          )}
        </div>
      </div>
    )),
    "Work Desk": (
      <div className="desk-links">
        {projects.map((project) => (
          <a key={project.slug} className="row" href={`/projects/${project.slug}/`}>
            {project.title} <span>{project.year} →</span>
          </a>
        ))}
        <a className="row" href="/about/">
          About &amp; timeline <span>→</span>
        </a>
      </div>
    ),
  };

  return (
    <main className={fallback ? "flat" : ""}>
      <canvas ref={canvas} aria-hidden hidden={fallback} />
      <header>
        <a href="/">← horizon</a>
        <nav aria-label="Rooms">
          {ROOMS.map(({ href, label }) => (
            <a key={href} href={href} aria-current={label === "world" ? "page" : undefined}>
              {label}
            </a>
          ))}
        </nav>
      </header>
      <section aria-live="polite">
        {station === "Overview" && <h1>Courtyard</h1>}
        {!scene && !fallback && <p>Opening the studio…</p>}
        {Object.entries(cards).map(
          ([name, card]) =>
            (station === name || (fallback && station === "Overview")) && (
              <article key={name}>
                <h2>
                  {name}
                  {station !== "Overview" && (
                    <button type="button" aria-label="Back to overview" onClick={() => setStation("Overview")}>
                      ×
                    </button>
                  )}
                </h2>
                {card}
              </article>
            ),
        )}
      </section>
      <nav ref={railRef} className="rail" aria-label="Stations">
        {stops.map((name, i) => (
          <button
            type="button"
            key={name}
            ref={(node) => {
              railButtons.current[i] = node;
            }}
            aria-pressed={station === name}
            onClick={() => setStation(name)}
          >
            <svg aria-hidden viewBox="0 0 24 24">
              <path d={icons[i]} />
            </svg>
            {name}
          </button>
        ))}
      </nav>
    </main>
  );
}
