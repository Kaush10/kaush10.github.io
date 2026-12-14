import type { Project } from "..";
import applications from "./applications.webp";
import letter from "./letter.webp";
import search from "./search.webp";
import timeline from "./timeline.webp";

export const vinskal = {
  title: "Vinskal",
  role: "Founding Designer",
  year: "2026 — present",
  summary: "Find jobs, tailor your résumé and track who writes back.",
  links: [
    { label: "Try the demo", href: "https://vinskal.com/#/demo" },
    { label: "vinskal.com", href: "https://vinskal.com" },
  ],
  specs: { scope: "Product design, front-end architecture, and candidate telemetry" },
  hero: {
    image: search,
    alt: "Vinskal lists five frontend jobs and shows how the selected role matches the applicant’s skills, location and work preferences.",
  },
  frames: [
    {
      image: letter,
      alt: "The Studio editor shows work experience alongside a cover letter for the selected job.",
      caption: "Pick what to highlight in your cover letter.",
    },
    {
      image: applications,
      alt: "Six applications show which documents are ready and which forms still need answers.",
      caption: "See which forms still need answers from you.",
    },
    {
      image: timeline,
      alt: "The application timeline groups sent applications by which ones need attention and which are in progress.",
      caption: "See when you apply and when employers reply.",
    },
  ],
} satisfies Project;
