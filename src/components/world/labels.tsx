import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Arrow } from "@/components/Arrow";
import type { GameThemes } from "./artifacts/game-themes";
import { fetchTracks, pressing, topThree, type Disc, type Entry, type Game, type Track } from "./catalog";
import { hasFeed, type Deck } from "./music";
import { artifacts, plaque, type ArtifactId } from "./plaques";

export type Music = Deck & { art: string; onArtError(): void };

export function Action({ href, children }: { href: string; children: React.ReactNode }) {
  const external = !href.startsWith("/");
  return (
    <a className="action" href={href} {...(external && { target: "_blank", rel: "noreferrer" })}>
      {children} <Arrow direction={external ? "out" : "right"} />
    </a>
  );
}

type Choice = { id: string; face: React.ReactNode; name?: string };

/** A row of things to pick one from. Where there is no room for all of them it scrolls sideways. */
function Strip({ label, kind, choices, at, onPick }: {
  label: string;
  kind: "tabs" | "covers";
  choices: Choice[];
  at: string | null;
  onPick(id: string): void;
}) {
  const list = useRef<HTMLUListElement>(null);
  // A pick can be outside the strip or its scrolling plaque, including after rotation.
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

export function Projects({ entries, index, onPick }: { entries: Entry[]; index: number; onPick(index: number): void }) {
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

export function NowPlaying({ track, art, onArtError }: Music) {
  return (
    <div className="track">
      {/* The feed supplies remote, changing image URLs and the site is a static export. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={art} alt="" width="64" height="64" onError={onArtError} />
      <div>
        <p className="eyebrow">{artifacts.music.states[track.state]}</p>
        <h3>{track.title}</h3>
        {track.artist && <p>{track.album ? `${track.artist} · ${track.album}` : track.artist}</p>}
        {track.url && <Action href={track.url}>{artifacts.music.primaryAction.label}</Action>}
      </div>
    </div>
  );
}

/** The songs on a disc, once they have arrived. */
function useTracks(disc?: Disc) {
  const [known, setKnown] = useState<Record<string, Track[]>>({});
  const id = disc?.url ? disc.id : null;
  const wanted = id !== null && !known[id];
  useEffect(() => {
    if (!wanted) return;
    const controller = new AbortController();
    fetchTracks(id, controller.signal).then((tracks) => setKnown((all) => ({ ...all, [id]: tracks })), () => {});
    return () => controller.abort();
  }, [id, wanted]);
  return id === null ? undefined : known[id];
}

/** The artwork, or a blank in the colours that the disc has in the room. */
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
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={cover} alt="" loading="lazy" onError={() => setFailed(true)} />;
}

export function CdRack({ discs, picked, loaded, onPick, onLoad }: {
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

/** Playlists as plain links, for a page without the rack. Blank discs lead nowhere, so they stay out. */
export function Playlists({ discs }: { discs: Disc[] }) {
  return (
    <ul className="index">
      {discs.map(({ id, name, description, url }) => url && (
        <li key={id}>
          <Action href={url}>{name}</Action>
          {description && <p>{description}</p>}
        </li>
      ))}
    </ul>
  );
}

const useThemes = (themes: GameThemes) => useSyncExternalStore(themes.subscribe, themes.state, themes.state);

function GameRow({ game, children }: { game: Game; children?: React.ReactNode }) {
  return (
    <li>
      {children}
      <b aria-hidden style={{ "--game": game.ink } as React.CSSProperties}>{game.mark}</b>
      <div>
        <h3>{game.title}</h3>
        <p className="eyebrow">{game.status} · {game.platform}</p>
        <p className="note">{game.note}</p>
      </div>
    </li>
  );
}

export const GameList = ({ games }: { games: Game[] }) => (
  <ul className="games">{games.map((game) => <GameRow key={game.id} game={game} />)}</ul>
);

/** The top three, or the whole library on its spines. */
export function GamesWall({ games, themes, open, onOpen, sound }: {
  games: Game[];
  themes: GameThemes;
  open: boolean;
  onOpen(open: boolean): void;
  sound: boolean;
}) {
  const { selected, playing, muted } = useThemes(themes);
  const best = topThree(games);
  const list = useRef<HTMLUListElement>(null);
  // A case picked in the room shows its row too, however short the panel is.
  useEffect(() => {
    list.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView?.({ block: "nearest" });
  }, [selected, open]);
  const words = artifacts.games;
  return (
    <>
      <div className="shelves" role="group" aria-label={words.title}>
        <button type="button" aria-pressed={!open} onClick={() => { onOpen(false); if (open && selected) themes.select(null); }}>
          {words.topLabel}
        </button>
        <button type="button" aria-pressed={open} onClick={() => { onOpen(true); if (!open && selected) themes.select(null); }}>
          {words.libraryLabel} <span className="number">{games.length}</span>
        </button>
        {sound && (
          <button type="button" className="sound" aria-pressed={!muted} onClick={() => themes.mute(!muted)}>
            {words.soundLabel} <span aria-hidden className="disc" />
          </button>
        )}
      </div>
      <ul className="games" ref={list}>
        {(open ? games : best).map((game) => (
          <GameRow key={game.id} game={game}>
            {/* Covers its row. Pointing at it previews the theme, pressing it pulls the case out and holds the theme. */}
            <button
              type="button"
              className="case"
              aria-label={game.title}
              aria-pressed={selected === game.mark}
              data-playing={playing === game.mark || undefined}
              onClick={() => themes.select(game.mark)}
              onPointerEnter={() => themes.hover(game.mark)}
              onPointerLeave={() => themes.hover(null)}
              onFocus={() => themes.hover(game.mark)}
              onBlur={() => themes.hover(null)}
            />
          </GameRow>
        ))}
      </ul>
    </>
  );
}

export function Specs() {
  return (
    <dl className="specs">
      {artifacts.rig.specs.map(([part, name]) => (
        <div key={part}>
          <dt className="eyebrow">{part}</dt>
          <dd>{name}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Label({ id, children }: { id: ArtifactId; children?: React.ReactNode }) {
  const { eyebrow, title, caption, detail, primaryAction, secondaryAction } = plaque(id);
  return (
    <>
      <div className="about">
        <p className="eyebrow">{eyebrow}</p>
        <h2>{title}</h2>
        <p className="caption">{id === "music" && !hasFeed ? artifacts.music.silentCaption : caption}</p>
        {detail && <p>{detail}</p>}
      </div>
      {/* Not announced: the track changes on its own, and the links follow in reading order. */}
      <div className="body" aria-live="off">
        {children}
        {(primaryAction?.href || secondaryAction) && (
          <div className="actions">
            {primaryAction?.href && <Action href={primaryAction.href}>{primaryAction.label}</Action>}
            {secondaryAction && <Action href={secondaryAction.href}>{secondaryAction.label}</Action>}
          </div>
        )}
      </div>
    </>
  );
}
