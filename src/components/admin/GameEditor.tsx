import { useEffect, useLayoutEffect, useMemo, useOptimistic, useRef, useState, type CSSProperties } from "react";
import { flushSync } from "react-dom";
import Image from "next/image";
import { ConfirmButton } from "@/components/console/ConfirmButton";
import { Badge, Button, Card, Count, Field, Input, Search, Select, Status, Textarea } from "@/components/console/ui";
import { request, SignedOut } from "@/lib/site-auth";
import { mergeGamesWithOverrides, siteApi, type Game } from "@/lib/world-data";
import { useNarrow } from "./Narrow";
import { bringIntoView, moveItem, Order } from "./Order";
import { SaveBar, useDirty } from "./SaveBar";
import type { Actions } from "./Studio";

const ranks = [1, 2, 3] as const;
const fields = [["title", "Title", 120], ["platform", "Platform", 40], ["status", "Status", 60], ["mark", "Mark", 3]] as const;
const media = [
  { key: "coverUrl", label: "Cover art", accept: "image/webp,image/png,image/jpeg", note: "WebP, PNG or JPEG, up to 5 MiB" },
  { key: "audioSrc", label: "Hover audio", accept: "audio/mpeg,audio/ogg,audio/webm,audio/mp4", note: "MP3, OGG, WebM or MP4, up to 5 MiB" },
] as const;

const Mark = ({ game }: { game: Game }) => <b className="mark" style={{ "--ink": game.ink } as CSSProperties}>{game.mark}</b>;

/** A draft's position is its order. Absent media and explicit nulls are equivalent. */
function sameGames(draft: Game[], saved: Game[]) {
  return draft.length === saved.length && draft.every((game, i) => {
    const other = saved[i];
    const keys = Object.keys({ ...game, ...other }) as (keyof Game)[];
    return keys.every(key => key === "order" || (game[key] ?? null) === (other[key] ?? null));
  });
}

