import type { PublishedProject } from "..";
import loop from "./loop.webp";
import wacker from "./wacker.webp";
import shore from "./shore.webp";
import copy from "./copy.json";

export const nightline90 = {
  ...copy,
  category: "Experiments",
  stageTone: "dark",
  role: "Game design & development",
  year: "2026",
  specs: { scope: "Route design, driving physics, traffic, car models and WebGL rendering" },
  hero: { image: loop, alt: "Driving through the Loop at night in Nightline 90, seen from the cockpit." },
  frames: [
    { ...copy.frames[0], image: wacker, alt: "The car in the lit tunnel under Lower Wacker Drive." },
    { ...copy.frames[1], image: shore, alt: "The car on Lake Shore at night in Nightline 90." },
  ],
} satisfies PublishedProject;
