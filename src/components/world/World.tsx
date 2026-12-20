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
  const [scene, setScene] = useState<Courtyard>();
  const [fallback, setFallback] = useState(false);
  const [station, setStation] = useState<Station>("Overview");
  const [failedArtUrl, setFailedArtUrl] = useState<string | null>(null);
  const music = useMusic();
  const artSrc = failedArtUrl === music.art ? sleeve : music.art;

  useEffect(() => {
    if (fallback) return;
    const element = canvas.current!;
    const controller = new AbortController();
    const { signal } = controller;
    function fail() {
      controller.abort();
      setScene(undefined);
      setFallback(true);
    }
    element.addEventListener("webglcontextlost", fail, { signal });
    async function start() {
      const context = element.getContext("webgl2", { alpha: false, antialias: true });
      if (!context) return fail();
      const { mount } = await import("./scene");
      if (signal.aborted) return;
      const view = await mount(element, context, setStation, signal);
      if (!signal.aborted) setScene(view);
    }
    start().catch(() => {
      if (!signal.aborted) fail();
    });
    return () => controller.abort();
  }, [fallback]);

  useEffect(() => {
    scene?.focus(station);
  }, [scene, station]);
  useEffect(() => {
    scene?.artwork(artSrc);
  }, [scene, artSrc]);

  function selectStation(index: number) {
    setStation(stops[index]);
    railRef.current?.querySelectorAll("button")[index].focus();
  }

  useEffect(() => {
    function navigate(event: KeyboardEvent) {
      if (event.defaultPrevented || event.isComposing) return;
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (event.key === "Escape" && station !== "Overview") {
        event.preventDefault();
        selectStation(0);
        return;
      }
      if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
      const target = document.activeElement;
      if (target !== document.body && !railRef.current?.contains(target)) return;
      event.preventDefault();
      const delta = event.key === "ArrowRight" ? 1 : -1;
      selectStation((stops.indexOf(station) + delta + stops.length) % stops.length);
    }
    window.addEventListener("keydown", navigate);
    return () => window.removeEventListener("keydown", navigate);
  }, [station]);

  const overview = station === "Overview";
  const directory = fallback && overview;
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
    Games: games.filter((game) => !directory || game.title).map((game) => (
      <div className="game" key={game.mark}>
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
    <main aria-label="Courtyard" className={fallback ? "flat" : undefined}>
      {!fallback && <canvas ref={canvas} aria-hidden />}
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
      <nav ref={railRef} className="rail" aria-label="Stations">
        {stops.map((name, i) => (
          <button
            type="button"
            key={name}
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
      <section className={directory ? "directory" : undefined} aria-live="polite">
        {overview && !scene && <h1>Courtyard</h1>}
        {!scene && !fallback && overview && <p>Opening the studio…</p>}
        {Object.entries(cards).map(
          ([name, card]) =>
            (station === name || directory) && (
              <article key={name}>
                <h2>
                  {name}
                  {!overview && (
                    <button type="button" aria-label={`Close ${name}`} onClick={() => selectStation(0)}>
                      ×
                    </button>
                  )}
                </h2>
                {card}
              </article>
            ),
        )}
      </section>
    </main>
  );
}
