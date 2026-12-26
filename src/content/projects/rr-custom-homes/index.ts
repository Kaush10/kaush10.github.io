import type { PublishedProject } from "..";
import home from "./home.webp";
import gallery from "./gallery.webp";
import brief from "./brief.webp";
import processImg from "./process.webp";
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
  hero: { image: home, alt: "The R&R Custom Homes homepage with a completed living room behind the opening display type." },
  frames: [
    { ...copy.frames[0], image: gallery, alt: "Four-column portfolio gallery filtering completed interiors and exteriors by room or neighborhood." },
    { ...copy.frames[1], image: brief, alt: "Interactive Custom Home Project Brief Builder generating a live one-page summary sheet with shortlist items." },
    { ...copy.frames[2], image: processImg, alt: "Redesigned Our Process page pairing architectural elevation line drawings with budget planning details." },
  ],
} satisfies PublishedProject;