export function GameEditor({ initial, actions, mark }: { initial: Game[]; actions: Actions; mark(dirty: boolean): void }) {
  const saved = useMemo(() => mergeGamesWithOverrides(initial), [initial]);
  const latest = useRef(saved);
  useLayoutEffect(() => { latest.current = saved; }, [saved]);
  const [draft, update] = useState<Game[]>();
  const games = draft ?? saved;
  const [selected, select] = useState(games[0].id);
  const [uploading, setUploading] = useState<string>();
  const target = useRef<string | null>(null);
  const [saving, setSaving] = useOptimistic(false);
  const drafts = useRef(new Map<string, string>());
  const editor = useRef<HTMLElement>(null);
  const game = games.find(g => g.id === selected) ?? games[0];
  const duplicate = new Set(games.map(g => g.mark)).size !== games.length;
  const missing = ranks.some(rank => !games.some(g => g.featuredRank === rank));
  const incomplete = games.find(g => !g.note.trim() || fields.some(([key]) => !g[key].trim()));
  const problem = missing ? "Fill every featured slot" : duplicate ? "Use a different mark for each game"
    : incomplete && `Complete all fields for ${incomplete.title || "the new game"}`;
  const dirty = !!draft && !sameGames(draft, saved);
  if (draft && !dirty && !saving) update(undefined);
  useDirty(dirty, mark);
  const { found, ...list } = useNarrow(games, {
    idOf: g => g.id,
    words: g => `${g.title} ${g.platform} ${g.status}`,
    filters: { Featured: g => !!g.featuredRank, Unfeatured: g => !g.featuredRank },
  });

  // Once saved, a file belongs to the Worker. Only discard uploads from this draft.
  useEffect(() => {
    if (saving || uploading) return;
    const uses = (list: Game[], url: string) => list.some(g => g.coverUrl === url || g.audioSrc === url);
    for (const [url, path] of drafts.current) {
      if (uses(saved, url)) drafts.current.delete(url);
      else if (!uses(games, url)) {
        drafts.current.delete(url);
        void actions.run(async () => {
          try { await request(path, { method: "DELETE" }); }
          catch (error) {
            // Cleanup is best effort, but an expired session affects every editor.
            if (error instanceof SignedOut) throw error;
          }
        });
      }
    }
  }, [actions, games, saved, saving, uploading]);

  function edit(patch: Partial<Game>) {
    list.keep(game.id);
    update((current = saved) => current.map(g => g.id === game.id ? { ...g, ...patch } : g));
  }

  function add() {
    const id = crypto.randomUUID();
    flushSync(() => {
      update([...games, {
        id, title: "", platform: "PC", status: "In rotation", mark: "", ink: "#c9ed49",
        note: "", order: games.length, featuredRank: null,
      }]);
      select(id);
      list.widen();
    });
    bringIntoView(editor.current!);
    editor.current!.querySelector("input")!.focus();
  }

  async function remove() {
    if (target.current === game.id) target.current = null;
    const remaining = games.filter(g => g.id !== game.id);
    update(remaining);
    select(remaining[0].id);
  }

  function feature(rank: Game["featuredRank"], id: string) {
    const previous = games.find(g => g.id === id)!.featuredRank;
    list.keep(...games.filter(g => g.id === id || g.featuredRank === rank).map(g => g.id));
    update(games.map(g => g.id === id ? { ...g, featuredRank: rank }
      : g.featuredRank === rank ? { ...g, featuredRank: previous } : g));
  }

  async function upload(key: "coverUrl" | "audioSrc", file?: File) {
    if (!file) return;
    target.current = game.id;
    setUploading(key);
    await actions.run(async () => {
      if (file.size > 5 * 1024 * 1024) throw new Error("Choose a file up to 5 MiB.");
      const media = "/media/" + crypto.randomUUID();
      const path = "/admin" + media;
      const { url } = await request(path, { method: "PUT", body: file });
      if (url !== siteApi + media) throw new Error("Request failed.");
      drafts.current.set(url, path);
      if (target.current !== game.id) return;
      const base = latest.current;
      update((current = base) => current.map(g => g.id === game.id ? { ...g, [key]: url } : g));
      return "Uploaded. Save the games to keep it.";
    });
    setUploading(undefined);
  }

  async function save() {
    const next = games.map((g, order) => ({ ...g, order }));
    setSaving(true);
    const ok = await actions.save("games", next, content => ({ ...content, games: next }));
    if (!ok) return;
    // What was typed while it saved is a draft of its own.
    update(current => current === draft ? undefined : current);
  }

  return <>
    <div className="bar">
      <Status tone={dirty ? "amber" : "green"}>{dirty ? "Unsaved changes" : "Up to date"}</Status>
      <Button onClick={add}>Add game</Button>
    </div>
    <Card title="Featured" note="The three covers at the front of the wall.">
      <div className="ranks">
        {ranks.map(rank => <Field key={rank} label={"#" + rank}>
          <Select value={games.find(g => g.featuredRank === rank)?.id ?? ""} onChange={event => feature(rank, event.target.value)}>
            <option value="" disabled>Choose a game</option>
            {games.map(g => <option value={g.id} key={g.id}>{g.title || "Untitled"}</option>)}
          </Select>
        </Field>)}
      </div>
    </Card>
    <div className="split">
      <Card title="All games" aside={<Count found={found.length} of={games.length} />}>
        <div className="within"><Search label="Find a game" value={list.query} onChange={list.search} />{list.pills}</div>
        <ul>{found.map((g, i) => <li className="entry" key={g.id}>
          <button className="item" aria-pressed={g === game} onClick={() => { select(g.id); bringIntoView(editor.current!); }}>
            <Mark game={g} /><span>{g.title || "Untitled"}</span>{g.featuredRank && <Badge>#{g.featuredRank}</Badge>}
          </button>
          {list.whole && <Order name={g.title} index={i} count={games.length} move={to => update(moveItem(games, i, to))} />}
        </li>)}</ul>
        {!found.length && <p className="empty">{list.none("game")}</p>}
      </Card>
      <Card ref={editor} key={game.id} title={game.title || "New game"}
        aside={<ConfirmButton confirm="Confirm delete" disabled={games.length <= 3} action={remove}>Delete game</ConfirmButton>}>
        <div className="details">
          {fields.map(([key, label, max]) => <Field key={key} label={label}>
            <Input maxLength={max} value={game[key]} onChange={event => edit({ [key]: event.target.value })} />
          </Field>)}
          <Field label="Ink"><Input type="color" value={game.ink} onChange={event => edit({ ink: event.target.value })} /></Field>
          <Field label="Note" className="full">
            <Textarea rows={2} maxLength={500} value={game.note} onChange={event => edit({ note: event.target.value })} />
          </Field>
        </div>
        {media.map(({ key, label, accept, note }) => <div className="media" key={key}>
          {key === "coverUrl" && (game.coverUrl ? <Image unoptimized width={48} height={58} src={game.coverUrl} alt="Game cover" /> : <Mark game={game} />)}
          <Field label={label}>
            <input type="file" accept={accept} disabled={!!uploading} onChange={event => {
              void upload(key, event.target.files?.[0]);
              event.target.value = "";
            }} />
            <small>{uploading === key ? "Uploading…" : note}</small>
          </Field>
          {key === "audioSrc" && game.audioSrc && <audio controls src={game.audioSrc} />}
          {game[key] && <Button disabled={!!uploading} onClick={() => edit({ [key]: null })}>Remove {label.toLowerCase()}</Button>}
        </div>)}
      </Card>
    </div>
    {dirty && <SaveBar verb="Save games" problem={problem} discard={() => { target.current = null; update(undefined); }} save={save} saving={saving} />}
  </>;
}
