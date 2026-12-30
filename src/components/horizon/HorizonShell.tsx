"use client";

import { type MotionValue, animate, easeInOut, motion, transform, useMotionValue, useMotionValueEvent, useTransform } from "motion/react";
import { type ComponentProps, type Ref, useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
import { Arrow } from "@/components/Arrow";
import { CrossingLink, useCrossed } from "@/components/Crossing";
import { HomeMark } from "@/components/HomeMark";
import { ScrollRail } from "@/components/ScrollRail";
import { useReducedMotion } from "@/components/useReducedMotion";
import { spring } from "@/components/room/MorphLink";
import { warmHero } from "@/components/room/UnicornHero";
import { useOrdered, useRooms, useShown } from "@/components/useShown";
import { lockRoute } from "@/lib/site-auth";
import type { Preview } from "@/content/previews";
import type { Act } from "./act-engine";
import { useActScroll } from "./act-scroll";
import { HorizonCanvas } from "./HorizonCanvas";
import { ECLIPSE, INK, NARROWEST, PAPER_INK, darknessAt, frameWidth, litDistance, poseAt } from "./horizon-pose";
import { PreviewStrip } from "./PreviewStrip";

const INK_SOFT = "#7f7e79";
const EASE = [0.22, 1, 0.36, 1] as const;
const ABOUT = "/about/";
const STOPS = [
  { name: "01 Intro", label: "Act 1: Kaush Rajesh" },
  { name: "02 About", label: "Act 2: about and work" },
  { name: "03 Work", label: "Act 3: elsewhere and links" },
];

/**
 * The entry: a 3-act scroll over one sticky stage. Act 1 is the horizon
 * rising under the name, act 2 the eclipse with who he is and where to go, act 3
 * the light hanging from above with the work and the links.
 */
export function HorizonShell({ previews }: { previews: Preview[] }) {
  const trackRef = useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotion();
  // From /about/ the horizon opens in its own eclipse, and the words wait for the light.
  const crossed = useCrossed();
  const [fromDark] = useState(crossed && !reduceMotion);
  const { progress, goTo, goDark } = useActScroll(trackRef, reduceMotion, fromDark);
  const width = useFrameWidth();
  const presence = useMotionValue(fromDark ? 0 : 1);
  useEffect(() => {
    if (!fromDark) return;
    if (reduceMotion) {
      presence.set(1);
      return;
    }
    const arrival = animate(presence, 1, { delay: 0.55, duration: 0.6 });
    return () => arrival.stop();
  }, [fromDark, presence, reduceMotion]);

  /** The way to /about/: the words go out as the eclipse closes over whichever act this is. */
  const leave = async () => {
    warmHero();
    goDark();
    await Promise.all([
      animate(presence, 0, { duration: 0.3 }),
      new Promise<void>((closed) => {
        const check = (p: number) => {
          if (p <= ECLIPSE.start || p >= ECLIPSE.end) return;
          stop();
          closed();
        };
        const stop = progress.on("change", check);
        check(progress.get());
      }),
    ]);
  };

  return (
    <div ref={trackRef} className="acts">
      <div className="stage">
        <HorizonCanvas progress={progress} reduceMotion={reduceMotion} />
        <Header progress={progress} width={width} presence={presence} leave={leave} reduceMotion={reduceMotion} onHome={() => goTo(0)} />
        <ActOne progress={progress} reduceMotion={reduceMotion} />
        {/* Focus on a link in a hidden act brings that act into view. */}
        <ActTwo progress={progress} presence={presence} leave={leave} reduceMotion={reduceMotion} onFocusLink={() => goTo(1)} />
        <ActThree previews={previews} progress={progress} reduceMotion={reduceMotion} onFocusLink={() => goTo(2)} />
        <Rail progress={progress} width={width} presence={presence} reduceMotion={reduceMotion} onSeek={(act) => goTo(act as Act)} />
        <ScrollCue progress={progress} width={width} presence={presence} reduceMotion={reduceMotion} />
      </div>
      <StageEdges progress={progress} />
    </div>
  );
}

/** The scene's width in screen heights, measured when the screen changes. Asking on every frame would force a layout. */
function useFrameWidth() {
  const width = useMotionValue(NARROWEST);
  useEffect(() => {
    const measure = () => width.set(frameWidth(window.innerWidth / window.innerHeight));
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [width]);
  return width;
}

/** Ink over the light, paper over the dark body, at some points of the screen. */
function useInk(progress: MotionValue<number>, width: MotionValue<number>, points: readonly (readonly [number, number])[]) {
  return useTransform(useTransform(() => darknessAt(progress.get(), width.get(), points)), [0, 1], [INK, PAPER_INK]);
}

const TONES = { bone: "#eeeeea", night: "#090810" };

/** The colour of the scene where it meets the top (0) or the bottom (1) of the screen. */
function useTone(progress: MotionValue<number>, y: 0 | 1) {
  const toneAt = (p: number) => (litDistance(poseAt(p), 0, y) > 0 ? "bone" : "night");
  const [tone, setTone] = useState<keyof typeof TONES>(() => toneAt(progress.get()));
  useMotionValueEvent(progress, "change", (p) => setTone(toneAt(p)));
  return tone;
}

/**
 * Carries the scene past the screen's edges, into the browser's own bars. An
 * iPhone colours each bar from what is fixed to that edge, but looks only once
 * per element, so a new tone has to be a new strip (hence the keys). Older
 * ones, and Android, read theme-color. What shows past the page on an
 * overscroll is the page's own background, which horizon.css takes from here.
 */
function StageEdges({ progress }: Pick<ActProps, "progress">) {
  const top = useTone(progress, 0);
  const bottom = useTone(progress, 1);
  useEffect(() => {
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", TONES[top]);
    document.querySelector(".horizon-header")?.setAttribute("data-tone", top);
  }, [top]);
  useEffect(() => {
    document.documentElement.dataset.horizonBottom = bottom;
  }, [bottom]);
  useEffect(() => () => {
    document.querySelector(".horizon-header")?.removeAttribute("data-tone");
    delete document.documentElement.dataset.horizonBottom;
  }, []);
  return (
    <>
      <div key={`top ${top}`} aria-hidden data-edge="top" data-tone={top} className="stage-edge" />
      <div key={`bottom ${bottom}`} aria-hidden data-edge="bottom" data-tone={bottom} className="stage-edge" />
    </>
  );
}

/** How much of act 2 shows. All of it, from either direction, as soon as the horizon has cleared. */
const actTwoAt = transform([ECLIPSE.start, ECLIPSE.start + 0.024, ECLIPSE.end - 0.024, ECLIPSE.end], [0, 1, 1, 0]);
const useActTwo = (progress: MotionValue<number>) => useTransform(progress, actTwoAt);

type ActProps = { progress: MotionValue<number>; reduceMotion: boolean };
type InkProps = { progress: MotionValue<number>; width: MotionValue<number> };
/** `presence` is how much of the words shows, 0 while crossing to or from /about/. */
type CrossingProps = { presence: MotionValue<number>; leave: () => Promise<void> };

/** A link to a room. /about/ is reached through the eclipse, the rest by loading their page. */
function RoomLink({ href, leave, ...props }: ComponentProps<"a"> & { href: string; leave: () => Promise<void> }) {
  return href === ABOUT
    ? <CrossingLink {...props} href={href} leave={leave} onPointerEnter={warmHero} />
    : <a {...props} href={href} />;
}

const HOME_ARRIVES = [0.36, 0.42];
const HEADER_POINTS = [[-0.42, 0.03], [0, 0.03], [0.42, 0.03]] as const;
const RAIL_POINTS = [[0.48, 0.44], [0.48, 0.5], [0.48, 0.56]] as const;
const CUE_POINTS = [[0.48, 0.6], [0.48, 0.65], [0.48, 0.7]] as const;

/**
 * In act 2 only `work` is left of the rooms, in the corner: that act's own index has the rest.
 * The nav slides as one, so nothing passes over anything, and the others are gone before they meet the edge.
 */
function Header({ progress, width, presence, leave, reduceMotion, onHome }: InkProps & CrossingProps & { reduceMotion: boolean; onHome: () => void }) {
  const color = useInk(progress, width, HEADER_POINTS);
  // The face and the name wait until act 1's heading (the same name) has set. In act 1 this is home.
  const homeOpacity = useTransform(progress, HOME_ARRIVES, [0, 1]);
  const visibility = useTransform(homeOpacity, (o) => (o > 0 ? "visible" : "hidden"));

  const rooms = useRooms();
  const work = rooms.find(({ href }) => href === "/work/");
  const others = useRef<HTMLSpanElement>(null);
  const othersWidth = useMotionValue(0);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => othersWidth.set(entry.contentRect.width));
    observer.observe(others.current!);
    return () => observer.disconnect();
  }, [othersWidth]);
  const othersOpacity = useTransform(progress, [0.26, 0.33, 0.67, 0.74], [1, 0, 0, 1]);
  const othersVisibility = useTransform(othersOpacity, (o) => (o > 0 ? "visible" : "hidden"));
  const slide = useTransform(progress, [0.3, 0.48, 0.52, 0.7], [0, 1, 1, 0], { ease: easeInOut });
  const x = useTransform(() => othersWidth.get() * (reduceMotion ? Number(othersOpacity.get() === 0) : slide.get()));

  return (
    <motion.header style={{ color, opacity: presence }} className="horizon-header">
      <motion.div style={{ opacity: homeOpacity, visibility }}>
        <HomeMark onClick={(e) => {
          e.preventDefault();
          onHome();
        }}>
          <HomeName progress={progress} presence={presence} reduceMotion={reduceMotion} />
        </HomeMark>
      </motion.div>
      <motion.nav aria-label="Rooms" style={{ x }}>
        {work && <a href={work.href}>{work.label}</a>}
        <motion.span ref={others} style={{ opacity: othersOpacity, visibility: othersVisibility }}>
          {rooms.filter((room) => room !== work).map((room) => (
            <RoomLink key={room.href} href={room.href} leave={leave}>
              {room.label}
            </RoomLink>
          ))}
        </motion.span>
      </motion.nav>
    </motion.header>
  );
}

