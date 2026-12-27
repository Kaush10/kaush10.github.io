import { useEffect, useRef, useState, type CSSProperties } from "react";
import Image from "next/image";
import { Badge, Button, Card, ConfirmButton, Field, Input, Select, Status, Textarea } from "@/components/console/ui";
import { request } from "@/lib/site-auth";
import { mergeGamesWithOverrides, type Game } from "@/lib/world-data";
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

export function GameEditor({ initial, actions, mark }: { initial: Game[]; actions: Actions; mark(dirty: boolean): void }) {
  const [games, update] = useState(() => mergeGamesWithOverrides(initial));
  const [saved, setSaved] = useState(games);
  const [selected, select] = useState(games[0].id);
  const [query, setQuery] = useState("");
  const [uploading, setUploading] = useState<string>();
  const [saving, setSaving] = useState(false);
  const drafts = useRef(new Map<string, string>());
  const editor = useRef<HTMLElement>(null);
  const game = games.find(g => g.id === selected)!;
  const duplicate = new Set(games.map(g => g.mark)).size !== games.length;
  const missing = ranks.some(rank => !games.some(g => g.featuredRank === rank));
  const incomplete = games.find(g => !g.note.trim() || fields.some(([key]) => !g[key].trim()));
  const problem = missing ? "Fill every featured slot" : duplicate ? "Use a different mark for each game"
    : incomplete && `Complete all fields for ${incomplete.title || "the new game"}`;
  const dirty = JSON.stringify(games) !== JSON.stringify(saved);
  useDirty(dirty, mark);
  const text = query.trim().toLowerCase();
  const found = games.filter(g => `${g.title} ${g.platform} ${g.status}`.toLowerCase().includes(text));

  // Once saved, a file belongs to the Worker. Only discard uploads from this draft.
  useEffect(() => {
    if (saving || uploading) return;
    const uses = (list: Game[], url: string) => list.some(g => g.coverUrl === url || g.audioSrc === url);
    for (const [url, path] of drafts.current) {
      if (uses(saved, url)) drafts.current.delete(url);
      else if (!uses(games, url)) {
        drafts.current.delete(url);
        void request(path, { method: "DELETE" }).catch(() => {});
      }
    }
  }, [games, saved, saving, uploading]);

  function edit(patch: Partial<Game>) {
    update(current => current.map(g => g.id === selected ? { ...g, ...patch } : g));
  }

  function add() {
    const id = crypto.randomUUID();
    update([...games, {
      id, title: "", platform: "PC", status: "In rotation", mark: "", ink: "#c9ed49",
      note: "", order: games.length, featuredRank: null,
    }]);
    select(id);
    setQuery("");
    bringIntoView(editor.current!);
  }

  async function remove() {
    const remaining = games.filter(g => g.id !== selected);
    update(remaining);
    select(remaining[0].id);
  }

  function feature(rank: Game["featuredRank"], id: string) {
    const previous = games.find(g => g.id === id)!.featuredRank;
    update(games.map(g => g.id === id ? { ...g, featuredRank: rank }
      : g.featuredRank === rank ? { ...g, featuredRank: previous } : g));
  }

  async function upload(key: "coverUrl" | "audioSrc", file?: File) {
    if (!file) return;
    setUploading(key);
    await actions.run(async () => {
      if (file.size > 5 * 1024 * 1024) throw new Error("Choose a file up to 5 MiB.");
      const path = "/admin/media/" + crypto.randomUUID();
      const { url } = await request(path, { method: "PUT", body: file });
      drafts.current.set(url, path);
      edit({ [key]: url });
      return "Uploaded. Save the games to keep it.";
    });
    setUploading(undefined);
  }

  async function save() {
    const next = games.map((g, order) => ({ ...g, order }));
    setSaving(true);
    const ok = await actions.save("games", next, content => ({ ...content, games: next }));
    setSaving(false);
    if (!ok) return;
    // What was typed while it saved is a draft of its own.
    update(current => current === games ? next : current);
    setSaved(next);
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
      <Card title="All games" aside={<Badge>{text ? `${found.length} of ${games.length}` : games.length}</Badge>}>
        <div className="within"><Input type="search" aria-label="Find a game" placeholder="Find a game" value={query} onChange={event => setQuery(event.target.value)} /></div>
        <ul>{found.map((g, i) => <li className="entry" key={g.id}>
          <button className="item" aria-pressed={selected === g.id} onClick={() => { select(g.id); bringIntoView(editor.current!); }}>
            <Mark game={g} /><span>{g.title || "Untitled"}</span>{g.featuredRank && <Badge>#{g.featuredRank}</Badge>}
          </button>
          {!text && <Order name={g.title} index={i} count={games.length} move={to => update(moveItem(games, i, to))} />}
        </li>)}</ul>
        {!found.length && <p className="empty">No game matches “{query}”.</p>}
      </Card>
      <Card ref={editor} key={selected} title={game.title || "New game"}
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
    {dirty && <SaveBar verb="Save games" problem={problem} discard={() => {
      update(saved);
      if (!saved.some(g => g.id === selected)) select(saved[0].id);
    }} save={save} />}
  </>;
}
