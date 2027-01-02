"use client";

import { useEffect, useState } from "react";
import { siteApi } from "@/lib/site-api";
import type { WorldContent } from "@/lib/world-data";

/** Keep the last good read while a returning window checks for edits. */
export function useWorldContent() {
  const [saved, setSaved] = useState<WorldContent | null>();
  useEffect(() => {
    if (!siteApi) return;
    let latest = 0;
    const refresh = () => {
      const read = ++latest;
      import("@/lib/world-data").then(({ fetchWorldContent }) => fetchWorldContent()).then((content) => {
        if (read !== latest) return;
        // A focus check alone shouldn't rebuild the game covers or restock the rack.
        setSaved(previous => previous ? {
          ...content,
          games: JSON.stringify(previous.games) === JSON.stringify(content.games) ? previous.games : content.games,
          playlistsConfig: JSON.stringify(previous.playlistsConfig) === JSON.stringify(content.playlistsConfig)
            ? previous.playlistsConfig : content.playlistsConfig,
        } : content);
      }).catch(() => {
        if (read === latest) setSaved(previous => previous ?? null);
      });
    };
    let frame = 0;
    const visible = () => {
      cancelAnimationFrame(frame);
      if (!document.hidden) frame = requestAnimationFrame(refresh);
    };
    const restored = (event: PageTransitionEvent) => { if (event.persisted) visible(); };
    refresh();
    document.addEventListener("visibilitychange", visible);
    window.addEventListener("focus", visible);
    window.addEventListener("pageshow", restored);
    return () => {
      latest++;
      cancelAnimationFrame(frame);
      document.removeEventListener("visibilitychange", visible);
      window.removeEventListener("focus", visible);
      window.removeEventListener("pageshow", restored);
    };
  }, []);
  return siteApi ? saved : null;
}
