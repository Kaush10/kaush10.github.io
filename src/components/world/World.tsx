"use client";

import { useEffect, useRef, useState } from "react";
import { STOPS, page, stopLabel, type StopId } from "./plaques";
import type { Stage } from "./stage";

const stopFromHash = () => STOPS.find((id) => id === location.hash.slice(1)) ?? "overview";

export function World() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [stage, setStage] = useState<Stage>();
  const [stop, setStop] = useState<StopId>("overview");

  useEffect(() => {
    const element = canvas.current!;
    const controller = new AbortController();
    async function start() {
      const context = element.getContext("webgl2", { alpha: false, antialias: true });
      if (!context) return;
      const { mount } = await import("./stage");
      const view = await mount(element, context, { pick: setStop, hover() {}, toggleDeck() {} }, controller.signal);
      setStop(stopFromHash());
      setStage(view);
    }
    start().catch((error) => controller.signal.aborted || console.error(error));
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const phone = innerWidth <= 700;
    stage?.focus(stop, {
      top: 60,
      right: stop === "overview" || phone ? 0 : 400,
      bottom: stop !== "overview" && phone ? 330 : 90,
    });
  }, [stage, stop]);

  return (
    <main aria-label={page.title}>
      <canvas ref={canvas} aria-hidden />
      <nav className="rail">
        {STOPS.map((id) => (
          <button type="button" key={id} aria-pressed={id === stop} onClick={() => setStop(id)}>
            {stopLabel(id)}
          </button>
        ))}
      </nav>
    </main>
  );
}
