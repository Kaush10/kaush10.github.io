"use client";

import { type ReactNode, useSyncExternalStore } from "react";
import { lockedByDefault } from "@/content/locks.mjs";
import { followRoutes, liveRoutes, lockRoute, type LockChanges, type Placement } from "@/lib/site-auth";
import { ROOMS } from "./rooms";

const defaults: LockChanges = lockedByDefault;
const none = () => undefined;

/**
 * Asks whether a page is listed in a place. The exported HTML and the first paint
 * follow the defaults, so a hidden page never shows on its way out. The Worker's
 * answer then hides or reveals the rest, without a build.
 */
export function useShown(place: Placement) {
  const live = useSyncExternalStore(followRoutes, liveRoutes, none);
  return (route: string) => (live ?? defaults)[route]?.[place] !== false;
}

/** Whether a project is only pictures. Behind its gate the Worker has already answered, so the article never shows first. */
export function useUnwritten(slug: string) {
  const live = useSyncExternalStore(followRoutes, liveRoutes, none);
  return !!(live ?? defaults)["project:" + slug]?.unwritten;
}

export function useRooms() {
  const shown = useShown("showInNav");
  return ROOMS.filter(({ href }) => shown(lockRoute(href)!));
}

/** One entry of a list that is written on the server. */
export function Listed({ route, place, children }: { route: string; place: Placement; children: ReactNode }) {
  return useShown(place)(route) && children;
}
