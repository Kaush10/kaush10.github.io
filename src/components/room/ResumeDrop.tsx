"use client";

import { useEffect, useRef, useState } from "react";
import { observeCanvasSize } from "@/components/observeCanvasSize";

import type { PaperScene } from "@/components/room/paper-fall";
import { timelineLit } from "@/components/room/timeline-light";

// The end of the timeline. The light that rode down the spine arrives at its
// end and flickers on as a lamp, throwing a spotlight onto the ground below.
// A sheet of paper falls through the beam, swaying and bending, and settles
// flat in the pool; then the box with the résumé link opens under it. From then
// on the timeline above stays lit (timelineLit).
//
// The lamp, beam, pool and dust are CSS; the sheet and its shadow are
// three.js (paper-fall.ts), which only loads as the section comes near.

const LIGHT_LEAD = 0.1; // s from the lamp catching to the sheet's release
const POOL_WIDEN = 1.5; // the pool reaches wider across the ground than the 3D light's cone
// The box starts opening this long before touchdown, so its rule is already
// drawing itself as the sheet lands.
const UNLOCK_BEFORE = 0.8; // s
const BLUR_MAX = 10; // px, how soft the sheet is before it enters the light

type Rect = { x: number; y: number; w: number; h: number };

/** The canvas can sit above the stage's top (on phones); move a canvas rect into stage coordinates. */
const inStage = (r: Rect, canvas: HTMLCanvasElement): Rect => ({
  ...r,
  y: r.y + canvas.offsetTop,
});

const widen = (r: Rect): Rect => ({
  ...r,
  x: r.x - (r.w * (POOL_WIDEN - 1)) / 2,
  w: r.w * POOL_WIDEN,
});

// Dust in the beam, mostly low down where the light is strongest on the air.
const MOTES = Array.from({ length: 9 }, (_, i) => {
  const r = (n: number) => {
    const x = Math.sin((i + 1) * 91.17 * n) * 43758.5453;
    return x - Math.floor(x);
  };
  const y = 0.25 + Math.sqrt(r(1)) * 0.72; // 0 at the lamp, 1 at the pool
  return {
    y,
    x: (r(2) * 2 - 1) * (0.06 + 0.4 * y), // within the widening cone
    size: r(3) < 0.2 ? 3.5 : r(3) < 0.6 ? 2 : 1.4,
    delay: r(4) * 12,
    duration: 11 + r(5) * 8,
    depth: r(3) < 0.2 ? 2 : 1,
  };
});

