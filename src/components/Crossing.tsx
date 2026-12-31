"use client";

import { useReducedMotion } from "./useReducedMotion";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { type ComponentProps, type ReactNode, createContext, useContext, useEffect, useLayoutEffect, useState } from "react";

/** `closing`: the room being left is going dark. `dark`: the veil is down until the next room is up. */
type Phase = "open" | "closing" | "dark";
type Leave = () => Promise<unknown>;

const VEIL_MS = 240;

const CrossingContext = createContext<{ crossed: boolean; cross: (href: string, leave?: Leave) => void }>(null!);

/** Whether this visit has already been in another room, so this one was entered from the dark. */
export const useCrossed = () => useContext(CrossingContext).crossed;

/**
 * Carries a visitor between `/` and `/about/` without loading a page. The room
 * being left goes dark its own way, a black veil settles over it, the router
 * swaps the rooms underneath, and the veil lifts.
 */
export function Crossing({ children }: { children: ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const [phase, setPhase] = useState<Phase>("open");
  const [entry] = useState(path);
  const [crossed, setCrossed] = useState(false);
  if (!crossed && path !== entry) setCrossed(true);

  const cross = async (href: string, leave?: Leave) => {
    if (phase !== "open") return;
    setPhase("closing");
    await leave?.();
    setPhase("dark");
    await new Promise((done) => setTimeout(done, VEIL_MS));
    router.push(href);
  };

  // The new room is in place. It gets a frame to paint before the veil lifts.
  useLayoutEffect(() => {
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => setPhase("open"));
    });
    return () => cancelAnimationFrame(frame);
  }, [path]);

  // After a deploy the router falls back to loading the page. Coming back to this one would find it dark.
  useEffect(() => {
    if (phase === "open") return;
    const revive = (e: PageTransitionEvent) => { if (e.persisted) location.reload(); };
    window.addEventListener("pageshow", revive);
    return () => window.removeEventListener("pageshow", revive);
  }, [phase]);

  return (
    <CrossingContext value={{ crossed, cross }}>
      {children}
      <div aria-hidden data-phase={phase} className="veil" />
    </CrossingContext>
  );
}

/** A link between the two rooms. `leave` takes the current one into the dark first. */
export function CrossingLink({ leave, href, ...props }: Omit<ComponentProps<typeof Link>, "href"> & { href: string; leave?: Leave }) {
  const { cross } = useContext(CrossingContext);
  const path = usePathname();
  const reduceMotion = useReducedMotion();
  return (
    <Link
      {...props}
      href={href}
      // The export writes prefetched segments where the router doesn't look for them, which 404s.
      prefetch={false}
      onNavigate={(e) => {
        if (reduceMotion || href === path) return;
        e.preventDefault();
        cross(href, leave);
      }}
    />
  );
}
