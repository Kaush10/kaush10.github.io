import type { PublishedProject } from "..";
import now from "./now.webp";
import people from "./people.webp";
import work from "./work.webp";
import releases from "./releases.webp";
import copy from "./copy.json";

export const corp = {
  ...copy,
  category: "Products",
  role: "Design & engineering",
  year: "2026",
  specs: { scope: "Scheduling, agent conversations, ticketing and releases" },
  demo: "corp",
  links: [],
  hero: { image: now, alt: "Now shows three occupied seats, one free seat and two requests for a decision." },
  frames: [
    {
      ...copy.frames[0],
      image: people,
      video: new URL("./scroll-test.mp4", import.meta.url).pathname,
      alt: "Mara Ellis adds a 120-entry test case to reproduce the lost scroll position.",
    },
    { ...copy.frames[1], image: work, alt: "The Work board groups tickets by who needs to act next." },
    { ...copy.frames[2], image: releases, alt: "Releases shows a Northline build beside the version currently live." },
  ],
} satisfies PublishedProject;
