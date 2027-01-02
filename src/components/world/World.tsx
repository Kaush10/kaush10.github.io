"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { Arrow } from "@/components/Arrow";
import { useShown } from "@/components/useShown";
import type { GameThemes } from "./artifacts/game-themes";
import type { Disc, Entry, Game } from "./catalog";
import { bundledGames, clipsOf, hasFeed, hasSiteApi, previewDiscs, restingDeck, sleeve } from "./defaults";
import { Action, GameList, Label, NowPlaying, Playlists, Specs, type Music } from "./labels";
import { MOODS, moodLabel, recallMood, rememberMood, type Mood } from "./mood";
import type { Deck } from "./music";
import { STOPS, hud, page, stopFromHash, stopLabel, type ArtifactId, type StopId } from "./plaques";
import type { Cover } from "./shots";
import type { Stage } from "./stage";

// The address bar owns the current stop. `replaceState` is silent, so `go` announces it.
function subscribeToHash(changed: () => void) {
  window.addEventListener("hashchange", changed);
  return () => window.removeEventListener("hashchange", changed);
}

function go(stop: StopId) {
  history.replaceState(null, "", stop === "overview" ? location.pathname + location.search : `#${stop}`);
  window.dispatchEvent(new HashChangeEvent("hashchange"));
}

/** The saved mood is read once, after the server's first mood has hydrated. */
const subscribeToNothing = () => () => {};

const neighbour = (stop: StopId, by: number) => STOPS[(STOPS.indexOf(stop) + by + STOPS.length) % STOPS.length];

function focusRail(rail: HTMLElement, stop: StopId) {
  const button = rail.querySelectorAll<HTMLElement>("li button")[STOPS.indexOf(stop)];
  // Small screens hide the row of names. The rail itself then takes focus, so typing still works.
  (button.offsetParent ? button : rail).focus();
}

type Rect = Pick<DOMRect, "left" | "top" | "right" | "bottom" | "width" | "height">;

/** How much of the canvas the interface hides. A plaque in the right half takes width, a sheet takes height. */
export function coverFor(view: Rect, header: Rect, rail: Rect, card: Rect): Cover {
  const open = card.height > 0;
  const beside = card.left >= view.left + view.width / 2;
  return {
    top: header.bottom - view.top,
    right: open && beside ? view.right - card.left : 0,
    bottom: view.bottom - (open && !beside ? Math.min(card.top, rail.top) : rail.top),
  };
}

const WHEEL_THRESHOLD = 40;
const WHEEL_COOLDOWN_MS = 700;
const WHEEL_REST_MS = 160;

/** One step per gesture. A flick keeps sending momentum, so the next step also needs a pause. */
export function wheelSteps() {
  let total = 0;
  let spent = false;
  let last = -Infinity;
  let ready = -Infinity;
  return (delta: number, time: number) => {
    if (time - last > WHEEL_REST_MS || delta * total < 0) total = 0;
    if (time - last > WHEEL_REST_MS) spent = false;
    last = time;
    if (spent || time < ready) return 0;
    total += delta;
    if (Math.abs(total) < WHEEL_THRESHOLD) return 0;
    spent = true;
    ready = time + WHEEL_COOLDOWN_MS;
    return Math.sign(total);
  };
}

const isEditable = (element: HTMLElement) =>
  element.isContentEditable || element.matches("input, textarea, select");

/**
 * Tab and the function keys stay with the browser, and Enter and Space with a focused control.
 * The button of the current stop has nothing left to do, so there they are typed.
 */
const browserKeeps = (element: HTMLElement, code: string) =>
  /^(Tab|F\d+)$/.test(code) ||
  (/^(Enter|NumpadEnter|Space)$/.test(code) && element.matches("a[href], button:not([aria-current])"));

const STEPS: Partial<Record<string, number>> = { ArrowLeft: -1, ArrowRight: 1, "[": -1, "]": 1 };

/** The stop a key asks for. The keyboard has digits and brackets of its own, so there they are typed. */
function stopForKey(key: string, stop: StopId) {
  if (key === "Escape") return "overview";
  if (key.length === 1 && stop === "keyboard") return undefined;
  const by = STEPS[key];
  if (by) return neighbour(stop, by);
  return /^[1-9]$/.test(key) ? STOPS[Number(key)] : undefined;
}

