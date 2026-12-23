import seed from "@/content/games.json";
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

export function mergeGamesWithOverrides(games?: Game[]): Game[] {
  return [...(games ?? seed as Game[])].sort((a, b) => a.order - b.order);
}

export function mergeArticleCopy(project: Project, copy?: ArticleCopy): Project {
  if (!copy || copy.frames.length !== project.frames.length) return project;
  const { title, summary, lead, closing } = copy;
  return {
    ...project, title, summary, lead, closing,
    frames: project.frames.map((frame, i) => {
      const { caption, heading, paragraphs } = copy.frames[i];
      return { ...frame, caption, heading, paragraphs };
    }),
  };
}

export async function fetchWorldContent(): Promise<WorldContent> {
  if (siteApi) {
    const response = await fetch(siteApi + "/content", { signal: AbortSignal.timeout(10000) });
    if (!response.ok) throw new Error("World content unavailable.");
    return response.json();
  }
  return {
    updatedAt: null, games: mergeGamesWithOverrides(), articles: {},
    playlistsConfig: { pinned: [], hidden: [], order: [] },
  };
}

export async function fetchPublicPlaylists(): Promise<Playlist[]> {
  if (!spotifyApi) return [];
  const response = await fetch(spotifyApi + "/playlists", { signal: AbortSignal.timeout(12000) });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Spotify unavailable.");
  if (!Array.isArray(result.playlists)) throw new Error("Invalid playlist response.");
  return result.playlists;
}
