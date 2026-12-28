"use client";

import { useEffect, useRef, type ReactNode } from "react";

import { FrameNode, FrameRule } from "@/components/room/PageFrame";

// The bio's first lines show under the hero, dim. Scroll toward them and the
// square on the bio's header rule flickers on like a lamp and lights them.
//
// The rule is the lip of a step down from the hero. Everything the lamp throws
// (halo, beam, pool, grain) hangs in one box that starts at the rule, so
// none of it reaches the hero, and every layer fades out inside that box, so
// no edge crosses the words. The lip's shadow falls over all of it.
//
// The text itself never moves. Everything animates opacity and transform only
// (see `.spot` in room.css); JS switches the light and leans
// the beam toward the pointer.

export function BioSpotlight({ children }: { children: ReactNode }) {
  const sectionRef = useRef<HTMLElement>(null);
  const leanRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const section = sectionRef.current;
    const lean = leanRef.current;
    if (!section || !lean) return;

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let active = false;
    const pointer = { x: 0, tx: 0 };
    let raf = 0;

    const step = () => {
      raf = 0;
      if (document.hidden) return;
      pointer.x += (pointer.tx - pointer.x) * 0.07;

      lean.style.transform = `rotate(${(-pointer.x * 2.5).toFixed(3)}deg)`;

      const settling = Math.abs(pointer.tx - pointer.x) > 0.002;
      raf = active && settling && !document.hidden ? requestAnimationFrame(step) : 0;
    };
    const frame = () => {
      if (reduceMotion || document.hidden) return;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(step);
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        cancelAnimationFrame(raf);
        raf = 0;
      } else if (active) {
        frame();
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    // Off at the very top of the page, on once the bio has climbed to 45% of the
    // way down the screen, and as it was in between. A page that opens further
    // down is past the line already.
    const onScroll = () => {
      if (window.scrollY <= 16) delete section.dataset.lit;
      else if (section.getBoundingClientRect().top < window.innerHeight * 0.45) section.dataset.lit = "true";
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });

    const visibility = new IntersectionObserver(
      ([entry]) => {
        active = entry.isIntersecting;
        if (active) {
          frame();
        } else {
          cancelAnimationFrame(raf);
          raf = 0;
        }
      },
    );
    visibility.observe(section);

    const onPointer = (event: PointerEvent) => {
      const s = section.getBoundingClientRect();
      if (s.width <= 0) return;
      pointer.tx = ((event.clientX - s.left) / s.width - 0.5) * 2;
      frame();
    };
    section.addEventListener("pointermove", onPointer);

    return () => {
      window.removeEventListener("scroll", onScroll);
      visibility.disconnect();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      section.removeEventListener("pointermove", onPointer);
      cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <section
      ref={sectionRef}
      id="about"
      className="spot relative flex flex-col items-center px-12 pt-[calc(var(--frame-top)+6.5rem)] pb-14 md:px-6"
    >
      <div aria-hidden className="spot-light">
        <div className="spot-wash" />
        <div className="spot-grain" />
        <div ref={leanRef} className="spot-lean">
          <div className="spot-beam" />
        </div>
        <div className="spot-halo" />
      </div>

      <div className="spot-text relative mx-auto w-full max-w-[37.8rem]">{children}</div>

      {/* The lip: the frame's rule and the lamp on it. */}
      <FrameRule index="01" label="bio">
        <FrameNode className="spot-lamp">
          <span className="spot-filament absolute inset-0" />
        </FrameNode>
      </FrameRule>
    </section>
  );
}
