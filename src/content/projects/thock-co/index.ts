import type { PublishedProject } from "..";
import bauerLite from "./bauer-lite.webp";
import analyzer from "./analyzer.webp";
import copy from "./copy.json";

export const thockCo = {
  ...copy,
  category: "Web & Client",
  stageTone: "dark",
  role: "Keyboard builds & development",
  year: "2025 to present",
  specs: { scope: "Custom keyboard builds, acoustic studio, Web Audio synthesis, and photography" },
  links: [
    { label: "Visit the studio", href: "https://thockco.com" },
    { label: "Source", href: "https://github.com/Kaush10/thock-co" },
  ],
  hero: { image: bauerLite, alt: "Close-up of the left half of the Bauer Lite custom mechanical keyboard in dark lighting." },
  frames: [
    { ...copy.frames[0], image: analyzer, alt: copy.frames[0].caption },
  ],
} satisfies PublishedProject;
