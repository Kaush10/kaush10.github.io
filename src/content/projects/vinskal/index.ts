import type { Project } from "..";
import applications from "./applications.webp";
import jobs from "./jobs.webp";
import studio from "./studio.webp";
import landing from "./landing.webp";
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
  hero: { image: applications, alt: "Vinskal's Applications page, with one card for each job in progress." },
  frames: [
    { ...copy.frames[0], image: jobs, alt: "Vinskal's Jobs page, with matching roles on the left and the selected role on the right." },
    { ...copy.frames[1], image: studio, alt: "Vinskal's Studio in light mode, with saved experience on the left and the resume on the right." },
    { ...copy.frames[2], image: landing, alt: "Vinskal's home page in light mode." },
  ],
} satisfies Project;