export function ResumeDrop({ href }: { href: string }) {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [lit, setLit] = useState(false);
  const [landed, setLanded] = useState(false);
  const [pool, setPool] = useState<Rect | null>(null);

  useEffect(() => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    if (!stage || !canvas) return;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

    let scene: PaperScene | null = null;
    let start = 0;
    let duration = 0;
    let touchdown = 0;
    let raf = 0;
    let started = false;
    let visible = false;
    let fallback = 0;
    let finished = false;
    let didLand = false;
    const controller = new AbortController();
    const { signal } = controller;
    let elapsed = -LIGHT_LEAD;
    let lastNow = 0;
    let lastFilter = "";

    let modulePromise: Promise<typeof import("@/components/room/paper-fall")> | null = null;
    const warmModule = () => (modulePromise ??= import("@/components/room/paper-fall"));

    // Preload and parse the three.js module while idle so scrolling to the history section never stalls on script evaluation.
    const hasIdle = typeof window.requestIdleCallback === "function";
    const idleWarm = hasIdle
      ? window.requestIdleCallback(() => { if (!signal.aborted) void warmModule().catch(() => {}); }, { timeout: 350 })
      : window.setTimeout(() => { if (!signal.aborted) void warmModule().catch(() => {}); }, 250);

    let pending: Promise<PaperScene | null> | null = null;
    const load = () => {
      if (pending) return pending;
      pending = warmModule()
        .then(async (m) => {
          if (signal.aborted) return null;
          const created = m.createPaperScene(canvas);
          start = m.START;
          duration = m.DURATION;
          touchdown = m.FALL;
          try {
            await created.compile(signal);
            if (signal.aborted) return null;
            // A rotation while compiling precedes the first observed scene resize.
            created.resize();
            setPool(widen(inStage(created.pool(), canvas)));
            created.render(finished ? duration : start);
            scene = created;
            // Three restores its renderer first. A settled sheet has no RAF to repaint it.
            canvas.addEventListener("webglcontextrestored", resize, { signal });
            return scene;
          } finally {
            if (!scene) created.dispose();
          }
        })
        // No WebGL: no paper, but the link below still has to appear.
        .catch(() => null);
      return pending;
    };

    const tick = (now: number) => {
      raf = 0;
      if (signal.aborted || !visible || !scene || document.hidden) return;
      if (lastNow) {
        elapsed += Math.max(0, (now - lastNow) / 1000);
      }
      lastNow = now;
      const t = start + Math.max(0, elapsed);
      const pose = scene.render(Math.min(t, duration));
      const nextFilter =
        pose.blur > 0.01
          ? `blur(${(pose.blur * BLUR_MAX).toFixed(2)}px)`
          : "";
      if (nextFilter !== lastFilter) {
        lastFilter = nextFilter;
        canvas.style.filter = nextFilter;
      }
      if (!didLand && t >= touchdown - UNLOCK_BEFORE) {
        didLand = true;
        clearTimeout(fallback);
        setLanded(true);
      }
      if (t < duration) {
        raf = requestAnimationFrame(tick);
      } else {
        finished = true;
      }
    };

    const finish = () => {
      finished = true;
      clearTimeout(fallback);
      cancelAnimationFrame(raf);
      raf = 0;
      setLanded(true);
      canvas.style.filter = "";
      scene?.render(duration);
    };
    const sync = () => {
      if (!started || finished || signal.aborted) return;
      if (reduceMotion.matches) {
        finish();
      } else if (document.hidden || !visible) {
        lastNow = 0;
        cancelAnimationFrame(raf);
        raf = 0;
      } else if (scene && !raf) {
        lastNow = performance.now();
        raf = requestAnimationFrame(tick);
      }
    };
    document.addEventListener("visibilitychange", sync, { signal });
    reduceMotion.addEventListener("change", sync, { signal });

    const play = async () => {
      if (started || signal.aborted) return;
      started = true;
      timelineLit.set(1);
      setLit(true);
      // A stalled download or shader must not hold the link past a full fall.
      fallback = window.setTimeout(() => scene ? setLanded(true) : finish(), 3300);
      sync();
      const s = await load();
      if (signal.aborted || finished) return;
      if (s) sync();
      else finish();
    };

    // Load three.js a screen early. The light comes on once the stage is all
    // but fully in view, which is the bottom of the page.
    const near = new IntersectionObserver(
      (entries) => {
        if (!entries.at(-1)!.isIntersecting) return;
        near.disconnect();
        void load();
      },
      {
        rootMargin: "100% 0px",
      },
    );
    const inView = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.target === stage) {
            visible = e.isIntersecting;
            stage.toggleAttribute("data-visible", visible);
          }
          if (e.intersectionRatio >= 0.85 || (e.target !== stage && e.isIntersecting && e.boundingClientRect.top < 0)) void play();
        }
        sync();
      },
      {
        threshold: [0, 0.5, 0.85, 1],
      },
    );
    near.observe(stage);
    inView.observe(stage);
    // Short viewports can skip straight to the link without seeing 85% of the stage.
    inView.observe(stage.querySelector(".resume-link")!);

    const resize = () => {
      if (!scene) return;
      scene.resize();
      setPool(widen(inStage(scene.pool(), canvas)));
      if (!raf) {
        const t = finished
          ? duration
          : started
            ? start + Math.max(0, elapsed)
            : start;
        scene.render(t);
      }
    };
    observeCanvasSize(stage, resize, signal);

    return () => {
      controller.abort();
      clearTimeout(fallback);
      if (hasIdle) window.cancelIdleCallback(idleWarm as number);
      else window.clearTimeout(idleWarm);
      cancelAnimationFrame(raf);
      raf = 0;
      near.disconnect();
      inView.disconnect();
      canvas.style.filter = "";
      (scene as PaperScene | null)?.dispose();
      // The next visit starts with the timeline dark again.
      timelineLit.set(0);
    };
  }, []);

  const apex = pool ? pool.x + pool.w / 2 : 0;
  const beamHeight = pool ? pool.y + pool.h / 2 : 0;

  return (
    <div
      ref={stageRef}
      className={`resume-drop relative w-full ${lit ? "is-lit" : ""}`}
    >
      {pool && (
        <>
          {/* Desktop: a spotlight. The beam runs from the lamp down to its
              pool on the ground. */}
          <div
            aria-hidden
            className="resume-beam pointer-events-none absolute top-0 hidden md:block"
            style={{ left: apex, width: pool.w * 0.9, height: beamHeight }}
          />
          <div
            aria-hidden
            className="resume-spot pointer-events-none absolute hidden md:block"
            style={{ left: pool.x, top: pool.y, width: pool.w, height: pool.h }}
          />
          {/* Phones: the lamp stays on the frame's left rail, so no cone;
              a soft glow on the ground under the sheet shows the ground's
              angle. */}
          <div
            aria-hidden
            className="resume-pool pointer-events-none absolute md:hidden"
            style={{
              left: pool.x - pool.w * 0.35,
              top: pool.y - pool.h * 0.6,
              width: pool.w * 1.7,
              height: pool.h * 2.2,
            }}
          />
          {/* Dust drifting in the light. */}
          <div
            aria-hidden
            className="resume-dust pointer-events-none absolute top-0"
            style={{ left: apex, height: beamHeight }}
          >
            {MOTES.map((m, i) => (
              <span
                key={i}
                style={{
                  left: `${(m.x * pool.w).toFixed(1)}px`,
                  top: `${(m.y * 100).toFixed(1)}%`,
                  width: m.size,
                  height: m.size,
                  filter: m.depth === 2 ? "blur(1.2px)" : undefined,
                  opacity: m.depth === 2 ? 0.5 : 0.85,
                  ["--a" as string]: m.depth === 2 ? 2 : 1,
                  animationDelay: `${-m.delay.toFixed(2)}s`,
                  animationDuration: `${m.duration.toFixed(2)}s`,
                }}
              />
            ))}
          </div>
        </>
      )}
      {/* On phones the stage is short, so the ground sits close under the
          timeline, but the canvas keeps the full height (and so the sheet its
          size and its full fall): it reaches up past the lamp, into the space
          under the last entry. */}
      <canvas
        ref={canvasRef}
        aria-hidden
        className="resume-canvas pointer-events-none absolute inset-x-0 z-10 w-full"
      />
      {/* The lamp: the end of the timeline's spine (on the left rail on phones,
          the centre on desktop). */}
      <span
        aria-hidden
        className="resume-lamp pointer-events-none absolute top-0 left-[var(--spine)] md:left-[var(--apex)]"
        style={{ ["--apex" as string]: pool ? `${apex}px` : "50%" }}
      >
        <span className="resume-filament" />
      </span>
      <a
        href={href}
        download="Kaushal_Rajesh_Resume.pdf"
        onFocus={() => setLanded(true)}
        aria-label="Resume, December 2026"
        data-open={landed || undefined}
        className="resume-link"
      >
        Resume <time dateTime="2026-12">12/26</time> <span aria-hidden>↗</span>
      </a>
    </div>
  );
}
