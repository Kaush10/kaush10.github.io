import { useEffect, useMemo, useState } from "react";
import { useWorldContent } from "@/components/useWorldContent";
import seed from "@/content/games.json";
import { fetchPublicPlaylists, mergeGamesWithOverrides, siteApi, type Game, type Playlist, type Rack } from "@/lib/world-data";
import { createTimeoutSignal, hasFeed } from "./music";
import { artifacts } from "./plaques";

export type { Game };

/** What the monitor shows for one project. Built on the server, so the room does not ship every case study. */
export type Entry = {
  slug: string;
  title: string;
  summary: string;
  kind: string;
  meta: string;
  href: string;
  cta: string;
  link?: { label: string; href: string };
  /** A picture of the project, or none for a page about a person. */
  hero?: string;
};

export type Track = { title: string; artist: string };
export type Disc = {
  id: string;
  name: string;
  description: string;
  /** Null on a preview disc: nothing real to count, link to or list. */
  count: number | null;
  cover: string | null;
  url: string | null;
};

export const RACK_SLOTS = 8;

/** Blank discs for a build without a playlist feed. They say so, and claim nothing. */
export const previewDiscs: Disc[] = artifacts.music.previews.map(({ id, name, description }) => ({
  id, name, description, count: null, cover: null, url: null,
}));

/** Paper, lettering and two inks for each pressing in the series. */
const PRESSINGS = [
  ["#16233f", "#f3e6cf", "#f3b04a", "#e4572e"],
  ["#e6dac2", "#1d2530", "#2f7f86", "#d8572a"],
  ["#70262a", "#f6dfc0", "#f2a541", "#2b1622"],
  ["#dde2da", "#1c2a2a", "#355c5a", "#e0a030"],
  ["#e2a23a", "#2a1a16", "#b33a22", "#f6ead2"],
  ["#213029", "#efe3cb", "#86a873", "#e58b57"],
  ["#ede1d0", "#2d1f1a", "#8a5a3c", "#cf5f3a"],
  ["#2a2346", "#f2e3d6", "#8f7ae0", "#f08a6a"],
] as const;

/** The sleeve of a disc without artwork: its number in the series and its colours. It depends on the id only, so it never changes. */
export function pressing(id: string) {
  const place = previewDiscs.findIndex((disc) => disc.id === id);
  let hash = 7;
  for (const letter of id) hash = (hash * 31 + letter.charCodeAt(0)) >>> 0;
  const number = (place < 0 ? hash : place) % PRESSINGS.length;
  return { number, colors: PRESSINGS[number] };
}

function onHost(value: unknown, allowed: RegExp) {
  if (typeof value !== "string" || !URL.canParse(value)) return null;
  const { protocol, hostname } = new URL(value);
  return protocol === "https:" && allowed.test(hostname) ? value : null;
}
const SPOTIFY = /^open\.spotify\.com$/;
const ARTWORK = /(^|\.)(scdn\.co|spotifycdn\.com)$/;

/** Descriptions arrive as HTML text. Turn the entities back into characters and drop any tag. */
export function plainText(html: string) {
  const names: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
  return html
    .replace(/<[^>]*>/g, "")
    .replace(/&(?:#(\d{1,7})|#x([\da-f]{1,6})|(\w+));/gi, (whole, decimal, hex, name) => {
      const code = decimal ? Number(decimal) : hex ? parseInt(hex, 16) : 0;
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : Object.hasOwn(names, name) ? names[name] : whole;
    })
    .trim();
}

/** Playlists as discs, in the order the rack was arranged: pinned ones first, hidden ones left out. */
export function arrange(lists: Playlist[], rack: Rack): Disc[] {
  const discs = lists.flatMap((list): Disc[] => {
    const url = onHost(list?.spotifyUrl, SPOTIFY);
    if (!url || typeof list.id !== "string" || typeof list.name !== "string" || !list.name.trim()) return [];
    return [{
      id: list.id,
      name: plainText(list.name),
      description: plainText(typeof list.description === "string" ? list.description : ""),
      count: Number.isFinite(list.trackCount) ? list.trackCount : null,
      cover: onHost(list.coverUrl, ARTWORK),
      url,
    }];
  });
  const place = new Map(rack.order.map((id, i) => [id, i]));
  const rank = ({ id }: Disc) => (rack.pinned.includes(id) ? 0 : 1e6) + (place.get(id) ?? 1e5);
  return discs.filter(({ id }) => !rack.hidden.includes(id)).sort((a, b) => rank(a) - rank(b));
}

/** The first few songs on a playlist. */
export async function fetchTracks(id: string, signal: AbortSignal): Promise<Track[]> {
  const root = process.env.NEXT_PUBLIC_SPOTIFY_API_URL?.replace(/\/+$/, "");
  const response = await fetch(`${root}/playlists/${encodeURIComponent(id)}/tracks`, { signal });
  if (!response.ok) {
    void response.body?.cancel().catch(() => {});
    throw new Error("Tracks unavailable");
  }
  const { tracks } = await response.json();
  if (!Array.isArray(tracks)) throw new Error("Invalid tracks");
  return tracks.flatMap((track) => typeof track?.title === "string" && typeof track.artist === "string"
    ? [{ title: track.title, artist: track.artist }] : []);
}

const bundledGames = mergeGamesWithOverrides(seed as Game[]);

/** Both the rack and a disc's songs belong to the view that requested them. */
export function requestList<T>(read: (signal: AbortSignal) => Promise<T[]>, show: (rows: T[]) => void) {
  const controller = new AbortController();
  const { signal, cleanup } = createTimeoutSignal(controller.signal, 12000);
  read(signal).then(rows => {
    if (!signal.aborted) show(rows);
  }, () => {}).finally(cleanup);
  return () => controller.abort();
}

/** A configured rack may hide playlists. Wait for its first good read. */
export function discsFor(lists: Playlist[], rack?: Rack) {
  if (siteApi && !rack) return previewDiscs;
  const real = arrange(lists, rack ?? { pinned: [], hidden: [], order: [] });
  return real.length ? real : previewDiscs;
}

/** Games and playlists. The bundled ones are there at once, saved ones replace them when they arrive. */
export function useCatalog() {
  const saved = useWorldContent();
  const overrides = saved?.games;
  const rack = saved?.playlistsConfig;
  const [lists, setLists] = useState<Playlist[]>([]);
  useEffect(() => {
    if (!hasFeed) return;
    return requestList(fetchPublicPlaylists, setLists);
  }, []);
  const games = useMemo(() => overrides?.length ? mergeGamesWithOverrides(overrides) : bundledGames, [overrides]);
  const discs = useMemo(() => discsFor(lists, rack), [lists, rack]);
  return { games, discs };
}

/** The clips a visitor can hear, by the mark on the case. */
export const clipsOf = (games: Game[]) =>
  Object.fromEntries(games.flatMap(({ mark, audioSrc }) => (audioSrc ? [[mark, audioSrc]] : []))) as Record<string, string>;

/** First, second and third place. */
export const topThree = (games: Game[]) =>
  ([1, 2, 3] as const).map((rank) => games.find(({ featuredRank }) => featuredRank === rank)).filter((game) => game !== undefined);
