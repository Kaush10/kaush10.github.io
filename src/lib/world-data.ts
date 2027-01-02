import type seed from "@/content/games.json";
import { validLinks } from "@/content/article-links.mjs";
import type { Project } from "@/content/projects";
import type { ArticleCopy } from "@/components/admin/github-publish";

export const siteApi = process.env.NEXT_PUBLIC_SITE_ADMIN_API_URL?.replace(/\/+$/, "");
const spotifyApi = process.env.NEXT_PUBLIC_SPOTIFY_API_URL?.replace(/\/+$/, "");

export type Game = Omit<(typeof seed)[number], "featuredRank"> & {
  featuredRank: 1 | 2 | 3 | null;
  coverUrl?: string | null;
  audioSrc?: string | null;
};
export type Playlist = {
  id: string;
  name: string;
  description: string;
  trackCount: number;
  coverUrl: string | null;
  spotifyUrl: string;
};
export type Rack = { pinned: string[]; hidden: string[]; order: string[] };
export type WorldContent = {
  updatedAt: string | null;
  games: Game[];
  articles: Record<string, ArticleCopy>;
  playlistsConfig: Rack;
};

export function mergeGamesWithOverrides(games: Game[] = []): Game[] {
  return [...games].sort((a, b) => a.order - b.order);
}

export function mergeArticleCopy(project: Project, copy?: ArticleCopy): Project {
  if (!copy) return project;
  const { title, summary, lead } = copy;
  return {
    ...project, title, summary, lead,
    links: copy.links ?? project.links,
    closing: copy.closing ?? project.closing,
    // A frame added to the site after the copy was saved keeps the repository's words.
    frames: project.frames.map((frame, i) => {
      if (i >= copy.frames.length) return frame;
      const { caption, heading, paragraphs } = copy.frames[i];
      return { ...frame, caption, heading, paragraphs };
    }),
  };
}

const strings = (values: unknown) => Array.isArray(values) && values.every(value => typeof value === "string");
const section = (value: ArticleCopy["closing"]) => typeof value?.heading === "string" && strings(value.paragraphs);

function media(value?: string | null) {
  if (value == null) return true;
  if (typeof value !== "string" || !value.trim() || value.length > 2048) return false;
  if (!value.startsWith("/") && !URL.canParse(value)) return false;
  const base = "https://kaushrajesh.com";
  if (!URL.canParse(value, base)) return false;
  const url = new URL(value, base);
  return url.protocol === "https:" || (url.protocol === "http:" && url.hostname === "localhost");
}

const unique = (values: string[]) => new Set(values).size === values.length;

export function parseWorldContent(data: WorldContent) {
  const rack = data?.playlistsConfig;
  if (!strings(rack?.pinned) || !strings(rack?.hidden) || !strings(rack?.order)
    || (data.updatedAt !== null && typeof data.updatedAt !== "string")
    || !Array.isArray(data.games) || data.games.length > 200 || !data.games.every(game =>
      game && strings([game.id, game.title, game.platform, game.status, game.note, game.ink, game.mark])
      && /^[a-z0-9-]+$/.test(game.id) && game.title.trim() && game.mark.trim() && game.mark.length <= 3
      && /^#[a-f0-9]{6}$/i.test(game.ink)
      && Number.isSafeInteger(game.order) && [null, 1, 2, 3].includes(game.featuredRank)
      && media(game.coverUrl) && media(game.audioSrc))
    || !unique(data.games.map(game => game.mark)) || !unique(data.games.map(game => game.id))
    || !data.articles || typeof data.articles !== "object" || Array.isArray(data.articles)
    || !Object.values(data.articles).every(copy => copy && strings([copy.title, copy.summary, copy.lead])
      && (copy.links === undefined || validLinks(copy.links))
      && Array.isArray(copy.frames) && copy.frames.every(frame => section(frame) && typeof frame.caption === "string")
      && (copy.closing === undefined || section(copy.closing)))) {
    throw new Error("World content unavailable.");
  }
  return data;
}

export async function fetchWorldContent(): Promise<WorldContent> {
  if (siteApi) {
    const response = await fetch(siteApi + "/content", { cache: "no-store", signal: AbortSignal.timeout(10000) });
    if (!response.ok) {
      void response.body?.cancel().catch(() => {});
      throw new Error("World content unavailable.");
    }
    return parseWorldContent(await response.json());
  }
  const { default: seed } = await import("@/content/games.json");
  return {
    updatedAt: null, games: mergeGamesWithOverrides(seed as Game[]), articles: {},
    playlistsConfig: { pinned: [], hidden: [], order: [] },
  };
}

export async function fetchPublicPlaylists(signal?: AbortSignal): Promise<Playlist[]> {
  if (!spotifyApi) return [];
  const response = await fetch(spotifyApi + "/playlists", { signal: signal ?? AbortSignal.timeout(12000) });
  const result = await response.json();
  if (!response.ok) throw new Error(result?.error || "Spotify unavailable.");
  if (!Array.isArray(result?.playlists) || !result.playlists.every((list: Playlist) =>
    typeof list?.id === "string" && /^[a-zA-Z0-9]+$/.test(list.id) && typeof list.name === "string" && list.name.trim()
    && typeof list.description === "string" && Number.isSafeInteger(list.trackCount) && list.trackCount >= 0
    && media(list.coverUrl) && list.spotifyUrl === "https://open.spotify.com/playlist/" + list.id)
    || !unique(result.playlists.map((list: Playlist) => list.id))) {
    throw new Error("Invalid playlist response.");
  }
  return result.playlists;
}
