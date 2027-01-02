"use client";

import { type MotionValue, animate, easeInOut, useMotionValue, useTransform } from "motion/react";
import { type ComponentProps, type ReactNode, createContext, useCallback, useContext, useLayoutEffect, useMemo, useRef, useState } from "react";
import { CrossingLink } from "@/components/Crossing";
import { warmHero } from "@/components/room/hero-warm";
import { SiteHeader } from "@/components/SiteHeader";
import { useReducedMotion } from "@/components/useReducedMotion";

type Styles = Record<string, MotionValue<number> | MotionValue<string>>;

export type Landing = {
  progress: MotionValue<number>;
  presence: MotionValue<number>;
  bar: Styles;
  face: Styles;
  name: ReactNode;
  goHome: () => void;
  leave: () => Promise<unknown>;
};

const WHOLE = [0.26, 0.74] as const;
const LEAP = 0.2;
const TETHER = { duration: 0.3, ease: "linear" } as const;

const BarContext = createContext<{
  land: (landing: Landing | null) => void;
  leave: () => Promise<unknown>;
  visit: (href: string) => boolean;
}>(null!);

export const useLand = () => useContext(BarContext).land;

export const visibilityOf = (opacity: number): string => (opacity > 0 ? "visible" : "hidden");

function bind(element: HTMLElement, styles: Styles) {
  const undo = Object.entries(styles).map(([name, value]) => {
    const write = () => element.style.setProperty(name, String(value.get()));
    write();
    const stop = value.on("change", write);
    return () => {
      stop();
      element.style.removeProperty(name);
    };
  });
  return () => undo.forEach((stop) => stop());
}

function mark(link?: HTMLElement) {
  document.querySelector("[data-going]")?.removeAttribute("data-going");
  if (link) link.dataset.going = "";
}

export function RoomLink({ href, ...props }: ComponentProps<"a"> & { href: string }) {
  const { leave, visit } = useContext(BarContext);
  if (href === "/" || href === "/about/") return <CrossingLink {...props} href={href} leave={leave} onPointerEnter={href === "/about/" ? warmHero : undefined} />;
  return (
    <a
      {...props}
      href={href}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        if (!visit(href)) return;
        e.preventDefault();
        mark(e.currentTarget);
      }}
    />
  );
}

export function HorizonBar({ children }: { children: ReactNode }) {
  const reduceMotion = useReducedMotion();
  const [landing, land] = useState<Landing | null>(null);
  const bar = useRef<HTMLElement>(null);
  const at = useMotionValue(0);
  const tether = useMotionValue(0);
  const bound = useRef("");
  const leaving = useRef(false);

  const place = useTransform(() => {
    const edge = WHOLE[at.get() < 0.5 ? 0 : 1];
    return edge + (at.get() - edge) * tether.get();
  });
  const othersWidth = useMotionValue(0);
  const opacity = useTransform(place, [0.26, 0.33, 0.67, 0.74], [1, 0, 0, 1]);
  const visibility = useTransform(opacity, visibilityOf);
  const slide = useTransform(place, [0.3, 0.48, 0.52, 0.7], [0, 1, 1, 0], { ease: easeInOut });
  const transform = useTransform(() => `translateX(${othersWidth.get() * (reduceMotion ? Number(opacity.get() === 0) : slide.get())}px)`);

  useLayoutEffect(() => {
    const nav = bar.current!.querySelector("nav")!;
    const others = nav.querySelector("span")!;
    const observer = new ResizeObserver(([entry]) => othersWidth.set(entry.contentRect.width));
    observer.observe(others);
    const release = [bind(nav, { transform }), bind(others, { opacity, visibility })];
    return () => {
      observer.disconnect();
      release.forEach((stop) => stop());
    };
  }, [opacity, othersWidth, transform, visibility]);

  const pull = useCallback(async (to: 0 | 1) => {
    if (reduceMotion) tether.jump(to);
    else await animate(tether, to, TETHER);
  }, [reduceMotion, tether]);

  useLayoutEffect(() => {
    leaving.current = false;
    bound.current = "";
    if (!landing) {
      pull(0);
      return;
    }
    const { progress, presence } = landing;
    const follow = (p: number) => {
      const leapt = Math.abs(p - at.get()) > LEAP;
      at.set(p);
      if (leaving.current) return;
      if (p <= WHOLE[0] || p >= WHOLE[1]) tether.jump(1);
      else if (leapt) {
        tether.jump(0);
        pull(1);
      }
    };
    const arrive = (shown: number) => {
      if (shown && !leaving.current && !tether.get() && Math.abs(at.get() - 0.5) < 0.01) pull(1);
    };
    at.set(progress.get());
    follow(progress.get());
    arrive(presence.get());
    const revive = (e: PageTransitionEvent) => {
      if (!e.persisted) return;
      leaving.current = false;
      bound.current = "";
      mark();
      pull(1);
    };
    window.addEventListener("pageshow", revive);
    const release = [
      progress.on("change", follow),
      presence.on("change", arrive),
      bind(bar.current!, landing.bar),
      bind(bar.current!.firstElementChild as HTMLElement, landing.face),
      () => window.removeEventListener("pageshow", revive),
    ];
    return () => release.forEach((stop) => stop());
  }, [at, landing, pull, tether]);

  const context = useMemo(() => {
    const whole = () => opacity.get() === 1 && slide.get() === 0;
    return {
      land,
      leave: async () => {
        leaving.current = true;
        bound.current = "";
        mark();
        if (whole()) tether.jump(0);
        await Promise.all([landing?.leave(), pull(0)]);
      },
      visit: (href: string) => {
        if (reduceMotion || whole()) return false;
        const waiting = bound.current;
        leaving.current = true;
        bound.current = href;
        if (!waiting) pull(0).then(() => requestAnimationFrame(() => { if (bound.current) location.assign(bound.current); }));
        return true;
      },
    };
  }, [landing, opacity, pull, reduceMotion, slide, tether]);

  return (
    <BarContext value={context}>
      <SiteHeader
        ref={bar}
        as={RoomLink}
        name={landing?.name}
        onHome={landing ? (e) => {
          e.preventDefault();
          landing.goHome();
        } : undefined}
      />
      {children}
    </BarContext>
  );
}
