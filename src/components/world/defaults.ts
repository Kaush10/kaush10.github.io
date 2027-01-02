import seed from "@/content/games.json";
import { siteApi, spotifyApi } from "@/lib/site-api";
import type { Game } from "@/lib/world-data";
import type { Disc } from "./catalog";
import type { Deck, MusicTrack } from "./music";
import { artifacts } from "./plaques";

export const hasFeed = Boolean(spotifyApi);
export const hasSiteApi = Boolean(siteApi);
export const sleeve = "/world/dusk.svg";

const idle: MusicTrack = {
  state: "idle",
  title: artifacts.music.states.fallbackTitle,
  artist: hasFeed ? artifacts.music.states.fallbackArtist : "",
  album: "",
  art: sleeve,
  url: "",
};

export const restingDeck: Deck = { track: idle, spinning: false };

export const previewDiscs: Disc[] = artifacts.music.previews.map(({ id, name, description }) => ({
  id, name, description, count: null, cover: null, url: null,
}));

export const bundledGames: Game[] = [...(seed as Game[])].sort((a, b) => a.order - b.order);

export const clipsOf = (games: Game[]) =>
  Object.fromEntries(games.flatMap(({ mark, audioSrc }) => (audioSrc ? [[mark, audioSrc]] : []))) as Record<string, string>;
