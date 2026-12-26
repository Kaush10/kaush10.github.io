import type { PublishedProject } from "..";
import gallery from "./gallery.webp";
import brief from "./brief.webp";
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
  hero: { image: gallery, alt: "The R&R Custom Homes gallery, with photos from finished homes." },
  frames: [
    { ...copy.frames[0], image: brief, alt: "The R&R project brief, with a buyer's choices gathered on one page." },
  ],
} satisfies PublishedProject;
