import type { PublishedProject } from "..";
import work from "./work.webp";
import people from "./people.webp";
import releases from "./releases.webp";
import now from "./now.webp";
import mail from "./mail.webp";
import picture from "./picture.webp";
import agents from "./agents.webp";
import copy from "./copy.json";

export const corp = {
  ...copy,
  category: "Experiments",
  stageTone: "light",
  role: "Design & engineering",
  year: "2026",
  specs: { scope: "Scheduling, agent conversations, ticketing and releases" },
  demo: "corp",
  hero: { image: work, alt: "Corp's Work screen, with questions for Kaush above the jobs in progress." },
  frames: [
    { ...copy.frames[0], image: people, alt: "A conversation with one agent in Corp. Its task list is open below, and a subagent's results are beside it." },
    { ...copy.frames[1], image: releases, alt: "Corp's Releases screen, with the current release and the history below it." },
    { ...copy.frames[2], image: now, alt: "Corp's Now screen, with six agents at work, the questions for Kaush and the jobs up next." },
    { ...copy.frames[3], image: mail, alt: "Mail in Corp, with one agent's threads on the left and a post-mortem of a stopped release open." },
    { ...copy.frames[4], image: picture, alt: "Corp's Full Picture screen, with each running agent, its helpers and their latest steps." },
    { ...copy.frames[5], image: agents, alt: "The Agents tab of Corp's weekly review, with what each agent shipped and spent beside the lessons." },
  ],
} satisfies PublishedProject;
