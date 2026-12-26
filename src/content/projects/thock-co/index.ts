import type { PublishedProject } from "..";
import neoErgo from "./neo-ergo.webp";
import azoth from "./azoth.webp";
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
  hero: { image: neoErgo, alt: "The finished Neo Ergo keyboard." },
  frames: [
    { ...copy.frames[0], image: azoth, alt: "A keyboard on the bench, partway through assembly." },
    { ...copy.frames[1], image: analyzer, alt: "The sound comparison on thockco.com, with a typing clip matched against six boards." },
  ],
} satisfies PublishedProject;
