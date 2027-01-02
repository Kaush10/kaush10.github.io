import { Arrow } from "@/components/Arrow";
import type { Disc, Game } from "./catalog";
import { hasFeed } from "./defaults";
import type { Deck } from "./music";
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

export function NowPlaying({ track, art, onArtError }: Music) {
  return (
    <div className="track">
      <img src={art} alt="" width="64" height="64" loading="lazy" decoding="async" onError={onArtError} />
      <div>
        <p className="eyebrow">{artifacts.music.states[track.state]}</p>
        <h3>{track.title}</h3>
        {track.artist && <p>{track.album ? `${track.artist} · ${track.album}` : track.artist}</p>}
        {track.url && <Action href={track.url}>{artifacts.music.primaryAction.label}</Action>}
      </div>
    </div>
  );
}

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

export function GameRow({ game, children }: { game: Game; children?: React.ReactNode }) {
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
