"use client";

import { useEffect, useRef, type ReactNode } from "react";

import { FrameNode, FrameRule } from "@/components/room/PageFrame";

// The bio's first lines show under the hero, dim. Scroll toward them and the
// square on the bio's header rule flickers on like a lamp and lights them.
//
// The rule is the lip of a step down from the hero. Everything the lamp throws
// (halo, beam, pool, grain, dust) hangs in one box that starts at the rule, so
// none of it reaches the hero, and every layer fades out inside that box, so
// no edge crosses the words.
//
// The text itself never moves. Everything animates opacity and transform only
// (see `.spot` in room.css); JS switches the light and leans
// the beam and dust toward the pointer.

type Mote = { x: number; y: number; delay: number; duration: number };

/** Dust specks for one depth, spread through the cone. Seeded, so they don't move on reload. */
function motes(count: number, seed: number): Mote[] {
  let state = seed;
  const random = () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
  return Array.from({ length: count }, () => {
    const y = 0.08 + random() * 0.88;
    // The cone widens from the lamp: half-width 1% at the top, 30% at the bottom.
    const half = 0.01 + 0.29 * y;
    return {
      x: 50 + (random() * 2 - 1) * half * 100 * 0.85,
      y: y * 100,
      delay: random() * 12,
      duration: 10 + random() * 8,
    };
  });
}

const DEPTHS = [
  { name: "far", motes: motes(12, 7), shift: 4 },
  { name: "mid", motes: motes(8, 19), shift: 10 },
  { name: "near", motes: motes(5, 41), shift: 22 },
] as const;

export function BioSpotlight({ children }: { children: ReactNode }) {
  const sectionRef = useRef<HTMLElement>(null);
  const leanRef = useRef<HTMLDivElement>(null);
  const dustRefs = useRef<(HTMLDivElement | null)[]>([]);

  useEffect(() => {
    const section = sectionRef.current;
    const lean = leanRef.current;
    if (!section || !lean) return;

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let active = false;
    const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    let raf = 0;

    const step = () => {
      raf = 0;
      if (document.hidden) return;
      pointer.x += (pointer.tx - pointer.x) * 0.07;
      pointer.y += (pointer.ty - pointer.y) * 0.07;

      lean.style.transform = `rotate(${(-pointer.x * 2.5).toFixed(3)}deg)`;

      DEPTHS.forEach((depth, i) => {
        const layer = dustRefs.current[i];
        if (!layer) return;
        // Nearer dust moves more with the pointer, which reads as nearer.
        const y = pointer.y * depth.shift * 0.6;
        layer.style.transform = `translate3d(${(pointer.x * depth.shift).toFixed(2)}px, ${y.toFixed(2)}px, 0)`;
      });

      const settling = Math.abs(pointer.tx - pointer.x) + Math.abs(pointer.ty - pointer.y) > 0.002;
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

    // On once the bio has climbed to 45% of the way down the screen. At the top
    // of the page it sits at 56% or lower, so arriving never sets it off. A page
    // that opens further down is past the line already. From then on it stays on.
    const light = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting && entry.boundingClientRect.top > 0) return;
        section.dataset.lit = "true";
        light.disconnect();
      },
      { rootMargin: "0px 0px -55% 0px" },
    );
    light.observe(section);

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
      if (s.width <= 0 || s.height <= 0) return;
      pointer.tx = ((event.clientX - s.left) / s.width - 0.5) * 2;
      pointer.ty = ((event.clientY - s.top) / s.height - 0.5) * 2;
      frame();
    };
    section.addEventListener("pointermove", onPointer);

    return () => {
      light.disconnect();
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
      className="spot relative flex flex-col items-center px-12 pt-[calc(var(--frame-top)+5rem)] pb-14 md:px-6"
    >
      <div aria-hidden className="spot-light">
        <div className="spot-wash" />
        <div className="spot-grain" />
        <div ref={leanRef} className="spot-lean">
          <div className="spot-beam" />
        </div>
        <div className="spot-halo" />
        {DEPTHS.map((depth, i) => (
          <div
            key={depth.name}
            ref={(el) => {
              dustRefs.current[i] = el;
            }}
            className={`spot-dust spot-dust-${depth.name}`}
          >
            {depth.motes.map((m, j) => (
              <span
                key={j}
                style={{
                  left: `${m.x.toFixed(2)}%`,
                  top: `${m.y.toFixed(2)}%`,
                  animationDelay: `${-m.delay.toFixed(2)}s`,
                  animationDuration: `${m.duration.toFixed(2)}s`,
                }}
              />
            ))}
          </div>
        ))}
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
