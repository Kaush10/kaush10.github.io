import type { PublishedProject } from "..";
import now from "./now.webp";
import people from "./people.webp";
import work from "./work.webp";
import releases from "./releases.webp";

export const corp = {
  title: "Corp",
  category: "Products",
  role: "Design & engineering",
  year: "2026",
  summary: "A workspace for running a team of agents in KaushOS and T3.",
  specs: { scope: "Scheduling, agent conversations, ticketing and releases" },
  demo: "corp",
  links: [],
  lead: "When I sit back down at my desk, the first thing I need to know is what’s actually waiting on me. Three agents can be humming along on their own while a fourth is stuck on a quick question I could unblock in ten seconds, so Now gives those blockers their own spot right up front.",
  hero: { image: now, alt: "The Now board shows occupied seats, a free seat, questions and the queue." },
  frames: [
    {
      heading: "Jumping back into a thread",
      paragraphs: [
        "I used to click through every open chat just to remember where things stood, even though the one line that mattered was buried halfway up the thread. In Corp, the sidebar pairs each agent’s current state with their project and latest reply so you can scan the whole roster before opening anything.",
        "If you open Mara’s thread in the sample workspace, you can see how a rough ask sharpens into a concrete check. She starts with a note about remembering the last open notebook, and a few messages later lands on a much better test: open a long list, scroll halfway down, refresh, and see if the same entry stays right under your thumb.",
      ],
      image: people,
      alt: "A conversation with Mara Ellis about returning to the last open notebook.",
      caption: "Mara verifying scroll position on reload.",
    },
    {
      heading: "Turning chat into durable tickets",
      paragraphs: [
        "Chat is great for talking through an idea and tightening the scope, but it’s a terrible system of record once handoffs start happening. As soon as a request is clear, it becomes a ticket with the original ask, an owner, and its verification trail in one spot, even if different agents pick it up later.",
        "The Work view sorts everything by what needs a decision next rather than just counting open threads. I can answer a blocked question, check on an active build, or leave lower-priority items sitting in the queue without losing the plot.",
      ],
      image: work,
      alt: "The Work view groups requests by who needs to act next.",
      caption: "Blocked questions stay above active builds.",
    },
    {
      heading: "Seeing what’s actually live",
      paragraphs: [
        "A green test run doesn’t mean the change is serving traffic yet. A build can still be waiting for a deploy window while an older release is running in production, so Releases puts the live version right next to the active candidate with the attached tickets tied to each one.",
        "The interactive demo above runs the real Corp interface on top of an in-memory API, with twelve fictional agents working across Field Notes, Northline, and Reading Room. The same seeded tickets flow through the threads, the Work board, and the release pipeline, and a page reload gives you a clean slate.",
      ],
      image: releases,
      alt: "A release moves through build, tests, verification, restart and health checks beside the live version.",
      caption: "Active candidate next to the live build.",
    },
  ],
} satisfies PublishedProject;
