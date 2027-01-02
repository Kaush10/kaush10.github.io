"use client";

import { useSyncExternalStore } from "react";
import { lockedByDefault } from "@/content/locks.mjs";
import { followRoutes, inOrder, liveOrder, liveRoutes, lockRoute, type ListOrder, type LockChanges, type Placement } from "@/lib/site-auth";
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

/** Projects in the order the Console gave a list. Like the rest, the first paint follows the default, which is the order they come in. */
export function useOrdered<T extends { slug: string }>(list: keyof ListOrder, projects: T[]) {
  const live = useSyncExternalStore(followRoutes, liveOrder, none);
  return live ? inOrder(projects, live[list]) : projects;
}

/** Whether a project is only pictures. Behind its gate the Worker has already answered, so the article never shows first. */
export function useUnwritten(slug: string) {
  const live = useSyncExternalStore(followRoutes, liveRoutes, none);
  return !!(live ?? defaults)["project:" + slug]?.unwritten;
}

export function useLocked(slug: string) {
  const live = useSyncExternalStore(followRoutes, liveRoutes, none);
  return !!(live ?? defaults)["project:" + slug]?.locked;
}

export function useRooms() {
  const shown = useShown("showInNav");
  return ROOMS.filter(({ href }) => shown(lockRoute(href)!));
}
