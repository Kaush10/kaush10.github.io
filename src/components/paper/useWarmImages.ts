"use client";

import { type RefObject, useEffect } from "react";

export function useWarmImages(root: RefObject<HTMLElement | null>, content?: unknown) {
  useEffect(() => {
    let cancelled = false;
    const start = () => {
      const images = Array.from(root.current?.querySelectorAll("img") ?? []);
      let next = 0;
      const run = () => {
        if (cancelled || next >= images.length) return;
        const img = images[next++];
        img.decode().catch(() => {}).finally(run);
      };
      for (let i = 0; i < 2; i++) run();
    };
    const hasIdle = typeof window.requestIdleCallback === "function";
    const idle = hasIdle
      ? window.requestIdleCallback(start, { timeout: 600 })
      : globalThis.setTimeout(start, 150);
    return () => {
      cancelled = true;
      if (hasIdle) window.cancelIdleCallback(idle as number);
      else globalThis.clearTimeout(idle);
    };
  }, [root, content]);
}
