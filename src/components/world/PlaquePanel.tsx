"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { GameThemes, ThemeState } from "./artifacts/game-themes";
import { fetchTracks, pressing, requestList, topThree, type Disc, type Entry, type Game, type Track } from "./catalog";
import { Action, GameRow, Label, NowPlaying, Specs, type Music } from "./labels";
import { artifacts, hud, type ArtifactId } from "./plaques";
import "./plaque-panel.css";

type Choice = { id: string; face: React.ReactNode; name?: string };

function Strip({ label, kind, choices, at, onPick }: {
  label: string;
  kind: "tabs" | "covers";
  choices: Choice[];
  at: string | null;
  onPick(id: string): void;
}) {
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const el = list.current;
    if (!el || at === null) return;
    const reveal = () => el.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: "nearest", inline: "nearest" });
    const resize = new ResizeObserver(reveal);
    resize.observe(el);
    return () => resize.disconnect();
  }, [at]);

  return (
    <ul ref={list} className={`strip ${kind}`} aria-label={label}>
      {choices.map(({ id, face, name }) => (
        <li key={id}>
          <button
            type="button"
            aria-label={name}
            aria-pressed={id === at}
            onClick={() => onPick(id)}
          >
            {face}
          </button>
        </li>
      ))}
    </ul>
  );
}

function Projects({ entries, index, onPick }: { entries: Entry[]; index: number; onPick(index: number): void }) {
  const { slug, title, summary, kind, meta, href, cta, link } = entries[index];
  return (
    <>
      <Strip
        kind="tabs"
        label={artifacts.projects.title}
        choices={entries.map((entry) => ({ id: entry.slug, face: entry.title }))}
        at={slug}
        onPick={(id) => onPick(entries.findIndex((entry) => entry.slug === id))}
      />
      <div className="detail">
        <p className="eyebrow">{kind} · {meta}</p>
        <h3>{title}</h3>
        <p>{summary}</p>
      </div>
      <div className="actions">
        <Action href={href}>{cta}</Action>
        {link && <Action href={link.href}>{link.label}</Action>}
      </div>
    </>
  );
}

function useTracks(disc?: Disc) {
  const [known, setKnown] = useState<Record<string, Track[]>>({});
  const id = disc?.url ? disc.id : null;
  const wanted = id !== null && !Object.hasOwn(known, id);
  useEffect(() => {
    if (!wanted) return;
    return requestList(signal => fetchTracks(id, signal), tracks => setKnown(all => ({ ...all, [id]: tracks })));
  }, [id, wanted]);
  return id === null || wanted ? undefined : known[id];
}

function DiscCover({ disc: { id, name, cover } }: { disc: Disc }) {
  const [failed, setFailed] = useState(false);
  if (!cover || failed) {
    const [paper, words, bright, mid] = pressing(id).colors;
    return (
      <span className="blank" style={{ "--paper": paper, "--words": words, "--bright": bright, "--mid": mid } as React.CSSProperties}>
        {name}
      </span>
    );
  }
  return <img src={cover} alt="" width={76} height={76} loading="lazy" decoding="async" onError={() => setFailed(true)} />;
}

function CdRack({ discs, picked, loaded, onPick, onLoad }: {
  discs: Disc[];
  picked: string | null;
  loaded: string | null;
  onPick(id: string): void;
  onLoad(id: string | null): void;
}) {
  const words = artifacts.music.rack;
  const disc = discs.find(({ id }) => id === picked);
  const tracks = useTracks(disc);
  const inPlayer = disc !== undefined && disc.id === loaded;
  return (
    <>
      <p className="eyebrow heading">{words.label}</p>
      <Strip
        kind="covers"
        label={words.label}
        choices={discs.map((each) => ({ id: each.id, name: each.name, face: <DiscCover disc={each} /> }))}
        at={picked}
        onPick={onPick}
      />
      {disc && (
        <>
          <div className="detail">
            <p className="eyebrow">{disc.count === null ? words.preview : `${disc.count} ${words.tracks}`}</p>
            <h3>{disc.name}</h3>
            {disc.description && <p>{disc.description}</p>}
            {!disc.url && <p>{words.note}</p>}
            {tracks && tracks.length > 0 && (
              <ol className="songs">
                {tracks.slice(0, 5).map(({ title, artist }, i) => (
                  <li key={i}>
                    <span>{title}</span> <span>{artist}</span>
                  </li>
                ))}
              </ol>
            )}
          </div>
          <div className="actions">
            <button type="button" className="action" onClick={() => onLoad(inPlayer ? null : disc.id)}>
              {inPlayer ? words.eject : words.load} <span aria-hidden className="disc" />
            </button>
            {disc.url && <Action href={disc.url}>{words.open}</Action>}
          </div>
        </>
      )}
    </>
  );
}

