"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { ROOMS } from "@/components/rooms";
import games from "@/content/games.json";
import { createGameThemes, type GameThemes } from "./artifacts/game-themes";
import { MOODS, moodLabel, recallMood, rememberMood, type Mood } from "./mood";
import { hasFeed, sleeve, useMusic, type Deck } from "./music";
import { STOPS, artifacts, hud, page, plaque, stopFromHash, stopLabel, type ArtifactId, type StopId } from "./plaques";
import type { Cover } from "./shots";
import type { Stage } from "./stage";

const ARTIFACTS = STOPS.filter((id) => id !== "overview");
/** A game plays the file it names as `audioSrc`, such as `/world/audio/deadlock.mp3`. */
const clips: Record<string, string> = Object.fromEntries(
  games.flatMap((game: { mark: string; audioSrc?: string }) => (game.audioSrc ? [[game.mark, game.audioSrc]] : [])),
);

// The address bar owns the current stop. `replaceState` is silent, so `go` announces it.
function subscribeToHash(changed: () => void) {
  window.addEventListener("hashchange", changed);
  return () => window.removeEventListener("hashchange", changed);
}

function go(stop: StopId) {
  history.replaceState(null, "", stop === "overview" ? location.pathname + location.search : `#${stop}`);
  window.dispatchEvent(new HashChangeEvent("hashchange"));
}

/** The saved mood is read once, after the server's daylight has hydrated. */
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

/** The stop a key asks for. The Neo Ergo has digits and brackets of its own, so there they are typed. */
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

type Music = Deck & { art: string; onArtError(): void };

function Action({ href, children }: { href: string; children: React.ReactNode }) {
  const external = !href.startsWith("/");
  return (
    <a className="action" href={href} {...(external && { target: "_blank", rel: "noreferrer" })}>
      {children} <span aria-hidden>{external ? "↗" : "→"}</span>
    </a>
  );
}

function Track({ track, spinning, art, onArtError }: Music) {
  return (
    <div className="track">
      {/* The feed supplies remote, changing image URLs and the site is a static export. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={art} alt="" width="72" height="72" onError={onArtError} />
      {/* The idle text says that nothing is spinning. A visitor can still start the record. */}
      {(track.state !== "idle" || !spinning) && (
        <div>
          <p className="eyebrow">{artifacts.turntable.states[track.state]}</p>
          <h3>{track.title}</h3>
          {track.artist && <p>{track.artist}</p>}
          {track.album && <p>{track.album}</p>}
        </div>
      )}
    </div>
  );
}

const useThemes = (themes: GameThemes) => useSyncExternalStore(themes.subscribe, themes.state, themes.state);

/** Covers its row. Pointing at it previews the theme, pressing it pulls the case out and holds the theme. */
function ThemeButton({ themes, mark, title }: { themes: GameThemes; mark: string; title: string }) {
  const { selected, playing } = useThemes(themes);
  return (
    <button
      type="button"
      className="theme"
      aria-label={`${title} theme`}
      aria-pressed={selected === mark}
      data-playing={playing === mark || undefined}
      onClick={() => themes.select(mark)}
      onPointerEnter={() => themes.hover(mark)}
      onPointerLeave={() => themes.hover(null)}
      onFocus={() => themes.hover(mark)}
      onBlur={() => themes.hover(null)}
    />
  );
}

function SoundButton({ themes }: { themes: GameThemes }) {
  const { muted } = useThemes(themes);
  return (
    <button type="button" className="sound" aria-pressed={!muted} onClick={() => themes.mute(!muted)}>
      sound <span aria-hidden className="disc" />
    </button>
  );
}

/** `themes` is left out where there is no shelf to play them. */
function Games({ themes }: { themes?: GameThemes }) {
  return (
    <ul className="games">
      {games.map((game) => (
        <li key={game.mark}>
          {themes && clips[game.mark] && <ThemeButton themes={themes} mark={game.mark} title={game.title} />}
          <b aria-hidden style={{ "--game": game.ink } as React.CSSProperties}>
            {game.mark}
          </b>
          {game.title ? (
            <div>
              <p className="eyebrow">
                {game.status} · {game.platform}
              </p>
              <h3>{game.title}</h3>
              <p>{game.note}</p>
            </div>
          ) : (
            <p>{artifacts.gamesShelf.openSlotLabel}</p>
          )}
        </li>
      ))}
    </ul>
  );
}

function OtherWork() {
  return (
    <ul className="index">
      {artifacts.deskIndex.links.map(({ slug, title, caption, href }) => (
        <li key={slug}>
          <Action href={href}>{title}</Action>
          <p>{caption}</p>
        </li>
      ))}
    </ul>
  );
}

type LabelProps = { id: ArtifactId; music: Music; onToggle?: () => void; themes?: GameThemes };

