import type { Project } from "..";
import applications from "./applications.webp";
import letter from "./letter.webp";
import search from "./search.webp";
import timeline from "./timeline.webp";

export const vinskal = {
  title: "Vinskal",
  category: "Products",
  lead: "Saving a job is the easy part. A week later I’m usually digging through folders trying to remember which résumé I attached, what I pitched in the cover letter, or whether I even finished the last page of the form. I built Vinskal so I could open a role once and follow it all the way through.",
  role: "Founding Designer",
  year: "2026 to present",
  summary: "Find jobs, tailor your résumé, and track who writes back.",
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
      heading: "Context before you start writing",
      paragraphs: [
        "Job titles don’t narrow things down very much on their own. Before I spend time on an application, I want to see where the team is based, what the pay range looks like, and which parts of my background actually carry over. Keeping the search list pinned next to the full posting and match breakdown lets me compare roles without bouncing between tabs.",
        "Once I sit down to write, the relevant slice of my résumé is usually just two lines from a single project. Studio keeps that experience right beside the cover letter draft so I can pull a detail into a sentence, see how it reads in context, and drop it if it doesn’t earn the space.",
      ],
      image: letter,
      alt: "The Studio editor shows work experience alongside a cover letter for the selected job.",
      caption: "Pull résumé details right into the draft.",
    },
    {
      heading: "Separating drafts from ready to send",
      paragraphs: [
        "Looking across six active applications, calling all of them drafts hides the actual work. Several already have a tailored résumé and letter sitting ready, while one is still waiting on two short-answer questions. If everything shares the same label, you end up opening every single card just to figure out what’s left.",
        "Instead, each application package tracks its documents, form fields, and contact details independently. The card surfaces what’s done alongside what’s missing, and the primary action at the bottom adapts to that state so you can jump straight into an unfinished form or do a quick final check before sending.",
      ],
      image: applications,
      alt: "Six applications show which documents are ready and which forms still need answers.",
      caption: "Spot which forms still need answers.",
    },
    {
      heading: "Following up after you hit send",
      paragraphs: [
        "Once an application goes out, the whole shape of the work shifts. At that point what matters is when you applied, when someone got back to you, and how long a thread has been sitting quiet.",
        "Putting every application on a shared timeline makes long stretches of silence easy to see right away. Grouping rows by whose turn it is keeps an unanswered reply pinned near the top, even if you’ve applied to five more roles since it landed.",
      ],
      image: timeline,
      alt: "The application timeline groups sent applications by which ones need attention and which are in progress.",
      caption: "Track sent dates and employer replies.",
    },
  ],
} satisfies Project;
