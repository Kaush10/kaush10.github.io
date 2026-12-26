import type { Project } from "..";
import applications from "./applications.webp";
import letter from "./letter.webp";
import search from "./search.webp";
import timeline from "./timeline.webp";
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
  hero: { image: search, alt: "Vinskal Jobs lists five frontend roles with match scores, a Package status bar, and the Tailor Dock at the bottom." },
  frames: [
    { ...copy.frames[0], image: letter, alt: "Studio pairs Career Vault history with a tailored cover letter and inline provenance tracking." },
    { ...copy.frames[1], image: applications, alt: "Six Package cards show readiness across resume, cover letter, pre-read form fields, and contact details." },
    { ...copy.frames[2], image: timeline, alt: "The shared application timeline plots sent packages and inbox replies, putting roles that need attention at the top." },
  ],
} satisfies Project;
