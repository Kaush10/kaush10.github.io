import { articles } from "@/content/article-copy.mjs";

const titles: Record<string, string> = Object.fromEntries(Object.entries(articles).map(([slug, copy]) => ["project:" + slug, copy.title]));

/** What a lock's route is called: an article's title, or the room's name. */
export const routeTitle = (route: string) => titles[route] ?? route[0].toUpperCase() + route.slice(1);

export const date = (value: string) => new Date(value).toLocaleDateString("en-US", { dateStyle: "medium" });
export const dateTime = (value: string) => new Date(value).toLocaleString("en-US", {
  month: "short", day: "numeric", hour: "numeric", minute: "2-digit",
});