const IDLE_THEMES: ThemeState = { selected: null, pointed: null, playing: null, muted: false };
const noopSubscribe = () => () => {};
const idleSnapshot = () => IDLE_THEMES;

function useThemes(themes?: GameThemes) {
  return useSyncExternalStore(
    themes ? themes.subscribe : noopSubscribe,
    themes ? themes.state : idleSnapshot,
    idleSnapshot,
  );
}

function GamesWall({ games, themes, open, onOpen, sound }: {
  games: Game[];
  themes?: GameThemes;
  open: boolean;
  onOpen(open: boolean): void;
  sound: boolean;
}) {
  const { selected, playing, muted } = useThemes(themes);
  const best = topThree(games);
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    list.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView?.({ block: "nearest" });
  }, [selected, open]);
  const words = artifacts.games;
  return (
    <>
      <div className="shelves" role="group" aria-label={words.title}>
        <button type="button" aria-pressed={!open} onClick={() => { onOpen(false); if (open && selected) themes?.select(null); }}>
          {words.topLabel}
        </button>
        <button type="button" aria-pressed={open} onClick={() => { onOpen(true); if (!open && selected) themes?.select(null); }}>
          {words.libraryLabel} <span className="number">{games.length}</span>
        </button>
        {sound && (
          <button type="button" className="sound" aria-pressed={!muted} onClick={() => themes?.mute(!muted)}>
            {words.soundLabel} <span aria-hidden className="disc" />
          </button>
        )}
      </div>
      <ul className="games" ref={list}>
        {(open ? games : best).map((game) => (
          <GameRow key={game.id} game={game}>
            <button
              type="button"
              className="case"
              aria-label={game.title}
              aria-pressed={selected === game.mark}
              data-playing={playing === game.mark || undefined}
              onClick={() => themes?.select(game.mark)}
              onPointerEnter={() => themes?.hover(game.mark)}
              onPointerLeave={() => themes?.hover(null)}
              onFocus={() => themes?.hover(game.mark)}
              onBlur={() => themes?.hover(null)}
            />
          </GameRow>
        ))}
      </ul>
    </>
  );
}

type PlaquePanelProps = {
  stop: ArtifactId;
  entries: Entry[];
  games: Game[];
  discs: Disc[];
  music: Music;
  themes?: GameThemes;
  project: number;
  onProject(index: number): void;
  pickedDisc: string | null;
  loadedDisc: string | null;
  onPickDisc(id: string): void;
  onLoadDisc(id: string | null): void;
  library: boolean;
  onLibrary(open: boolean): void;
  onClose(): void;
};

export default function PlaquePanel({
  stop,
  entries,
  games,
  discs,
  music,
  themes,
  project,
  onProject,
  pickedDisc,
  loadedDisc,
  onPickDisc,
  onLoadDisc,
  library,
  onLibrary,
  onClose,
}: PlaquePanelProps) {
  const stations: Record<ArtifactId, React.ReactNode> = {
    projects: <Projects entries={entries} index={project} onPick={onProject} />,
    keyboard: null,
    rig: <Specs />,
    music: (
      <>
        <NowPlaying {...music} />
        <CdRack discs={discs} picked={pickedDisc} loaded={loadedDisc} onPick={onPickDisc} onLoad={onLoadDisc} />
      </>
    ),
    games: (
      <GamesWall games={games} themes={themes} open={library} onOpen={onLibrary} sound={games.some(({ audioSrc }) => audioSrc)} />
    ),
  };

  return (
    <article key={stop}>
      <Label id={stop}>{stations[stop]}</Label>
      <button
        type="button"
        className="close"
        aria-label={hud.controls.closeButtonAria}
        onClick={onClose}
      >
        <span aria-hidden>×</span>
      </button>
    </article>
  );
}
