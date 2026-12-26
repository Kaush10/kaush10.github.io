import type { PublishedProject } from "..";
import neo from "./neo-ergo.webp";
import azoth from "./azoth.webp";
import dualSpectrum from "./dual-spectrum.webp";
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
  hero: { image: neo, alt: "The two angled halves of a Neo Ergo mechanical keyboard on a desk in violet light." },
  frames: [
    { ...copy.frames[0], image: azoth, alt: "An overhead shot of the Azoth on the bench surrounded by spare keycaps, switch bags, and a small studio light." },
    { ...copy.frames[1], image: dualSpectrum, alt: "The six-board acoustic matrix comparing Bauer Lite and Azoth GMK on a dual-spectrum frequency overlay with per-key voicing buttons." },
    { ...copy.frames[2], image: analyzer, alt: "The local in-browser keystroke analyzer matching a recorded board against Azoth Dev with a direct commission handoff." },
  ],
} satisfies PublishedProject;
