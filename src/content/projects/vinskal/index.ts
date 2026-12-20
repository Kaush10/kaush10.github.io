import type { Project } from "..";
import applications from "./applications.webp";
import letter from "./letter.webp";
import search from "./search.webp";
import timeline from "./timeline.webp";

export const vinskal = {
  title: "Vinskal",
  category: "Products",
  lead: "I can usually remember why I saved a job. A week later I’m less sure which résumé I sent, what I said in the letter or whether I got past the last page of the form. I wanted to be able to open a role once and follow it all the way through.",
  role: "Founding Designer",
  year: "2026 to present",
  summary: "Find jobs, tailor your résumé and track who writes back.",
  links: [
    { label: "Try the demo", href: "https://vinskal.com/#/demo" },
    { label: "vinskal.com", href: "https://vinskal.com" },
  ],
  specs: { scope: "Product design, front-end architecture, and candidate telemetry" },
  hero: {
    image: search,
    alt: "Vinskal lists five frontend jobs and shows how the selected role matches the applicant’s skills, location and work preferences.",
  },
  frames: [
    {
      heading: "Starting with a piece of work",
      paragraphs: [
        "A job title is a rough filter. I need to know where the team works, what they pay and which parts of my experience carry over. In search, the list stays put while I read the posting and the reasons behind a match.",
        "When I sit down to write, the useful part of my résumé might be just two lines from one project. Studio keeps that material beside the draft. I can pick a detail, read it in the sentence and decide if it earns the space.",
      ],
      image: letter,
      alt: "The Studio editor shows work experience alongside a cover letter for the selected job.",
      caption: "Pick what to highlight in your cover letter.",
    },
    {
      heading: "Ready to send is a specific state",
      paragraphs: [
        "Here are six applications. Several already have a résumé and a letter. One of them still needs two answers from me. If I call all six drafts, I have to open every one to find the work.",
        "I split the package into the things that can be checked independently. The card shows the documents, form fields and contact details together. The action at the bottom follows from what’s missing. I can open the unfinished form or review the complete package before it goes out.",
      ],
      image: applications,
      alt: "Six applications show which documents are ready and which forms still need answers.",
      caption: "See which forms still need answers from you.",
    },
    {
      heading: "The quiet part of a search",
      paragraphs: [
        "After I send something, the same job takes on a different shape. The interesting dates are the day I applied, when someone got back to me and how long it’s been since either of us wrote.",
        "I put those events on a shared time axis. A long wait reads as distance. Grouping the lines by who needs to act keeps an unanswered message near the top, even when I’ve applied to five other places since it came in.",
      ],
      image: timeline,
      alt: "The application timeline groups sent applications by which ones need attention and which are in progress.",
      caption: "See when you apply and when employers reply.",
    },
  ],
} satisfies Project;