function useWidth() {
  const width = useMotionValue(0);
  const ref = useCallback((element: HTMLElement) => {
    const observer = new ResizeObserver(([entry]) => width.set(entry.contentRect.width));
    observer.observe(element);
    return () => observer.disconnect();
  }, [width]);
  return [ref, width] as const;
}

type NameFoldProps = { ref?: Ref<HTMLSpanElement>; open: MotionValue<number>; x?: MotionValue<number>; children: string };

function NameFold({ ref, open, x, children }: NameFoldProps) {
  const filter = useTransform(open, [0, 1], ["blur(2px)", "blur(0px)"]);
  const visibility = useTransform(open, (o) => (o > 0 ? "inherit" : "hidden"));
  return <motion.span ref={ref} style={{ x, scaleX: open, opacity: open, filter, visibility }}>{children}</motion.span>;
}

function HomeName({ progress, presence, reduceMotion }: ActProps & Pick<CrossingProps, "presence">) {
  const al = useMotionValue(0);
  const parens = useMotionValue(0);
  const [alRef, alWidth] = useWidth();
  const [parenRef, parenWidth] = useWidth();
  const alX = useTransform(() => parens.get() * parenWidth.get());
  const closeX = useTransform(() => parens.get() * parenWidth.get() + al.get() * alWidth.get());
  const lastX = useTransform(() => 2 * parens.get() * parenWidth.get() + al.get() * alWidth.get());

  useEffect(() => {
    if (reduceMotion) return;
    let stage: "short" | "full" | "morph";
    const hold = (next: "short" | "full") => {
      stage = next;
      al.jump(next === "full" ? 1 : 0);
      parens.jump(0);
    };
    const morph = () => {
      stage = "morph";
      animate([
        [al, 1, { duration: 0.4 }],
        [parens, 0, { duration: 0.4, at: "<" }],
        [parens, 1, { duration: 0.45 }],
        [parens, 0, { duration: 0.5, at: "+0.12" }],
        [al, 0, { duration: 0.5, at: "<" }],
      ], { defaultTransition: { ease: EASE } });
    };
    const settle = () => {
      stage = "short";
      animate([[al, 0], [parens, 0, { at: "<" }]], { defaultTransition: { duration: 0.2, ease: EASE } });
    };
    const check = () => {
      const at = progress.get();
      if (at <= HOME_ARRIVES[0] || !presence.get()) return hold("full");
      if (document.hidden) return hold("short");
      if (actTwoAt(at) === 1 && presence.get() === 1) {
        if (stage !== "morph") morph();
      } else if (stage === "morph") settle();
      else if (stage === "full" && at > 0.5) hold("short");
    };
    check();
    const stops = [progress, presence].map((value) => value.on("change", check));
    const controller = new AbortController();
    const { signal } = controller;
    document.addEventListener("visibilitychange", check, { signal });
    window.addEventListener("pagehide", () => hold("short"), { signal });
    window.addEventListener("pageshow", (e) => { if (e.persisted) check(); }, { signal });
    return () => {
      stops.forEach((stop) => stop());
      controller.abort();
      hold("short");
    };
  }, [al, parens, presence, progress, reduceMotion]);

  return (
    <span aria-hidden className="horizon-name">
      kaush
      <NameFold ref={parenRef} open={parens}>(</NameFold>
      <NameFold ref={alRef} open={al} x={alX}>al</NameFold>
      <NameFold open={parens} x={closeX}>)</NameFold>
      {" "}
      <motion.span style={{ x: lastX }}>rajesh</motion.span>
    </span>
  );
}

