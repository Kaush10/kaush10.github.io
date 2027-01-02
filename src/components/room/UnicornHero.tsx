"use client";

import { useEffect, useRef, useState } from "react";

import { loadSdk, prepareScene, warmHero, type Scene } from "./hero-warm";

export { warmHero };

/** If the scene hasn't painted by now, stop waiting and show the still fallback. */
const GIVE_UP_MS = 10_000;

type Load = "loading" | "ready" | "failed";

/**
 * Full-bleed Unicorn Studio scene. The scene tracks the pointer itself, so
 * anything layered on top should be pointer-events-none. The hero stays black
 * inside its frame until the scene has painted, then it blooms in (see
 * .hero-scene) and marks <html data-entered>, which lights the lamp on the
 * frame. If WebGL or the CDN fails, a still CSS glow stands in.
 */
export function UnicornHero() {
  const containerRef = useRef<HTMLDivElement>(null);
  const [load, setLoad] = useState<Load>("loading");
  const [revision, setRevision] = useState(0);

  // The fallback and the lamp stay up while a replacement scene loads.
  useEffect(() => () => { delete document.documentElement.dataset.entered; }, []);

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    let settled = false;
    let ready = false;
    let frame = 0;
    let inView = true;
    let scene: Scene | undefined;
    const controller = new AbortController();
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");

    const syncPaused = () => {
      if (!scene || !ready) return;
      scene.paused = !inView || document.hidden || reduced.matches;
    };

    const target = element.closest(".hero") ?? element.parentElement ?? element;
    const visibility = new IntersectionObserver(entries => {
      inView = entries.at(-1)!.isIntersecting;
      syncPaused();
    });
    visibility.observe(target);
    reduced.addEventListener("change", syncPaused, { signal: controller.signal });

    const destroyScene = () => {
      if (!scene) return;
      const current = scene;
      scene = undefined;
      current.destroy();
    };

    // Render at the screen's own pixel density (capped at 2×), so the scene
    // stays as sharp as the HTML around it. Anything lower is stretched by the
    // browser and reads as soft.
    const dpi = Math.min(window.devicePixelRatio || 1, 2);

    const root = document.documentElement;
    let giveUp = 0;
    const settle = (state: Load) => {
      if (settled) return;
      settled = true;
      clearTimeout(giveUp);
      if (state === "failed") {
        cancelAnimationFrame(frame);
        visibility.disconnect();
        controller.abort();
        destroyScene();
      }
      root.dataset.entered = "";
      setLoad(state);
    };
    const visibilityChanged = () => {
      clearTimeout(giveUp);
      if (!settled && !document.hidden) giveUp = window.setTimeout(() => settle("failed"), GIVE_UP_MS);
      syncPaused();
    };
    document.addEventListener("visibilitychange", visibilityChanged, { signal: controller.signal });
    visibilityChanged();

    Promise.all([loadSdk(), prepareScene(controller.signal)])
      .then(([sdk, filePath]) => {
        if (settled) return null;
        return sdk.addScene({ element, filePath, scale: 1, dpi });
      })
      .then((created) => {
        if (!created) return;
        if (settled) {
          created.destroy();
          return;
        }
        scene = created;
        // The SDK retains handles from the old context. Rebuild the scene on restore.
        const canvas = element.querySelector("canvas");
        canvas?.addEventListener("webglcontextlost", event => {
          event.preventDefault();
          cancelAnimationFrame(frame);
          clearTimeout(giveUp);
          settled = true;
          destroyScene();
          root.dataset.entered = "";
          setLoad("failed");
          canvas.addEventListener("webglcontextrestored", () => setRevision(n => n + 1),
            { once: true, signal: controller.signal });
        }, { signal: controller.signal });
        // Two frames: the scene has drawn a whole frame before anyone sees it.
        frame = requestAnimationFrame(() => {
          frame = requestAnimationFrame(() => {
            ready = true;
            settle("ready");
            syncPaused();
          });
        });
      })
      .catch((error: unknown) => {
        if (settled) return;
        console.error(error);
        settle("failed");
      });

    return () => {
      cancelAnimationFrame(frame);
      settled = true;
      clearTimeout(giveUp);
      visibility.disconnect();
      controller.abort();
      destroyScene();
    };
  }, [revision]);

  return (
    <div aria-hidden className="absolute inset-0">
      {load === "failed" && (
        <div className="hero-fallback absolute inset-0 animate-[hero-fade_1.2s_ease-out_both]" />
      )}
      <div
        ref={containerRef}
        data-ready={load === "ready" ? "" : undefined}
        className="hero-scene absolute inset-0"
      />
    </div>
  );
}
