const SDK_URL =
  "https://cdn.jsdelivr.net/gh/hiunicornstudio/unicornstudio.js@v2.3.0/dist/unicornStudio.umd.js";

const SCENE_URL = "/hero-scene.json?v=20261009-0022";

export type Scene = {
  destroy: () => void;
  paused?: boolean;
};

type UnicornStudioSDK = {
  addScene: (options: {
    element: HTMLElement;
    filePath: string;
    scale?: number;
    dpi?: number;
  }) => Promise<Scene>;
};

type SceneLayer = {
  layerType?: string;
  compiledFragmentShaders?: string[];
};

declare global {
  interface Window {
    UnicornStudio?: UnicornStudioSDK;
  }
}

function keepSculpture(data: { layers?: SceneLayer[] }) {
  data.layers = data.layers?.filter(({ layerType }) => layerType === "effect");
  return data;
}

function smoothOutline(data: { layers?: SceneLayer[] }) {
  for (const layer of data.layers ?? []) {
    layer.compiledFragmentShaders = layer.compiledFragmentShaders?.map((shader) =>
      shader.replace(/pixel \*= mix\(1\.0, noise, [\d.]+\);/, ""),
    );
  }
  return data;
}

export async function prepareScene(signal: AbortSignal) {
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

let sdkPromise: Promise<UnicornStudioSDK> | null = null;

export function loadSdk() {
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

export function warmHero() {
  loadSdk().catch(() => {});
  fetch(SCENE_URL).catch(() => {});
}