function Rail({ progress, width, presence, ...props }: InkProps & Pick<CrossingProps, "presence"> & { reduceMotion: boolean; onSeek: (act: number) => void }) {
  const color = useInk(progress, width, RAIL_POINTS);
  return <ScrollRail {...props} aria-label="Acts" stops={STOPS} progress={progress} style={{ color, opacity: presence }} className="act-rail" />;
}

/**
 * Says there is more below. Act 1 opens with it, and it goes with the first of
 * the scroll. In act 2 it comes up for whoever has stayed 0.7s, and goes with
 * the words. Leaving, for another act or for /about/, starts that wait again.
 */
function ScrollCue({ progress, width, presence, reduceMotion }: InkProps & Pick<CrossingProps, "presence"> & { reduceMotion: boolean }) {
  const color = useInk(progress, width, CUE_POINTS);
  const first = useTransform(progress, [0, 0.05], [0.6, 0]);
  const near = useActTwo(progress);
  const second = useMotionValue(0);
  const opacity = useTransform(() => presence.get() * (first.get() + near.get() * second.get()));
  const fade = useEffectEvent((show: boolean) => {
    animate(second, show ? 0.6 : 0, { duration: reduceMotion ? 0 : show ? 0.4 : 0.2 });
  });

  useEffect(() => {
    let staying = false;
    let timer: number;
    const reset = () => {
      clearTimeout(timer);
      second.jump(0);
      staying = false;
    };
    const check = () => {
      if (!near.get() || !presence.get() || document.hidden) return reset();
      const stays = near.get() === 1 && presence.get() === 1;
      if (stays === staying) return;
      staying = stays;
      if (stays) {
        second.jump(0);
        timer = window.setTimeout(() => fade(true), 700);
      } else {
        clearTimeout(timer);
        fade(false);
      }
    };
    check();
    const stops = [near.on("change", check), presence.on("change", check)];
    const controller = new AbortController();
    const { signal } = controller;
    document.addEventListener("visibilitychange", check, { signal });
    window.addEventListener("pagehide", reset, { signal });
    // It also fires at the end of an ordinary load, which can be long after someone has got to act 2.
    window.addEventListener("pageshow", (e) => {
      if (e.persisted) { reset(); check(); }
    }, { signal });
    return () => {
      stops.forEach((stop) => stop());
      controller.abort();
      reset();
    };
  }, [near, presence, second]);

  return <motion.span aria-hidden style={{ color, opacity }} className="scroll-cue">scroll</motion.span>;
}

