import type { PublishedProject } from "..";
import loop from "./loop.webp";
import wacker from "./wacker.webp";
import copy from "./copy.json";

export const nightline90 = {
  ...copy,
  category: "Experiments",
  stageTone: "dark",
  role: "Game design & development",
  year: "2026",
  specs: { scope: "Route design, driving physics, traffic, car models and WebGL rendering" },
  links: [
    { label: "Play NIGHTLINE 90", href: "https://kaushrajesh.com/nightline-90/" },
    { label: "Source", href: "https://github.com/Kaush10/nightline-90" },
  ],
  hero: { image: loop, alt: "Wipers cross the windshield at 99 mph. The upper-right label reads The Loop, Downtown Chicago." },
  frames: [
    { ...copy.frames[0], image: wacker, alt: copy.frames[0].caption },
  ],
} satisfies PublishedProject;
