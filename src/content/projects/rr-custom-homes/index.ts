import type { PublishedProject } from "..";
import home from "./home.webp";
import gallery from "./gallery.webp";
import mobile from "./mobile.webp";
import copy from "./copy.json";

export const rrCustomHomes = {
  ...copy,
  category: "Web & Client",
  role: "Design & development",
  year: "2026",
  specs: { scope: "Next.js App Router, Sanity Studio, motion and Resend" },
  links: [
    { label: "Visit the site", href: "https://www.rnrcustomhomes.com" },
  ],
  hero: { image: home, alt: "The R&R homepage with a living room behind the opening lines and two routes into the site." },
  frames: [
    { ...copy.frames[0], image: gallery, alt: "A four-column gallery of completed interiors and exteriors with room filters and a neighborhood view." },
    { ...copy.frames[1], image: mobile, alt: "Mobile views of the home, gallery and process pages." },
  ],
} satisfies PublishedProject;