type KeyPress = Pick<
  KeyboardEvent,
  "key" | "code" | "repeat" | "shiftKey" | "altKey" | "ctrlKey" | "metaKey" | "isComposing" | "defaultPrevented"
>;

/** Where a key press goes: to another stop, to the artifact as typing, or null for the browser. */
export function routeKey(event: KeyPress, target: HTMLElement, stop: StopId): StopId | "type" | null {
  if (event.defaultPrevented || event.isComposing) return null;
  if (event.altKey || event.ctrlKey || event.metaKey) return null;
  if (isEditable(target)) return null;
  const next = stopForKey(event.key, stop);
  if (next) {
    // Shift with an arrow extends a selection. With a character it is how some layouts reach a digit.
    const selecting = event.shiftKey && event.key.length > 1;
    return selecting || event.repeat || next === stop ? null : next;
  }
  return browserKeeps(target, event.code) ? null : "type";
}

type Content = { entries: Entry[]; games: Game[]; discs: Disc[]; music: Music };

/** Open a link that was pressed on the monitor. */
function visit(href: string) {
  if (href.startsWith("/")) location.assign(href);
  else window.open(href, "_blank", "noopener,noreferrer");
}

function MoodSwitch({ mood, onPick }: { mood: Mood; onPick(mood: Mood): void }) {
  return (
    <div className="mood" role="group" aria-label="Light">
      {MOODS.map((each) => (
        <button key={each} type="button" aria-pressed={each === mood} onClick={() => onPick(each)}>
          {moodLabel[each]}
        </button>
      ))}
    </div>
  );
}

/** Every label on one page, for a browser that cannot draw the room. */
function Directory({ entries, games, discs, music }: Content) {
  const stations: Record<ArtifactId, React.ReactNode> = {
    projects: (
      <ul className="index">
        {entries.map(({ slug, title, summary, href }) => (
          <li key={slug}>
            <Action href={href}>{title}</Action>
            <p>{summary}</p>
          </li>
        ))}
      </ul>
    ),
    keyboard: null,
    rig: <Specs />,
    music: (
      <>
        <NowPlaying {...music} />
        <Playlists discs={discs} />
      </>
    ),
    games: <GameList games={games} />,
  };
  return (
    <main className="directory">
      <h1>{page.fallbackHeading}</h1>
      <p className="note">{page.fallbackNote}</p>
      {STOPS.filter((id) => id !== "overview").map((id) => (
        <article key={id} id={id}>
          <Label id={id}>{stations[id]}</Label>
        </article>
      ))}
    </main>
  );
}

/** Whether a strip can move sideways under the pointer. It then keeps the wheel and the swipe. */
const slides = (target: EventTarget) => {
  const strip = (target as Element).closest(".strip");
  return strip !== null && strip.scrollWidth > strip.clientWidth;
};

