"use client";

import { useEffect, useState } from "react";
import { fetchWorldContent, siteApi, type WorldContent } from "@/lib/world-data";

/** The articles edited in the Console, by slug. They are read again whenever the page comes back into view. */
export function useArticles() {
  const [articles, setArticles] = useState<WorldContent["articles"]>({});
  useEffect(() => {
    if (!siteApi) return;
    let latest = 0;
    const refresh = () => {
      const read = ++latest;
      fetchWorldContent().then((content) => {
        if (read === latest) setArticles(content.articles);
      }).catch(() => {});
    };
    const visible = () => { if (!document.hidden) refresh(); };
    const restored = (event: PageTransitionEvent) => { if (event.persisted) refresh(); };
    refresh();
    document.addEventListener("visibilitychange", visible);
    window.addEventListener("pageshow", restored);
    return () => {
      latest++;
      document.removeEventListener("visibilitychange", visible);
      window.removeEventListener("pageshow", restored);
    };
  }, []);
  return articles;
}
