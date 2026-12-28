import Image from "next/image";
import { useEffect, useEffectEvent, useOptimistic, useRef, useState } from "react";
import { Icon } from "@/components/console/icons";
import { Button, Card, Count, Search, Status } from "@/components/console/ui";
import { explain, unreachable } from "@/lib/site-auth";
import { fetchPublicPlaylists, type Playlist, type Rack } from "@/lib/world-data";
import { useNarrow } from "./Narrow";
import { moveItem, Order } from "./Order";
import { reach, spotify, type Answer } from "./Overview";
import { SaveBar, useDirty } from "./SaveBar";
import type { Actions, Session } from "./Studio";

export const readPlaylists = (signal: AbortSignal) =>
  fetchPublicPlaylists(AbortSignal.any([signal, AbortSignal.timeout(12000)]));

async function diagnose(error: unknown, signal: AbortSignal) {
  if (unreachable(error)) return "No answer";
  const words = error instanceof SyntaxError ? "The answer wasn’t a list of playlists." : explain(error);
  // The error has the Worker's words but not its status, which is asked for again. By then it may be well.
  const { tone, text } = await reach({ url: spotify + "/playlists", method: "GET" }, signal);
  return tone === "red" ? `${words} · Follow-up check (${text})` : words;
}

export function RackEditor({ session, actions, mark }: { session: Session; actions: Actions; mark(dirty: boolean): void }) {
  const { auth, content: { playlistsConfig: initial } } = session;
  const [feed, setFeed] = useState<{ auth: Session["auth"]; lists: Playlist[] }>();
  /** Why they aren't here, until they are. */
  const [failure, setFailure] = useState<Answer>();
  const latest = useRef<AbortController>(null);
  const [draft, update] = useState<Rack>();
  const [saving, setSaving] = useOptimistic(false);
  const rack = draft ?? initial;

  /** Resolves to whether the playlists came. */
  async function load() {
    latest.current?.abort();
    const { signal } = latest.current = new AbortController();
    try {
      const lists = await readPlaylists(signal);
      if (signal.aborted) return;
      // The banner leaves with its button, so a keyboard goes on from the title.
      if (document.activeElement?.closest(".rack .banner")) document.querySelector<HTMLElement>(".rack h1")!.focus();
      setFeed({ auth, lists });
      setFailure(undefined);
      return true;
    } catch (error) {
      const text = await diagnose(error, signal);
      if (!signal.aborted) setFailure({ tone: "red", text });
    }
  }
  const first = useEffectEvent(load);
  useEffect(() => {
    void first();
    return () => latest.current?.abort();
  }, []);

  async function retry() {
    setFailure({ tone: "off", text: "Checking" });
    if (await load()) actions.notify("Playlists loaded from Spotify.");
  }

  const byId = new Map(feed?.lists.map(p => [p.id, p]));
  const all = [...new Set([...rack.order, ...initial.order, ...byId.keys(), ...initial.pinned, ...initial.hidden, ...rack.pinned, ...rack.hidden])];
  // Only a current list tells which playlists are gone. Without one a save keeps every saved ID.
  const order = failure || feed?.auth !== auth || !byId.size ? all : all.filter(id => byId.has(id));
  const nameOf = (id: string) => byId.get(id)?.name ?? id;
  const dirty = !!draft && (draft.order.join() !== initial.order.join()
    || draft.pinned.toSorted().join() !== initial.pinned.toSorted().join()
    || draft.hidden.toSorted().join() !== initial.hidden.toSorted().join());
  if (draft && !dirty && !saving) update(undefined);
  useDirty(dirty, mark);
  const { found, ...list } = useNarrow(order, {
    idOf: id => id,
    words: nameOf,
    filters: {
      Pinned: id => rack.pinned.includes(id),
      Hidden: id => rack.hidden.includes(id),
      Visible: id => !rack.hidden.includes(id),
    },
  });
  const notice = !failure && !feed ? "Loading playlists from Spotify…"
    : !failure && !order.length ? "No public playlists found. Check the Spotify Worker URL and playlist visibility."
    : !order.length ? "Nothing is saved for the rack yet."
    : !found.length && list.none("playlist");

  function toggle(id: string, key: "pinned" | "hidden") {
    const other = key === "pinned" ? "hidden" : "pinned";
    const current = rack[key];
    list.keep(id);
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
    {failure && <div className="banner">
      <Icon name="disc" />
      <div>
        <h2>Live Spotify playlists are temporarily unavailable</h2>
        <p>You can still edit and save the rack. Playlists show their ID until Spotify answers.</p>
        <Status role="status" tone={failure.tone} style={{ whiteSpace: "normal" }}>{failure.text}</Status>
      </div>
      {/* Not an action: while one is out, React holds back every switch and Save in the Console. */}
      <Button onClick={retry}>Retry</Button>
    </div>}
    <Card title="Playlists" note="Pinned ones stand in the front row." aside={<>
      <Search label="Find a playlist" value={list.query} onChange={list.search} />
      <Count found={found.length} of={order.length} />
    </>}>
      <div className="within">{list.pills}</div>
      {notice ? <p className="empty">{notice}</p> : <ul>{found.map((id, i) => {
        const playlist = byId.get(id);
        const name = nameOf(id);
        const pinned = rack.pinned.includes(id);
        const hidden = rack.hidden.includes(id);
        return <li className="playlist" key={id} data-hidden={hidden || undefined}>
          {playlist?.coverUrl ? <Image unoptimized width={44} height={44} src={playlist.coverUrl} alt="" /> : <b className="mark"><Icon name="disc" /></b>}
          <a href={"https://open.spotify.com/playlist/" + id} target="_blank" rel="noreferrer"><strong>{name}</strong><code>{playlist ? playlist.trackCount + " tracks" : "Saved playlist"}</code></a>
          <Button aria-pressed={pinned} onClick={() => toggle(id, "pinned")}>{pinned ? "Pinned" : "Pin"}</Button>
          <Button aria-pressed={!hidden} onClick={() => toggle(id, "hidden")}>{hidden ? "Hidden" : "Visible"}</Button>
          {list.whole && <Order name={name} index={i} count={order.length} move={to => update({ ...rack, order: moveItem(order, i, to) })} />}
        </li>;
      })}</ul>}
    </Card>
    {dirty && <SaveBar verb="Save rack" discard={() => update(undefined)} save={save} saving={saving} />}
  </>;
}
