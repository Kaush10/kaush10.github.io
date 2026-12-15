import { useEffect, useState } from "react";

const endpoint = process.env.NEXT_PUBLIC_SPOTIFY_API_URL;
export const sleeve = "/world/dusk.svg";
const preview = {
  status: "Preview",
  title: "Afterglow",
  artist: "Courtyard sessions",
  album: "",
  art: sleeve,
  url: "",
};

async function readTrack(url: string, signal: AbortSignal) {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error("Playback unavailable");
  const track = await response.json();
  if (
    typeof track?.isPlaying !== "boolean" ||
    ![track.title, track.artist, track.album].every((s) => typeof s === "string" && s) ||
    typeof track.trackUrl !== "string" ||
    !track.trackUrl.startsWith("https://open.spotify.com/")
  ) {
    throw new Error("Invalid track");
  }
  return {
    status: track.isPlaying ? "Live" : "Last played",
    title: String(track.title),
    artist: String(track.artist),
    album: String(track.album),
    url: String(track.trackUrl),
    art:
      typeof track.albumArtUrl === "string" && track.albumArtUrl.startsWith("https://i.scdn.co/")
        ? String(track.albumArtUrl)
        : sleeve,
  };
}

export function useMusic() {
  const [music, setMusic] = useState(preview);
  useEffect(() => {
    if (!endpoint) return;
    const controller = new AbortController();
    async function poll(url: string) {
      const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(12000)]);
      try {
        const track = await readTrack(url, signal);
        if (!signal.aborted) setMusic(track);
      } catch {
        if (!controller.signal.aborted) setMusic({ ...preview, status: "Offline · Preview" });
      }
    }
    poll(endpoint);
    const timer = setInterval(() => poll(endpoint), 30000);
    return () => {
      clearInterval(timer);
      controller.abort();
    };
  }, []);
  return music;
}
