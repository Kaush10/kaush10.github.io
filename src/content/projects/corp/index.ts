import type { PublishedProject } from "..";
import work from "./work.webp";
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
  hero: { image: work, alt: "Recorded Corp demo with two questions in Needs you above six jobs in Building." },
  frames: [],
} satisfies PublishedProject;