/** Everything one label says. `onToggle` and `themes` are left out where there is no room to run them. */
function Label({ id, music, onToggle, themes }: LabelProps) {
  const { eyebrow, title, caption, detail, primaryAction, secondaryAction } = plaque(id);
  const primaryHref = id === "turntable" ? music.track.url : primaryAction?.href;
  return (
    <>
      <div className="about">
        <p className="eyebrow">{eyebrow}</p>
        <h2>{title}</h2>
        {(id !== "turntable" || hasFeed) && <p className="caption">{caption}</p>}
        {detail && <p>{detail}</p>}
      </div>
      {/* Not announced: the track changes on its own, and the links follow in reading order. */}
      <div className="body" aria-live="off">
        {id === "turntable" && <Track {...music} />}
        {id === "gamesShelf" && <Games themes={themes} />}
        {id === "gamesShelf" && themes && Object.keys(clips).length > 0 && <SoundButton themes={themes} />}
        {id === "deskIndex" && <OtherWork />}
        <div className="actions">
          {id === "turntable" && onToggle && (
            <button type="button" className="action" aria-pressed={music.spinning} onClick={onToggle}>
              {title} <span aria-hidden className="disc" />
            </button>
          )}
          {primaryAction && primaryHref && <Action href={primaryHref}>{primaryAction.label}</Action>}
          {secondaryAction && <Action href={secondaryAction.href}>{secondaryAction.label}</Action>}
        </div>
      </div>
    </>
  );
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

function Header({ ref, children }: { ref?: React.Ref<HTMLElement>; children?: React.ReactNode }) {
  return (
    <header ref={ref}>
      <a className="back" href="/">
        <span aria-hidden>←</span> {page.backToHorizon}
      </a>
      {children}
      <nav aria-label="Rooms">
        {ROOMS.map(({ href, label }) => (
          <a key={href} href={href} aria-current={href === "/world/" ? "page" : undefined}>
            {label}
          </a>
        ))}
      </nav>
    </header>
  );
}

/** Every label on one page, for a browser that cannot draw the room. */
function Directory({ music }: { music: Music }) {
  return (
    <main className="directory">
      <Header />
      <h1>{page.fallbackHeading}</h1>
      <p className="note">{page.fallbackNote}</p>
      {ARTIFACTS.map((id) => (
        <article key={id} id={id}>
          <Label id={id} music={music} />
        </article>
      ))}
    </main>
  );
}

function Studio({ music, onToggle, onFail }: { music: Music; onToggle: () => void; onFail: () => void }) {
  const view = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const header = useRef<HTMLElement>(null);
  const rail = useRef<HTMLElement>(null);
  const card = useRef<HTMLElement>(null);
  const chip = useRef<HTMLParagraphElement>(null);
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const [turnWheel] = useState(wheelSteps);
  const [themes] = useState(() => createGameThemes(clips));
  const [stage, setStage] = useState<Stage>();
  const [hovered, setHovered] = useState<ArtifactId | null>(null);
  const [toured, setToured] = useState(false);
  const stop = useSyncExternalStore(subscribeToHash, () => stopFromHash(location.hash), () => "overview" as const);
  const at = STOPS.indexOf(stop);
  const saved = useSyncExternalStore(subscribeToNothing, recallMood, () => "daylight" as const);
  const [picked, setPicked] = useState<Mood | null>(null);
  const mood = picked ?? saved;
  if (stop !== "overview" && !toured) setToured(true);

  useEffect(() => {
    const element = canvas.current!;
    const controller = new AbortController();
    const { signal } = controller;
    async function start() {
      const context = element.getContext("webgl2", { alpha: false, antialias: true });
      if (!context) return onFail();
      const { mount } = await import("./stage");
      setStage(await mount(element, context, { pick: go, hover: setHovered, toggleDeck: onToggle, themes }, signal));
    }
    element.addEventListener("webglcontextlost", onFail, { signal });
    start().catch((error) => {
      if (signal.aborted) return;
      console.error(error);
      onFail();
    });
    return () => controller.abort();
  }, [onFail, onToggle, themes]);

  useEffect(() => {
    // `go` announces a stop inside the click or key press that asked for it, in time to unlock audio.
    const unlock = () => stopFromHash(location.hash) === "gamesShelf" && themes.unlock();
    const hush = () => document.hidden && themes.leave();
    const gestures = ["hashchange", "click", "keydown"];
    gestures.forEach((name) => window.addEventListener(name, unlock));
    document.addEventListener("visibilitychange", hush);
    return () => {
      gestures.forEach((name) => window.removeEventListener(name, unlock));
      document.removeEventListener("visibilitychange", hush);
    };
  }, [themes]);
  useEffect(() => {
    if (stop === "gamesShelf") return themes.leave;
  }, [stop, themes]);

  useEffect(() => {
    if (!stage) return;
    const parts = [view, header, rail, card].map((ref) => ref.current!);
    // Observing also reports once at the start, so this is the only call to `focus`.
    const observer = new ResizeObserver(() => {
      const [viewBox, headerBox, railBox, cardBox] = parts.map((part) => part.getBoundingClientRect());
      stage.focus(stop, coverFor(viewBox, headerBox, railBox, cardBox));
    });
    parts.forEach((part) => observer.observe(part));
    return () => observer.disconnect();
  }, [stage, stop]);
  useEffect(() => stage?.light(mood), [stage, mood]);
  useEffect(() => {
    // The browser's own bars take the colour of the room.
    const room = getComputedStyle(view.current!).getPropertyValue("--room");
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", room);
  }, [mood]);
  useEffect(() => stage?.artwork(music.art), [stage, music.art]);
  useEffect(() => stage?.spin(music.spinning), [stage, music.spinning]);

  useEffect(() => {
    const held = new Set<string>();
    function release() {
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
      if (!held.delete(event.code)) return;
      event.preventDefault();
      stage?.key(event.code, false);
    }
    window.addEventListener("keydown", press);
    window.addEventListener("keyup", lift);
    window.addEventListener("blur", release);
    return () => {
      release();
      window.removeEventListener("keydown", press);
      window.removeEventListener("keyup", lift);
      window.removeEventListener("blur", release);
    };
  }, [stage, stop]);

  function onWheel(event: React.WheelEvent) {
    const plaque = card.current!;
    if (event.ctrlKey) return;
    if (plaque.contains(event.target as Node) && plaque.scrollHeight > plaque.clientHeight) return;
    const { deltaX, deltaY, deltaMode, timeStamp } = event;
    const delta = Math.abs(deltaY) >= Math.abs(deltaX) ? deltaY : deltaX;
    const by = turnWheel(delta * [1, 16, 400][deltaMode], timeStamp);
    if (by) go(neighbour(stop, by));
  }

  function onPointerDown(event: React.PointerEvent) {
    if (event.pointerType !== "touch" || !event.isPrimary) return;
    const ours = [rail, card].some((part) => part.current!.contains(event.target as Node));
    swipe.current = ours ? { x: event.clientX, y: event.clientY } : null;
  }

  function onPointerUp(event: React.PointerEvent) {
    if (!swipe.current || !event.isPrimary) return;
    const dx = event.clientX - swipe.current.x;
    const dy = event.clientY - swipe.current.y;
    swipe.current = null;
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.5) go(neighbour(stop, dx < 0 ? 1 : -1));
  }

  function onPointerMove({ clientX, clientY, pointerType }: React.PointerEvent) {
    if (pointerType === "touch") return;
    const flip = clientX > window.innerWidth * 0.75;
    chip.current!.style.transform =
      `translate(${clientX + (flip ? -14 : 14)}px, ${clientY - 56}px)` + (flip ? " translateX(-100%)" : "");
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
      onPointerCancel={() => (swipe.current = null)}
      onPointerMove={onPointerMove}
    >
      <canvas ref={canvas} aria-hidden className={stage && "ready"} />
      <h1 className="unseen">{page.title}</h1>
      <Header ref={header}>
        <MoodSwitch
          mood={mood}
          onPick={(next) => {
            rememberMood(next);
            setPicked(next);
          }}
        />
      </Header>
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
            <span aria-hidden>←</span>
          </button>
          <p>
            <span aria-hidden className="number">
              {at}
            </span>
            {stopLabel(stop)}
          </p>
          <button type="button" aria-label={stopLabel(neighbour(stop, 1))} onClick={() => go(neighbour(stop, 1))}>
            <span aria-hidden>→</span>
          </button>
        </div>
      </nav>
      <section ref={card} className="plaque" aria-live="polite">
        {stop !== "overview" && (
          <article key={stop}>
            <Label id={stop} music={music} onToggle={onToggle} themes={themes} />
            <button
              type="button"
              className="close"
              aria-label={hud.controls.closeButtonAria}
              onClick={() => {
                go("overview");
                focusRail(rail.current!, "overview");
              }}
            >
              <span aria-hidden>×</span>
            </button>
          </article>
        )}
      </section>
      <p ref={chip} aria-hidden className={hovered && hovered !== stop ? "chip shown" : "chip"}>
        {hovered && (
          <>
            {stopLabel(hovered)} <span className="eyebrow">{hud.inspect}</span>
          </>
        )}
      </p>
    </main>
  );
}

export function World() {
  const { toggle, ...deck } = useMusic();
  const [failedArt, setFailedArt] = useState<string | null>(null);
  const [fallback, setFallback] = useState(false);
  const fail = useCallback(() => setFallback(true), []);
  const music: Music = {
    ...deck,
    art: deck.track.art === failedArt ? sleeve : deck.track.art,
    onArtError() {
      if (deck.track.art !== sleeve) setFailedArt(deck.track.art);
    },
  };
  if (fallback) return <Directory music={music} />;
  return (
    <>
      <Studio music={music} onToggle={toggle} onFail={fail} />
      <noscript>
        <Directory music={music} />
      </noscript>
    </>
  );
}
