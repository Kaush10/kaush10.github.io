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
  lead: "When I come back to my desk, I want to know what’s waiting on me. Three agents can be busy and a fourth can be stuck on a question I could answer in ten seconds. That question gets a place of its own on Now.",
  hero: { image: now, alt: "The Now board shows occupied seats, a free seat, questions and the queue." },
  frames: [
    {
      heading: "Picking a thread back up",
      paragraphs: [
        "I used to open each conversation to work out where I’d left things. The useful part was often a single line halfway up the thread. In Corp I keep the last reply, the project and the agent’s current state together in the list.",
        "Open Mara’s conversation in the sample workspace. The request is to remember a notebook. A few messages later there’s a much better test for it. Open a long list, scroll halfway down, refresh, and see if the same entry is still under your thumb.",
      ],
      image: people,
      alt: "A conversation with Mara Ellis about returning to the last open notebook.",
      caption: "Mara checks that a long list keeps its place.",
    },
    {
      heading: "A ticket can outlive a chat",
      paragraphs: [
        "A conversation is a good place to narrow down a request. Once it’s clear, I want the original ask, an owner and a record of the check in one place. That’s the ticket. It stays put when the people working on it change.",
        "The board sorts by what can happen next. I can answer a question, look at a build in progress or leave something in line. The number of open threads tells me very little about any of those decisions.",
      ],
      image: work,
      alt: "The Work view groups requests by who needs to act next.",
      caption: "Requests waiting for an answer sit above the active builds.",
    },
    {
      heading: "What actually shipped",
      paragraphs: [
        "A passing check still leaves a gap. A candidate can be waiting for a slot while an older version is serving requests. I put the live version beside the release in progress and kept the tickets attached to each one.",
        "The demo runs the Corp interface against an in-memory API. Twelve fictional agents work on Field Notes, Northline and Reading Room. The same sample ticket feeds the conversation, the board and the release history. A reload gives you a fresh workspace.",
      ],
      image: releases,
      alt: "A release moves through build, tests, verification, restart and health checks beside the live version.",
      caption: "The current candidate and the version in use.",
    },
  ],
} satisfies PublishedProject;
