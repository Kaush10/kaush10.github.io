import type { MetadataRoute } from "next";
import { ROOMS } from "@/components/rooms";
import { routeDefaults } from "@/content/locks.mjs";
import { person } from "@/content/person";
import { lockRoute, publicPage } from "@/lib/site-auth";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  const open = ROOMS.map(({ href }) => lockRoute(href)!).filter((route) => !routeDefaults(route).locked);
  return [person.url, ...open.map(publicPage)].map((url) => ({ url }));
}
