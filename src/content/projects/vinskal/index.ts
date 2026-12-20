import type { Project } from "..";
import applications from "./applications.webp";
import letter from "./letter.webp";
import search from "./search.webp";
import timeline from "./timeline.webp";
import copy from "./copy.json";

export const vinskal = {
  ...copy,
  category: "Products",
  role: "Founding Designer",
  year: "2026 to present",
  links: [
    { label: "Try the demo", href: "https://vinskal.com/#/demo" },
    { label: "vinskal.com", href: "https://vinskal.com" },
  ],
  specs: { scope: "Product design, front-end architecture, and application tracking" },
  hero: { image: search, alt: "Vinskal lists five frontend jobs and shows how the selected role matches the applicant's skills, location and work preferences." },
  frames: [
    { ...copy.frames[0], image: letter, alt: "The Studio editor shows work experience alongside a cover letter for the selected job." },
    { ...copy.frames[1], image: applications, alt: "Six applications show which documents are ready and which forms still need answers." },
    { ...copy.frames[2], image: timeline, alt: "The application timeline groups sent applications by which ones need attention and which are in progress." },
  ],
} satisfies Project;
