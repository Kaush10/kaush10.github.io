import type { PublishedProject } from "..";
import neo from "./neo-ergo.webp";
import azoth from "./azoth.webp";
import gallery from "./gallery.webp";
import copy from "./copy.json";

export const thockCo = {
  ...copy,
  category: "Web & Client",
  role: "Keyboard builds & development",
  year: "2025 to present",
  specs: { scope: "Keyboard tuning, photography, sound and a React gallery" },
  links: [
    { label: "Visit the studio", href: "https://thockco.com" },
    { label: "Source", href: "https://github.com/Kaush10/thock-co" },
  ],
  hero: { image: neo, alt: "The two angled halves of a Neo Ergo on a desk in violet light." },
  frames: [
    { ...copy.frames[0], image: azoth, alt: "An overhead view of the Azoth surrounded by spare caps, bags and a small light." },
    { ...copy.frames[1], image: gallery, alt: "Four photographs of Bauer Lite, Azoth, Neo Ergo and NuPhy 65." },
  ],
} satisfies PublishedProject;