function Studio({ entries, games, discs, music, onFail }: Content & { onFail: (lost?: HTMLCanvasElement) => void }) {
  const view = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const header = useRef<HTMLDivElement>(null);
  const rail = useRef<HTMLElement>(null);
  const card = useRef<HTMLElement>(null);
  const chip = useRef<HTMLParagraphElement>(null);
  const pointer = useRef<{ x: number; y: number } | null>(null);
  const swipe = useRef<{ id: number; x: number; y: number } | null>(null);
  const [turnWheel] = useState(wheelSteps);
  const gamesRef = useRef(games);
  useEffect(() => {
    gamesRef.current = games;
  }, [games]);
  const [themes, setThemes] = useState<GameThemes>();
  const [stage, setStage] = useState<Stage>();
  const [Plaque, setPlaque] = useState<typeof import("./PlaquePanel").default>();
  const [hovered, setHovered] = useState<ArtifactId | null>(null);
  const [toured, setToured] = useState(false);
  const [project, setProject] = useState(0);
  const [pickedDisc, setPickedDisc] = useState<string | null>(null);
  const [loadedDisc, setLoadedDisc] = useState<string | null>(null);
  const [library, setLibrary] = useState(false);
  const stop = useSyncExternalStore(subscribeToHash, () => stopFromHash(location.hash), () => "overview" as const);
  const at = STOPS.indexOf(stop);
  const saved = useSyncExternalStore(subscribeToNothing, recallMood, () => MOODS[0]);
  const [picked, setPicked] = useState<Mood | null>(null);
  const mood = picked ?? saved;
  if (stop !== "overview" && !toured) setToured(true);
  const pickDisc = useCallback((id: string) => setPickedDisc((now) => (now === id ? null : id)), []);

  useEffect(() => {
    if (stop === "overview" || Plaque) return;
    let active = true;
    void import("./PlaquePanel").then((mod) => {
      if (active) setPlaque(() => mod.default);
    });
    return () => { active = false; };
  }, [stop, Plaque]);

  useEffect(() => {
    const element = canvas.current!;
    const controller = new AbortController();
    const { signal } = controller;
    let context: WebGL2RenderingContext | null = null;
    const fail = () => {
      controller.abort();
      onFail();
    };
    async function start() {
      context = element.getContext("webgl2", { alpha: false, antialias: false });
      if (!context) return fail();
      const [{ mount }, { createGameThemes }] = await Promise.all([
        import("./stage"),
        import("./artifacts/game-themes"),
      ]);
      if (signal.aborted) return;
      const nextThemes = createGameThemes(clipsOf(gamesRef.current));
      const events = { pick: go, hover: setHovered, project: setProject, visit, pickDisc, loadDisc: setLoadedDisc, browse: setLibrary, themes: nextThemes, fail };
      let ready: Stage;
      try {
        ready = await mount(element, context, events, entries, signal);
      } catch (error) {
        nextThemes.dispose();
        throw error;
      }
      if (signal.aborted) {
        nextThemes.dispose();
        ready.dispose();
        return;
      }
      setThemes(nextThemes);
      setStage(ready);
    }
    element.addEventListener("webglcontextlost", (event) => {
      event.preventDefault();
      context = null;
      controller.abort();
      onFail(element);
    }, { signal });
    start().catch((error) => {
      if (signal.aborted) return;
      console.error(error);
      fail();
    });
    return () => {
      controller.abort();
      if (!element.isConnected && context && !context.isContextLost()) {
        context.getExtension("WEBGL_lose_context")?.loseContext();
      }
    };
  }, [entries, onFail, pickDisc]);

  useEffect(() => {
    if (!themes) return;
    const unlock = () => !document.hidden && stopFromHash(location.hash) === "games" && themes.unlock();
    const hush = () => document.hidden && themes.dispose();
    const gestures = ["hashchange", "click", "keydown"];
    gestures.forEach((name) => window.addEventListener(name, unlock));
    document.addEventListener("visibilitychange", hush);
    window.addEventListener("pagehide", themes.dispose);
    return () => {
      gestures.forEach((name) => window.removeEventListener(name, unlock));
      document.removeEventListener("visibilitychange", hush);
      window.removeEventListener("pagehide", themes.dispose);
      themes.dispose();
    };
  }, [themes]);
  useEffect(() => {
    if (stop !== "games") return;
    return () => {
      themes?.leave();
      setLibrary(false);
    };
  }, [stop, themes]);

  useEffect(() => {
    if (!stage || (stop !== "overview" && !Plaque)) return;
    const parts = [view, header, rail, card].map((ref) => ref.current!);
    const observer = new ResizeObserver(() => {
      const [viewBox, headerBox, railBox, cardBox] = parts.map((part) => part.getBoundingClientRect());
      stage.focus(stop, coverFor(viewBox, headerBox, railBox, cardBox));
    });
    parts.forEach((part) => observer.observe(part));
    return () => observer.disconnect();
  }, [stage, stop, Plaque]);
  useEffect(() => stage?.light(mood), [stage, mood]);
  useEffect(() => {
    const room = getComputedStyle(view.current!).getPropertyValue("--room");
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", room);
  }, [mood]);
  useEffect(() => stage?.listen(music.track, music.art), [stage, music.track, music.art]);
  useEffect(() => stage?.project(project), [stage, project]);
  useEffect(() => stage?.rack(discs), [stage, discs]);
  const inHand = stop === "music" ? pickedDisc : null;
  useEffect(() => stage?.disc(inHand, loadedDisc), [stage, discs, inHand, loadedDisc]);
  useEffect(() => {
    themes?.stock(clipsOf(games), games.map(({ mark }) => mark));
    stage?.library(games);
  }, [stage, themes, games]);
  useEffect(() => stage?.browse(library), [stage, library]);

  useEffect(() => {
    const held = new Set<string>();
    function release() {
      swipe.current = null;
      held.forEach((code) => stage?.key(code, false));
      held.clear();
    }
    function press(event: KeyboardEvent) {
      const route = routeKey(event, (document.activeElement ?? document.body) as HTMLElement, stop);
      if (!route) return;
      if (route !== "type") {
        event.preventDefault();
        go(route);
        focusRail(rail.current!, route);
        return;
      }
      if (!event.repeat && stage?.key(event.code, true)) held.add(event.code);
      if (held.has(event.code)) event.preventDefault();
    }
    function lift(event: KeyboardEvent) {
      // macOS can drop the key-up of anything held together with Command.
      if (event.code.startsWith("Meta")) release();
      if (!held.delete(event.code)) return;
      event.preventDefault();
      stage?.key(event.code, false);
    }
    window.addEventListener("keydown", press);
    window.addEventListener("keyup", lift);
    window.addEventListener("blur", release);
    window.addEventListener("pagehide", release);
    return () => {
      release();
      window.removeEventListener("keydown", press);
      window.removeEventListener("keyup", lift);
      window.removeEventListener("blur", release);
      window.removeEventListener("pagehide", release);
    };
  }, [stage, stop]);

  function onWheel(event: React.WheelEvent) {
    const plaque = card.current!;
    if (event.ctrlKey || slides(event.target)) return;
    if (plaque.contains(event.target as Node) && plaque.scrollHeight > plaque.clientHeight) return;
    const { deltaX, deltaY, deltaMode, timeStamp } = event;
    const delta = Math.abs(deltaY) >= Math.abs(deltaX) ? deltaY : deltaX;
    const by = turnWheel(delta * [1, 16, 400][deltaMode], timeStamp);
    if (by) go(neighbour(stop, by));
  }

  function onPointerDown(event: React.PointerEvent) {
    if (event.pointerType !== "touch" || !event.isPrimary) return;
    const ours = [rail, card].some((part) => part.current!.contains(event.target as Node));
    swipe.current = ours && !slides(event.target) ? { id: event.pointerId, x: event.clientX, y: event.clientY } : null;
  }

  function onPointerUp(event: React.PointerEvent) {
    if (swipe.current?.id !== event.pointerId) return;
    const dx = event.clientX - swipe.current.x;
    const dy = event.clientY - swipe.current.y;
    swipe.current = null;
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.5) go(neighbour(stop, dx < 0 ? 1 : -1));
  }

  const showChip = hovered !== null && hovered !== stop;

  function positionChip(x: number, y: number) {
    const el = chip.current;
    if (!el) return;
    const flip = x > window.innerWidth * 0.75;
    el.style.transform =
      `translate(${x + (flip ? -14 : 14)}px, ${y - 56}px)` + (flip ? " translateX(-100%)" : "");
  }

  useLayoutEffect(() => {
    if (showChip && pointer.current) positionChip(pointer.current.x, pointer.current.y);
  }, [showChip, hovered]);

  function onPointerMove({ clientX, clientY, pointerType }: React.PointerEvent) {
    if (pointerType === "touch") return;
    pointer.current = { x: clientX, y: clientY };
    if (showChip) positionChip(clientX, clientY);
  }

  return (
    <main
      ref={view}
      className="studio"
      data-mood={mood}
      aria-label={page.title}
      style={{ "--stops": STOPS.length, "--at": at } as React.CSSProperties}
      onWheel={onWheel}
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      onPointerCancel={(event) => { if (swipe.current?.id === event.pointerId) swipe.current = null; }}
      onPointerMove={onPointerMove}
    >
      <canvas ref={canvas} aria-hidden className={stage && "ready"} />
      <h1 className="unseen">{page.title}</h1>
      <div ref={header} className="top">
        <MoodSwitch
          mood={mood}
          onPick={(next) => {
            rememberMood(next);
            setPicked(next);
          }}
        />
      </div>
      {!stage && (
        <p className="loading" role="status">
          {page.loading}
        </p>
      )}
      {stage && (
        <p className={toured ? "hint gone" : "hint"}>
          <span className="fine">{hud.controls.desktop}</span>
          <span className="coarse">{hud.controls.touch}</span>
        </p>
      )}
      <nav ref={rail} className="rail" aria-label="Stations" tabIndex={-1}>
        <ol>
          {STOPS.map((id, i) => (
            <li key={id}>
              <button
                type="button"
                aria-current={id === stop ? "true" : undefined}
                aria-keyshortcuts={i ? String(i) : "Escape"}
                onClick={() => go(id)}
              >
                <span aria-hidden className="number">
                  {i}
                </span>
                {stopLabel(id)}
              </button>
            </li>
          ))}
        </ol>
        <div className="pager">
          <button type="button" aria-label={stopLabel(neighbour(stop, -1))} onClick={() => go(neighbour(stop, -1))}>
            <Arrow direction="left" />
          </button>
          <p>
            <span aria-hidden className="number">
              {at}
            </span>
            {stopLabel(stop)}
          </p>
          <button type="button" aria-label={stopLabel(neighbour(stop, 1))} onClick={() => go(neighbour(stop, 1))}>
            <Arrow />
          </button>
        </div>
      </nav>
      <section ref={card} className="plaque" aria-live="polite">
        {stop !== "overview" && Plaque && (
          <Plaque
            stop={stop}
            entries={entries}
            games={games}
            discs={discs}
            music={music}
            themes={themes}
            project={project}
            onProject={setProject}
            pickedDisc={pickedDisc}
            loadedDisc={loadedDisc}
            onPickDisc={pickDisc}
            onLoadDisc={setLoadedDisc}
            library={library}
            onLibrary={setLibrary}
            onClose={() => {
              go("overview");
              focusRail(rail.current!, "overview");
            }}
          />
        )}
      </section>
      <p ref={chip} aria-hidden className={showChip ? "chip shown" : "chip"}>
        {hovered && (
          <>
            {stopLabel(hovered)} <span className="eyebrow">{hud.inspect}</span>
          </>
        )}
      </p>
    </main>
  );
}

