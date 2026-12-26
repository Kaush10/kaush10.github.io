import type { Project } from "..";
import applications from "./applications.webp";
import letter from "./letter.webp";
import copy from "./copy.json";

export const vinskal = {
  ...copy,
  category: "Products",
  stageTone: "dark",
  role: "Founding Product Designer & Frontend Architect",
  year: "2026 to present",
  links: [
    { label: "Try the demo", href: "https://vinskal.com/#/demo" },
    { label: "vinskal.com", href: "https://vinskal.com" },
  ],
  specs: { scope: "Product design, front-end architecture, Package system, and Studio" },
  hero: { image: applications, alt: "Demo application cards show which jobs are ready to send and which need an answer." },
  frames: [
    { ...copy.frames[0], image: letter, alt: copy.frames[0].caption },
  ],
} satisfies Project;
