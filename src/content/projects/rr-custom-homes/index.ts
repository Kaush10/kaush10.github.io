import type { PublishedProject } from "..";
import gallery from "./gallery.webp";
import copy from "./copy.json";

export const rrCustomHomes = {
  ...copy,
  category: "Web & Client",
  stageTone: "light",
  role: "Design & development",
  year: "2026",
  specs: { scope: "Next.js App Router, Sanity Studio, Shortlist, Brief Builder, and Resend" },
  links: [
    { label: "Visit the site", href: "https://www.rnrcustomhomes.com" },
  ],
  hero: { image: gallery, alt: "R&R Custom Homes page showing the Gallery and Neighborhood view tabs above a grid of custom home photos." },
  frames: [],
} satisfies PublishedProject;