const initialCatalog = { games: bundledGames, discs: previewDiscs };

export function World({ entries: all }: { entries: Entry[] }) {
  const shown = useShown("showInProjects");
  const [entries] = useState(() => all.filter(({ slug }) => shown(`project:${slug}`)));
  const [deck, setDeck] = useState<Deck>(restingDeck);
  const [catalog, setCatalog] = useState(initialCatalog);
  const [Feeds, setFeeds] = useState<typeof import("./LiveFeeds").default>();
  const [failedArt, setFailedArt] = useState<string | null>(null);
  const [fallback, setFallback] = useState<boolean | HTMLCanvasElement>(false);
  const fail = useCallback((lost?: HTMLCanvasElement) => setFallback(lost ?? true), []);
  useEffect(() => {
    if (!hasFeed && !hasSiteApi) return;
    let active = true;
    void import("./LiveFeeds").then((mod) => {
      if (active) setFeeds(() => mod.default);
    });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (typeof fallback === "boolean") return;
    const context = fallback.getContext("webgl2");
    const restore = () => {
      setFallback(false);
      context?.getExtension("WEBGL_lose_context")?.loseContext();
    };
    fallback.addEventListener("webglcontextrestored", restore);
    if (context && !context.isContextLost()) queueMicrotask(restore);
    return () => fallback.removeEventListener("webglcontextrestored", restore);
  }, [fallback]);
  const music: Music = {
    ...deck,
    art: deck.track.art === failedArt ? sleeve : deck.track.art,
    onArtError() {
      if (deck.track.art !== sleeve) setFailedArt(deck.track.art);
    },
  };
  const content = { entries, music, ...catalog };
  if (fallback) {
    return (
      <>
        {Feeds && <Feeds onDeck={setDeck} onCatalog={setCatalog} />}
        <Directory {...content} />
      </>
    );
  }
  return (
    <>
      {Feeds && <Feeds onDeck={setDeck} onCatalog={setCatalog} />}
      <Studio {...content} onFail={fail} />
      <noscript>
        <Directory {...content} />
      </noscript>
    </>
  );
}
