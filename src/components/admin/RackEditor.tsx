import Image from "next/image";
import { useEffect, useState } from "react";
import { fetchPublicPlaylists, type Playlist, type Rack } from "@/lib/world-data";
import type { Actions } from "./Studio";
import { moveItem, Order } from "./Order";

export function RackEditor({ initial, actions }: { initial: Rack; actions: Actions }) {
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [notice, setNotice] = useState("Loading Spotify…");
  const [rack, update] = useState(initial);

  useEffect(() => {
    fetchPublicPlaylists().then(lists => {
      setPlaylists(lists);
      setNotice(lists.length ? "" : "No public playlists found. Check the Spotify Worker URL and playlist visibility.");
    }).catch(error => setNotice(error.message));
  }, []);

  const byId = new Map(playlists.map(p => [p.id, p]));
  const order = [...new Set([...rack.order, ...byId.keys()])].filter(id => byId.has(id));

  function toggle(id: string, key: "pinned" | "hidden") {
    const other = key === "pinned" ? "hidden" : "pinned";
    const current = rack[key];
    update({
      ...rack, [other]: rack[other].filter(item => item !== id),
      [key]: current.includes(id) ? current.filter(item => item !== id) : [...current, id],
    });
  }

  return <>
    <div className="heading">
      <h1>Spotify CD rack</h1>
      <button className="primary" disabled={!order.length} onClick={() => actions.save("playlists", {
        order, hidden: order.filter(id => rack.hidden.includes(id)), pinned: order.filter(id => rack.pinned.includes(id)),
      })}>Save rack</button>
    </div>
    {notice ? <p>{notice}</p> : <article>
      <div className="bar"><small>Public playlists / {order.length}</small><p>Pin for the front row</p></div>
      {order.map((id, i) => {
        const playlist = byId.get(id)!;
        const hidden = rack.hidden.includes(id);
        return <div className="row playlist" key={id}>
          {playlist.coverUrl ? <Image unoptimized width={64} height={64} src={playlist.coverUrl} alt="" /> : <b>♫</b>}
          <a href={playlist.spotifyUrl} target="_blank" rel="noreferrer">{playlist.name} ↗<p>{playlist.trackCount} tracks</p></a>
          <button aria-pressed={rack.pinned.includes(id)} onClick={() => toggle(id, "pinned")}>{rack.pinned.includes(id) ? "Pinned" : "Pin"}</button>
          <button aria-pressed={!hidden} onClick={() => toggle(id, "hidden")}>{hidden ? "Hidden" : "Visible"}</button>
          <Order name={playlist.name} index={i} count={order.length} move={to => update({ ...rack, order: moveItem(order, i, to) })} />
        </div>;
      })}
    </article>}
  </>;
}