/**
 * The name never fades: it stands still in ink while the light passes behind
 * it, and the dark body swallows it. It is only hidden once it is out of sight.
 */
function ActOne({ progress, reduceMotion }: ActProps) {
  const opacity = useTransform(progress, [0.36, 0.4], [1, 0]);
  const ref = useReleaseFocus<HTMLHeadingElement>(opacity);
  return (
    <motion.h1 ref={ref} data-act="1" style={{ opacity }} className="horizon-display act-one">
      <span>Kaush Rajesh</span>
      <Subtitle progress={progress} opacity={opacity} reduceMotion={reduceMotion} />
    </motion.h1>
  );
}

/**
 * Snaps into what "hci" stands for while it is pointed at, focused or tapped
 * open, the way the links in the bio do. Both lines share one cell, so its box
 * never changes under the pointer.
 */
function Subtitle({ progress, opacity, reduceMotion }: ActProps & { opacity: MotionValue<number> }) {
  const ref = useRef<HTMLSpanElement>(null);
  const color = useTransform(progress, [0.05, 0.2], [INK_SOFT, INK]);
  const pointerEvents = useTransform(opacity, (o) => (o > 0.6 ? "auto" : "none"));
  // Out of the tab order too.
  const visibility = useTransform(opacity, (o) => (o > 0 ? "visible" : "hidden"));
  const transition = reduceMotion ? { duration: 0 } : spring;

  const [pointed, setPointed] = useState(false);
  const pressedBy = useRef("");
  useEffect(() => {
    if (!pointed) return;
    // A tap on nothing takes no focus away on an iPhone.
    const release = (e: PointerEvent) => {
      if (!e.composedPath().includes(ref.current!)) setPointed(false);
    };
    window.addEventListener("pointerdown", release);
    return () => window.removeEventListener("pointerdown", release);
  }, [pointed]);

  return (
    <motion.span
      ref={ref}
      tabIndex={0}
      initial="rest"
      animate={pointed ? "open" : "rest"}
      whileFocus="open"
      // Not on enter, which a pointer that was here before the page woke up has already done.
      onPointerMove={(e) => { if (e.pointerType !== "touch") setPointed(true); }}
      onPointerLeave={(e) => { if (e.pointerType !== "touch") setPointed(false); }}
      onPointerDown={(e) => { pressedBy.current = e.pointerType; }}
      onClick={() => { if (pressedBy.current === "touch") setPointed(!pointed); }}
      onBlur={() => setPointed(false)}
      style={{ color, pointerEvents, visibility }}
      className="subtitle"
    >
      <span className="sr-only">product design &amp; hci (human computer interaction)</span>
      <motion.span
        aria-hidden
        variants={{ rest: { opacity: 1, scaleX: 1, filter: "blur(0px)" }, open: { opacity: 0, scaleX: 0.3, filter: "blur(3px)" } }}
        transition={transition}
      >
        product design &amp; hci
      </motion.span>
      <motion.span
        aria-hidden
        variants={{ rest: { opacity: 0, scale: 0.4, filter: "blur(3px)" }, open: { opacity: 1, scale: 1, filter: "blur(0px)" } }}
        transition={transition}
      >
        human computer interaction
      </motion.span>
    </motion.span>
  );
}

