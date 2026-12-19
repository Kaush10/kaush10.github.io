"use client";

import { useEffect, useRef, useState } from "react";

const SDK_URL =
  "https://cdn.jsdelivr.net/gh/hiunicornstudio/unicornstudio.js@v2.3.0/dist/unicornStudio.umd.js";

type Scene = {
  destroy: () => void;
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
  width?: number;
  height?: number;
  heightMode?: number;
  compiledFragmentShaders?: string[];
  breakpoints?: { name: string; props: Record<string, unknown> }[];
  states?: { scroll?: { prop: string }[] };
};

/**
 * Phone adjustments to the scene, made to its data before it loads so they
 * hold through every re-layout (Unicorn applies breakpoints itself on resize):
 * - the headline, small in the scene's Mobile breakpoint, is set large on two
 *   lines (font size is relative to the canvas width);
 * - the frame, a rectangle with its desktop proportions locked, would shrink
 *   to a short box on a tall phone screen. It spans the screen's height
 *   instead, so it meets the page's frame below.
 */
const MOBILE = { max: 575 };
const MOBILE_HEADLINE = { fontSize: 0.15, width: 0.62 };

function adjustForPhones(data: { layers?: SceneLayer[] }) {
  const phone = window.matchMedia(`(max-width: ${MOBILE.max}px)`).matches;
  for (const layer of data.layers ?? []) {
    if (layer.layerType === "text") {
      const mobile = layer.breakpoints?.find((b) => b.name === "Mobile");
      if (mobile) Object.assign(mobile.props, MOBILE_HEADLINE);
      // A leftover scroll row animates the box's width, which would re-wrap the larger text.
      if (layer.states?.scroll)
        layer.states.scroll = layer.states.scroll.filter(
          (row) => row.prop !== "width",
        );
    }
    // The frame's shader has its desktop proportions written in
    // ("absHeight = absWidth / 1.7010"). On phones that line goes, so its
    // height follows the screen; heightMode 0 is "relative" to match.
    if (layer.layerType === "shape" && (layer.width ?? 0) > 0.5 && phone) {
      layer.heightMode = 0;
      layer.compiledFragmentShaders = layer.compiledFragmentShaders?.map(
        (shader) => shader.replace(/absHeight = absWidth \/ [\d.]+;/, ""),
      );
    }
  }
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
async function prepareScene(src: string, signal?: AbortSignal) {
  const response = await fetch(src, { signal });
  if (!response.ok) {
    throw new Error(`Failed to load Unicorn Studio scene (${response.status})`);
  }
  const data = smoothOutline(adjustForPhones(await response.json()));
  if (signal?.aborted) {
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

/** If the scene hasn't painted by now, stop waiting and show the still fallback. */
const GIVE_UP_MS = 10_000;

type Load = "loading" | "ready" | "failed";

const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));

/**
 * Full-bleed Unicorn Studio scene. The scene tracks the pointer itself, so
 * anything layered on top should be pointer-events-none. The page stays black
 * until the scene has painted, then it blooms in (see .hero-scene) and marks
 * <html data-entered> so the chrome follows. If WebGL or the CDN fails, a
 * still CSS glow stands in.
 */
export function UnicornHero({
  src,
}: {
  /** URL of the scene's published JSON (saved into public/ by `npm run scene:pull`). */
  src: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [load, setLoad] = useState<Load>("loading");

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    let cancelled = false;
    let settled = false;
    let scene: Scene | undefined;
    const controller = new AbortController();

    const destroyScene = () => {
      if (!scene) return;
      const current = scene;
      scene = undefined;
      current.destroy();
    };

    // Render at the screen's own pixel density (capped at 2×), so the scene
    // and the name it draws stay as sharp as the HTML around them. Anything
    // lower is stretched by the browser and reads as soft.
    const dpi = Math.min(window.devicePixelRatio || 1, 2);

    const root = document.documentElement;
    const settle = (state: Load) => {
      if (cancelled || settled) return;
      settled = true;
      clearTimeout(giveUp);
      if (state === "failed") {
        controller.abort();
        destroyScene();
      }
      root.dataset.entered = "";
      setLoad(state);
    };
    const giveUp = setTimeout(() => settle("failed"), GIVE_UP_MS);

    Promise.all([loadSdk(), prepareScene(src, controller.signal)])
      .then(([sdk, filePath]) => {
        if (cancelled || settled) return null;
        return sdk.addScene({ element, filePath, scale: 1, dpi });
      })
      .then(async (created) => {
        if (!created) return;
        if (cancelled || settled) {
          created.destroy();
          return;
        }
        scene = created;
        // Two frames: the scene has drawn a whole frame before anyone sees it.
        await nextFrame();
        if (cancelled || settled) {
          destroyScene();
          return;
        }
        await nextFrame();
        if (cancelled || settled) {
          destroyScene();
          return;
        }
        settle("ready");
      })
      .catch((error: unknown) => {
        if (cancelled || settled) return;
        console.error(error);
        settle("failed");
      });

    return () => {
      cancelled = true;
      settled = true;
      clearTimeout(giveUp);
      controller.abort();
      destroyScene();
      delete root.dataset.entered;
      setLoad("loading");
    };
  }, [src]);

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
