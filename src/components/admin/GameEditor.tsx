import { useState } from "react";
import Image from "next/image";
import { mergeGamesWithOverrides, type Game } from "@/lib/world-data";
import type { Actions } from "./Studio";
import { moveItem, Order } from "./Order";

const ranks = [1, 2, 3] as const;
const fields = [["title", "Title", 120], ["platform", "Platform", 40], ["status", "Status", 60], ["mark", "Mark", 3]] as const;

export function GameEditor({ initial, actions }: { initial: Game[]; actions: Actions }) {
  const [games, update] = useState(() => mergeGamesWithOverrides(initial));
  const [selected, select] = useState(games[0].id);
  const game = games.find(g => g.id === selected)!;
  const duplicate = new Set(games.map(g => g.mark)).size !== games.length;
  const missing = ranks.some(rank => !games.some(g => g.featuredRank === rank));
  const incomplete = games.find(g => !g.note.trim() || fields.some(([key]) => !g[key].trim()));

  function edit(patch: Partial<Game>) {
    update(games.map(g => g.id === selected ? { ...g, ...patch } : g));
  }

  function add() {
    const id = crypto.randomUUID();
    update([...games, {
      id, title: "", platform: "PC", status: "In rotation", mark: "", ink: "#c9ed49",
      note: "", order: games.length, featuredRank: null,
    }]);
    select(id);
  }

  function remove() {
    if (!confirm("Remove this game from the library?")) return;
    const remaining = games.filter(g => g.id !== selected);
    update(remaining);
    select(remaining[0].id);
  }

  function feature(rank: Game["featuredRank"], id: string) {
    const previous = games.find(g => g.id === id)!.featuredRank;
    update(games.map(g => g.id === id ? { ...g, featuredRank: rank }
      : g.featuredRank === rank ? { ...g, featuredRank: previous } : g));
  }

  function upload(key: "coverUrl" | "audioSrc", file?: File) {
    if (file) actions.upload(file, url => edit({ [key]: url }));
  }

  return <>
    <div className="heading">
      <h1>Game library</h1>
      <button className="primary" disabled={missing || duplicate || !!incomplete}
        onClick={() => actions.save("games", games.map((g, order) => ({ ...g, order })))}>Save games</button>
    </div>
    {(missing || duplicate || incomplete) && <p role="alert">
      {missing ? "Fill every Top 3 slot." : duplicate ? "Use a different mark for each game." : `Complete all fields for ${incomplete?.title || "the new game"}.`}
    </p>}
    <div className="ranks">
      <small>Top 3</small>
      {ranks.map(rank => <label key={rank}>#{rank}
        <select value={games.find(g => g.featuredRank === rank)?.id ?? ""} onChange={e => feature(rank, e.target.value)}>
          <option value="" disabled>Choose a game</option>
          {games.map(g => <option value={g.id} key={g.id}>{g.title || "Untitled"}</option>)}
        </select>
      </label>)}
    </div>
    <div className="columns">
      <aside>
        <div className="bar"><small>All games / {games.length}</small><button onClick={add}>+ Add game</button></div>
        {games.map((g, i) => <div className="row" key={g.id}>
          <button aria-pressed={selected === g.id} onClick={() => select(g.id)}>
            <b style={{ backgroundColor: g.ink }}>{g.mark}</b>{g.title || "Untitled"}
          </button>
          <Order name={g.title} index={i} count={games.length} move={to => update(moveItem(games, i, to))} />
        </div>)}
      </aside>
      <article key={selected}>
        <div className="bar"><small>Game details</small>
          <button className="danger" disabled={games.length <= 3} onClick={remove}>Delete game</button>
        </div>
        <div className="fields">
          {fields.map(([key, label, max]) => <label key={key}>{label}
            <input maxLength={max} value={game[key]} onChange={e => edit({ [key]: e.target.value })} />
          </label>)}
          <label>Ink<input type="color" value={game.ink} onChange={e => edit({ ink: e.target.value })} /></label>
        </div>
        <label>Note<textarea rows={2} maxLength={500} value={game.note} onChange={e => edit({ note: e.target.value })} /></label>
        <div className="media">
          <div>
            {game.coverUrl ? <Image unoptimized width={80} height={96} src={game.coverUrl} alt="Game cover" />
              : <b style={{ backgroundColor: game.ink }}>{game.mark}</b>}
            <label>Cover art<input type="file" accept="image/webp,image/png,image/jpeg" onChange={e => upload("coverUrl", e.target.files?.[0])} /></label>
          </div>
          <label>Hover audio<input type="file" accept="audio/mpeg,audio/ogg,audio/webm,audio/mp4" onChange={e => upload("audioSrc", e.target.files?.[0])} />
            {game.audioSrc && <audio controls src={game.audioSrc} />}</label>
        </div>
        <p>WebP, PNG or JPEG · MP3, OGG, WebM or MP4 · 5 MiB per file</p>
      </article>
    </div>
  </>;
}
