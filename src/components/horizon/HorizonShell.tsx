"use client";

import { type MotionValue, animate, motion, useMotionValue, useReducedMotion, useTransform } from "motion/react";
import { type ComponentProps, useEffect, useRef } from "react";
import { CrossingLink, useCrossed } from "@/components/Crossing";
import { warmHero } from "@/components/room/UnicornHero";
import { ROOMS } from "@/components/rooms";
import type { Preview } from "@/content/previews";
import { ActRail } from "./ActRail";
import { useActScroll } from "./act-scroll";
import { HorizonCanvas } from "./HorizonCanvas";
import { ECLIPSE, INK, PAPER_INK, darknessAt } from "./horizon-pose";
import { PreviewStrip } from "./PreviewStrip";

const INK_SOFT = "#7f7e79";
const ABOUT = "/about/";

/**
 * The entry: a 3-act scroll over one sticky stage. Act 1 is the horizon
 * rising under the name, act 2 the eclipse with who he is and where to go, act 3
 * the light hanging from above with the work and the links.
 */
export function HorizonShell({ previews }: { previews: Preview[] }) {
  const trackRef = useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotion() ?? false;
  // From /about/ the horizon opens in its own eclipse, and the words wait for the light.
  const fromDark = useCrossed() && !reduceMotion;
  const { progress, goTo, goDark } = useActScroll(trackRef, reduceMotion, fromDark);
  const presence = useMotionValue(fromDark ? 0 : 1);
  useEffect(() => {
    if (!fromDark) return;
    const arrival = animate(presence, 1, { delay: 0.55, duration: 0.6 });
    return () => arrival.stop();
  }, [fromDark, presence]);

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
        <Header progress={progress} presence={presence} leave={leave} />
        <ActOne progress={progress} />
        {/* Focus on a link in a hidden act brings that act into view. */}
        <ActTwo progress={progress} presence={presence} leave={leave} reduceMotion={reduceMotion} onFocusLink={() => goTo(1)} />
        <ActThree previews={previews} progress={progress} reduceMotion={reduceMotion} onFocusLink={() => goTo(2)} />
        <ActRail progress={progress} presence={presence} reduceMotion={reduceMotion} onSeek={goTo} />
      </div>
    </div>
  );
}

type ActProps = { progress: MotionValue<number>; reduceMotion: boolean };
/** `presence` is how much of the words shows, 0 while crossing to or from /about/. */
type CrossingProps = { presence: MotionValue<number>; leave: () => Promise<void> };

/** A link to a room. /about/ is reached through the eclipse, the rest by loading their page. */
function RoomLink({ href, leave, ...props }: ComponentProps<"a"> & { href: string; leave: () => Promise<void> }) {
  return href === ABOUT
    ? <CrossingLink {...props} href={href} leave={leave} onPointerEnter={warmHero} />
    : <a {...props} href={href} />;
}

function Header({ progress, presence, leave }: Pick<ActProps, "progress"> & CrossingProps) {
  const darkness = useTransform(progress, (p) => darknessAt(p, [[-0.42, 0.03], [0, 0.03], [0.42, 0.03]]));
  const color = useTransform(darkness, [0, 1], [INK, PAPER_INK]);
  // The name in the corner waits until act 1's heading (the same name) has set.
  const nameOpacity = useTransform(progress, [0.36, 0.42], [0, 1]);

  return (
    <motion.header style={{ color, opacity: presence }} className="horizon-header">
      <motion.span style={{ opacity: nameOpacity }} aria-hidden>
        kaush rajesh
      </motion.span>
      <nav aria-label="Rooms">
        {ROOMS.map((room) => (
          <RoomLink key={room.href} href={room.href} leave={leave}>
            {room.label}
          </RoomLink>
        ))}
      </nav>
    </motion.header>
  );
}

/**
 * The name never fades: it stands still in ink while the light passes behind
 * it, and the dark body swallows it. It is only hidden once it is out of sight.
 */
function ActOne({ progress }: Pick<ActProps, "progress">) {
  const opacity = useTransform(progress, [0.36, 0.4], [1, 0]);
  const second = useTransform(progress, [0.05, 0.2], [INK_SOFT, INK]);
  return (
    <motion.h1 style={{ opacity }} className="horizon-display act-one">
      <span>Kaush Rajesh</span>
      <motion.span style={{ color: second }}>design &amp; systems</motion.span>
    </motion.h1>
  );
}

/** Act 2's index: where to go from the eclipse. */
const INDEX = [
  { title: "About & Resume", note: "background & timeline", href: ABOUT },
  { title: "World", note: "3D studio", href: "/world/" },
] as const;

function ActTwo({ progress, presence, leave, reduceMotion, onFocusLink }: ActProps & CrossingProps & { onFocusLink: () => void }) {
  // Readable from either direction as soon as the horizon has cleared, and
  // never quite still under a moving scroll.
  const { start, end } = ECLIPSE;
  const near = useTransform(progress, [start, start + 0.024, end - 0.024, end], [0, 1, 1, 0]);
  const opacity = useTransform(() => near.get() * presence.get());
  const y = useTransform(progress, [start, 0.5, end], [28, 0, -28]);
  const pointerEvents = useTransform(opacity, (o) => (o > 0.6 ? "auto" : "none"));

  return (
    <motion.div data-act="2" style={{ opacity, y: reduceMotion ? 0 : y }} className="act-two">
      <h2 className="horizon-display">
        <span>Brain &amp; cognitive science at UIUC.</span>
        <span>Founding designer at Vinskal.</span>
      </h2>
      <motion.nav aria-label="About and work" style={{ pointerEvents }}>
        <ul>
          {INDEX.map(({ title, note, href }, i) => (
            <li key={href}>
              <RoomLink href={href} leave={leave} onFocus={onFocusLink}>
                <span aria-hidden>0{i + 1}</span>
                <span>{title}</span>
                <span>{note}</span>
                <span aria-hidden>→</span>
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
  const y = useTransform(progress, [0.66, 1], ["44lvh", "0lvh"]);
  const pointerEvents = useTransform(progress, (p) => (p > 0.85 ? "auto" : "none"));

  return (
    <motion.div data-act="3" style={{ opacity, y: reduceMotion ? 0 : y, pointerEvents }} className="act-three" onFocus={onFocusLink}>
      <PreviewStrip previews={previews} />
      <div className="act-three-footer">
        <h2 className="horizon-display">
          <span>Elsewhere</span> <span>&amp; links</span>
        </h2>
        <p>Demos, source code, profiles, and my resume.</p>
        <a href="/links/">View links</a>
      </div>
    </motion.div>
  );
}
