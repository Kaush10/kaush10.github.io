"use client";

import { useEffect, useRef, type ReactNode } from "react";

import { FrameNode, FrameRule } from "@/components/room/PageFrame";

// The bio's first lines show under the hero, dim. Scroll toward them and the
// square on the bio's header rule flickers on like a lamp and lights them.
//
// The rule is the lip of a step down from the hero (`.well` in room.css).
// Everything the lamp throws (halo, beam) hangs in one box that starts at the
// rule, so none of it reaches the hero, and falls over the lip's shadow, so the
// light starts at the lamp.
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

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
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
      if (raf || !active || reduced.matches || document.hidden) return;
      raf = requestAnimationFrame(step);
    };

    const onVisibilityChange = () => {
      if (reduced.matches) {
        pointer.x = 0;
        lean.style.transform = "";
      }
      if (!active || document.hidden || reduced.matches) {
        cancelAnimationFrame(raf);
        raf = 0;
      } else {
        frame();
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    reduced.addEventListener("change", onVisibilityChange);

    // Off at the very top of the page, on once the bio has climbed to 45% of the
    // way down the screen, and as it was in between. A page that opens further
    // down is past the line already.
    let lit = section.dataset.lit === "true";
    let lightAt = 0;
    const onScroll = () => {
      if (window.scrollY <= 16) {
        if (lit) {
          lit = false;
          delete section.dataset.lit;
        }
      } else if (!lit && window.scrollY > lightAt) {
        lit = true;
        section.dataset.lit = "true";
      }
    };
    window.addEventListener("scroll", onScroll, { passive: true });

    let sectionLeft = 0;
    let sectionWidth = 0;
    const measureSection = () => {
      const s = section.getBoundingClientRect();
      sectionLeft = s.left;
      sectionWidth = s.width;
      lightAt = s.top + window.scrollY - window.innerHeight * 0.45;
      onScroll();
    };
    measureSection();
    const resize = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measureSection) : null;
    resize?.observe(section);
    window.addEventListener("resize", measureSection, { passive: true });

    const visibility = new IntersectionObserver(
      (entries) => {
        active = entries.at(-1)!.isIntersecting;
        if (active) measureSection();
        onVisibilityChange();
      },
    );
    visibility.observe(section);

    const onPointer = (event: PointerEvent) => {
      if (sectionWidth <= 0) return;
      pointer.tx = ((event.clientX - sectionLeft) / sectionWidth - 0.5) * 2;
      frame();
    };
    section.addEventListener("pointermove", onPointer, { passive: true });

    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", measureSection);
      resize?.disconnect();
      visibility.disconnect();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      reduced.removeEventListener("change", onVisibilityChange);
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
