"use client";

import { useEffect, useRef, useState } from "react";

const SDK_URL =
  "https://cdn.jsdelivr.net/gh/hiunicornstudio/unicornstudio.js@v2.3.0/dist/unicornStudio.umd.js";

type Scene = {
  destroy: () => void;
  paused?: boolean;
};

type UnicornStudioSDK = {
  addScene: (options: {
    element: HTMLElement;
    /** Id of a <script type="application/json"> holding the scene's data. */
    filePath: string;
    scale?: number;
    dpi?: number;
  }) => Promise<Scene>;
};

type SceneLayer = {
  layerType?: string;
  compiledFragmentShaders?: string[];
};

// The site's own copy of the scene (saved by `npm run scene:pull`), so a later
// publish on Unicorn's side can't change it. After pulling a new version, bump
// this so browsers fetch it.
const SCENE_URL = "/hero-scene.json?v=20261009-0022";

/**
 * The scene as published also draws a headline, a frame and a dot. The page
 * has its own frame (see PageFrame), so only the light and wireframe stay.
 */
function keepSculpture(data: { layers?: SceneLayer[] }) {
  data.layers = data.layers?.filter(({ layerType }) => layerType === "effect");
  return data;
}

/**
 * The outline layer (the wireframe's edge detector) jitters its sample
 * offsets per pixel with noise ("pixel *= mix(1.0, noise, 0.1)"), which
 * stipples every edge with static. Without it the edges are clean lines. The
 * aurora's one-level deband dither stays: it only stops banding.
 */
function smoothOutline(data: { layers?: SceneLayer[] }) {
  for (const layer of data.layers ?? []) {
    layer.compiledFragmentShaders = layer.compiledFragmentShaders?.map((shader) =>
      shader.replace(/pixel \*= mix\(1\.0, noise, [\d.]+\);/, ""),
    );
  }
  return data;
}

/** Loads the scene, applies the adjustments, and puts it on the page for the SDK. */
async function prepareScene(signal: AbortSignal) {
  const response = await fetch(SCENE_URL, { signal });
  if (!response.ok) {
    throw new Error(`Failed to load Unicorn Studio scene (${response.status})`);
  }
  const data = smoothOutline(keepSculpture(await response.json()));
  if (signal.aborted) {
    throw new DOMException("Aborted", "AbortError");
  }
  const scriptId = "unicorn-scene";
  let script = document.getElementById(scriptId);
  if (!script) {
    script = document.createElement("script");
    script.id = scriptId;
    script.setAttribute("type", "application/json");
    document.body.appendChild(script);
  }
  script.textContent = JSON.stringify(data);
  return scriptId;
}

declare global {
  interface Window {
    UnicornStudio?: UnicornStudioSDK;
  }
}

let sdkPromise: Promise<UnicornStudioSDK> | null = null;

function loadSdk() {
  if (window.UnicornStudio) return Promise.resolve(window.UnicornStudio);
  sdkPromise ??= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SDK_URL;
    script.async = true;
    script.onload = () => {
      if (window.UnicornStudio) {
        resolve(window.UnicornStudio);
      } else {
        sdkPromise = null;
        script.remove();
        reject(new Error("Unicorn Studio SDK loaded without a global"));
      }
    };
    script.onerror = () => {
      sdkPromise = null;
      script.remove();
      reject(new Error("Failed to load Unicorn Studio SDK"));
    };
    document.head.appendChild(script);
  });
  return sdkPromise;
}

/** Gets the scene's files on their way before the visitor arrives. */
export function warmHero() {
  loadSdk().catch(() => {});
  fetch(SCENE_URL).catch(() => {});
}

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
