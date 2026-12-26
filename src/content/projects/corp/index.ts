import type { PublishedProject } from "..";
import work from "./work.webp";
import people from "./people.webp";
import releases from "./releases.webp";
import copy from "./copy.json";

export const corp = {
  ...copy,
  category: "Experiments",
  stageTone: "light",
  role: "Design & engineering",
  year: "2026",
  specs: { scope: "Scheduling, agent conversations, ticketing and releases" },
  demo: "corp",
  links: [],
  hero: { image: work, alt: "Corp's Work screen, with questions for Kaush above the jobs in progress." },
  frames: [
    { ...copy.frames[0], image: people, alt: "A conversation with one agent in Corp, with its work steps under each reply." },
    { ...copy.frames[1], image: releases, alt: "Corp's Releases screen, with the current release and the history below it." },
  ],
} satisfies PublishedProject;
