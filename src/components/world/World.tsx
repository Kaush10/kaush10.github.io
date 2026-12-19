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
  const [scene, setScene] = useState<Courtyard>();
  const [fallback, setFallback] = useState(false);
  const [station, setStation] = useState<Station>("Overview");
  const music = useMusic();

  useEffect(() => {
    if (fallback) return;
    const element = canvas.current!;
    let mounted = true;
    let view: Courtyard | undefined;
    function fail() {
      if (mounted) {
        setScene(undefined);
        setFallback(true);
      }
    }
    element.addEventListener("webglcontextlost", fail);
    async function start() {
      const context = element.getContext("webgl2", { alpha: false, antialias: true });
      if (!context) return fail();
      const { mount } = await import("./scene");
      if (!mounted) return;
      view = await mount(element, context, setStation);
      if (mounted) setScene(view);
      else view.dispose();
    }
    start().catch(fail);
    return () => {
      mounted = false;
      element.removeEventListener("webglcontextlost", fail);
      view?.dispose();
    };
  }, [fallback]);

  useEffect(() => {
    scene?.focus(station);
  }, [scene, station]);
  useEffect(() => {
    scene?.artwork(music.art);
  }, [scene, music.art]);
  useEffect(() => {
    function isEditableTarget(target: EventTarget | null) {
      if (!(target instanceof HTMLElement)) return false;
      if (target.isContentEditable) return true;
      const tag = target.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
      const contentEditable = target.getAttribute("contenteditable");
      return contentEditable === "" || contentEditable === "true" || contentEditable === "plaintext-only";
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
        event.preventDefault();
        const delta = event.key === "ArrowRight" ? 1 : -1;
        const next = (stops.indexOf(station) + delta + stops.length) % stops.length;
        setStation(stops[next]);
        document.querySelectorAll<HTMLButtonElement>(".rail button")[next]?.focus();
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
            src={music.art}
            alt=""
            width="80"
            height="80"
            onError={(e) => {
              if (e.currentTarget.getAttribute("src") !== sleeve) e.currentTarget.src = sleeve;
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
      <>
        {projects.map((project) => (
          <a key={project.slug} className="row" href={`/projects/${project.slug}/`}>
            {project.title} <span>{project.year} →</span>
          </a>
        ))}
        <a className="row" href="/about/">
          About &amp; timeline <span>→</span>
        </a>
      </>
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
      <nav className="rail" aria-label="Stations">
        {stops.map((name, i) => (
          <button type="button" key={name} aria-pressed={station === name} onClick={() => setStation(name)}>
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