/** Tab can bring an act into view, but Enter must never follow a link left behind. */
function useReleaseFocus<T extends HTMLElement = HTMLDivElement>(opacity: MotionValue<number>) {
  const ref = useRef<T>(null);
  useMotionValueEvent(opacity, "change", value => {
    const active = document.activeElement;
    if (!value && active instanceof HTMLElement && ref.current?.contains(active)) active.blur();
  });
  return ref;
}

/** Act 2's index: where to go from the eclipse. */
const INDEX = [
  { title: "About & Resume", note: "background & timeline", href: ABOUT },
  { title: "World", note: "3D studio", href: "/world/" },
  { title: "Links", note: "profiles & resume", href: "/links/" },
] as const;

/** Stands where the other rows have their arrow, in its weight. */
function Lock() {
  return (
    <svg aria-hidden width="13" height="13" viewBox="0 0 13 13" fill="none" stroke="currentColor">
      <rect x="2.5" y="5.5" width="9" height="7" rx="1" />
      <path d="M4.5 5.5V3.5a2.5 2.5 0 0 1 5 0v2" />
    </svg>
  );
}

function ActTwo({ progress, presence, leave, reduceMotion, onFocusLink }: ActProps & CrossingProps & { onFocusLink: () => void }) {
  const near = useActTwo(progress);
  const opacity = useTransform(() => near.get() * presence.get());
  const ref = useReleaseFocus(opacity);
  // Never quite still under a moving scroll.
  const y = useTransform(progress, [ECLIPSE.start, 0.5, ECLIPSE.end], [28, 0, -28]);
  const pointerEvents = useTransform(opacity, (o) => (o > 0.6 ? "auto" : "none"));
  const shown = useShown("showInNav");

  return (
    <motion.div ref={ref} data-act="2" style={{ opacity, y: reduceMotion ? 0 : y }} className="act-two">
      <h2 className="horizon-display">
        <span>Brain &amp; cognitive science at UIUC.</span>
        <span>Founding designer at Vinskal.</span>
      </h2>
      <motion.nav aria-label="About and work" style={{ pointerEvents }}>
        <ul>
          {INDEX.filter(({ href }) => shown(lockRoute(href)!)).map(({ title, note, href }, i) => (
            <li key={href}>
              <RoomLink href={href} leave={leave} onFocus={onFocusLink}>
                <span aria-hidden>0{i + 1}</span>
                <span>{title}</span>
                <span>{note}</span>
                {href === "/world/" ? <Lock /> : <span><Arrow /></span>}
              </RoomLink>
            </li>
          ))}
        </ul>
      </motion.nav>
    </motion.div>
  );
}

function ActThree({ progress, reduceMotion, previews, onFocusLink }: ActProps & { previews: Preview[]; onFocusLink: () => void }) {
  // The work comes up from below as one sheet, right behind the horizon.
  const opacity = useTransform(progress, [0.66, 0.78], [0, 1]);
  const ref = useReleaseFocus(opacity);
  const y = useTransform(progress, [0.66, 1], ["44lvh", "0lvh"]);
  const pointerEvents = useTransform(progress, (p) => (p > 0.85 ? "auto" : "none"));
  const shown = useShown("showOnHome");
  const ordered = useOrdered("home", previews);

  return (
    <motion.div ref={ref} data-act="3" style={{ opacity, y: reduceMotion ? 0 : y, pointerEvents }} className="act-three" onFocus={onFocusLink}>
      <PreviewStrip previews={ordered.filter(({ slug }) => shown(`project:${slug}`))} progress={progress} />
      <div className="act-three-footer">
        <h2 className="horizon-display">
          <span>Elsewhere</span> <span>&amp; links</span>
        </h2>
        <a href="/links/">View links</a>
      </div>
    </motion.div>
  );
}
