import type { PublishedProject } from "..";
import now from "./now.webp";
import people from "./people.webp";
import work from "./work.webp";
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
  hero: { image: now, alt: "Corp Now view showing the Heartbeat graph, four active agent seats, one free seat, and three questions waiting in Needs you." },
  frames: [
    {
      ...copy.frames[0],
      image: people,
      video: new URL("./scroll-test.mp4", import.meta.url).pathname,
      alt: "Mara Ellis adds a 120-entry test case to reproduce the lost scroll position.",
    },
    { ...copy.frames[1], image: work, alt: "The Work board pins Needs you decisions above active agent builds." },
    { ...copy.frames[2], image: releases, alt: "Releases shows June Kim running 118 verification checks on a candidate build beside the live production commit." },
  ],
} satisfies PublishedProject;
