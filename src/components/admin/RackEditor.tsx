import Image from "next/image";
import { useEffect, useOptimistic, useState } from "react";
import { Icon } from "@/components/console/icons";
import { Button, Card, Count, Search } from "@/components/console/ui";
import { fetchPublicPlaylists, type Playlist, type Rack } from "@/lib/world-data";
import { moveItem, Order } from "./Order";
import { SaveBar, useDirty } from "./SaveBar";
import type { Actions } from "./Studio";

export function RackEditor({ initial, actions, mark }: { initial: Rack; actions: Actions; mark(dirty: boolean): void }) {
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [notice, setNotice] = useState("Loading playlists from Spotify…");
  const [draft, update] = useState<Rack>();
  const [saving, setSaving] = useOptimistic(false);
  const rack = draft ?? initial;
  const [query, setQuery] = useState("");

  useEffect(() => {
    fetchPublicPlaylists().then(lists => {
      setPlaylists(lists);
      setNotice(lists.length ? "" : "No public playlists found. Check the Spotify Worker URL and playlist visibility.");
    }).catch(error => setNotice(error.message));
  }, []);

  const byId = new Map(playlists.map(p => [p.id, p]));
  const order = [...new Set([...rack.order, ...byId.keys()])].filter(id => byId.has(id));
  const dirty = !!draft && (draft.order.join() !== initial.order.join()
    || draft.pinned.toSorted().join() !== initial.pinned.toSorted().join()
    || draft.hidden.toSorted().join() !== initial.hidden.toSorted().join());
  if (draft && !dirty && !saving) update(undefined);
  useDirty(dirty, mark);
  const text = query.trim().toLowerCase();
  const found = order.filter(id => byId.get(id)!.name.toLowerCase().includes(text));

  function toggle(id: string, key: "pinned" | "hidden") {
    const other = key === "pinned" ? "hidden" : "pinned";
    const current = rack[key];
    update({
      ...rack, [other]: rack[other].filter(item => item !== id),
      [key]: current.includes(id) ? current.filter(item => item !== id) : [...current, id],
    });
  }

  async function save() {
    const next = { order, hidden: order.filter(id => rack.hidden.includes(id)), pinned: order.filter(id => rack.pinned.includes(id)) };
    setSaving(true);
    const ok = await actions.save("playlists", next, content => ({ ...content, playlistsConfig: next }));
    if (!ok) return;
    // What was changed while it saved is a draft of its own.
    update(current => current === draft ? undefined : current);
  }

  return <>
    <Card title="Playlists" note="Pinned ones stand in the front row." aside={<>
      <Search label="Find a playlist" value={query} onChange={setQuery} />
      <Count found={found.length} of={order.length} />
    </>}>
      {notice ? <p className="empty">{notice}</p> : !found.length ? <p className="empty">No playlist matches “{query}”.</p> : <ul>{found.map((id, i) => {
        const playlist = byId.get(id)!;
        const pinned = rack.pinned.includes(id);
        const hidden = rack.hidden.includes(id);
        return <li className="playlist" key={id} data-hidden={hidden || undefined}>
          {playlist.coverUrl ? <Image unoptimized width={44} height={44} src={playlist.coverUrl} alt="" /> : <b className="mark"><Icon name="disc" /></b>}
          <a href={playlist.spotifyUrl} target="_blank" rel="noreferrer"><strong>{playlist.name}</strong><code>{playlist.trackCount} tracks</code></a>
          <Button aria-pressed={pinned} onClick={() => toggle(id, "pinned")}>{pinned ? "Pinned" : "Pin"}</Button>
          <Button aria-pressed={!hidden} onClick={() => toggle(id, "hidden")}>{hidden ? "Hidden" : "Visible"}</Button>
          {!text && <Order name={playlist.name} index={i} count={order.length} move={to => update({ ...rack, order: moveItem(order, i, to) })} />}
        </li>;
      })}</ul>}
    </Card>
    {dirty && <SaveBar verb="Save rack" discard={() => update(undefined)} save={save} saving={saving} />}
  </>;
}
