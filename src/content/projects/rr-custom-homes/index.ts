import type { PublishedProject } from "..";
import home from "./home.webp";
import gallery from "./gallery.webp";
import mobile from "./mobile.webp";

export const rrCustomHomes = {
  title: "R&R Custom Homes",
  category: "Web & Client",
  role: "Design & development",
  year: "2026",
  summary: "A portfolio and inquiry site for a custom home builder in the Oklahoma City area.",
  specs: { scope: "Next.js App Router, Sanity Studio, motion and Resend" },
  links: [
    { label: "Visit the site", href: "https://www.rnrcustomhomes.com" },
  ],
  lead: "I’d start with a photograph of a kitchen, then find myself looking past the island to see how the living room connected to it. A good portfolio should let you follow that thought. It should also let you spend twenty minutes looking at kitchens.",
  hero: { image: home, alt: "The R&R homepage with a living room behind the opening lines and two routes into the site." },
  frames: [
    {
      heading: "A photograph belongs in two places",
      paragraphs: [
        "In Sanity, each gallery image has a category and a reference to the home it came from. That gives the team one place to set a crop, add a caption and describe the image. They can feature it on the homepage with a checkbox.",
        "The gallery can now answer two different questions. What else did they build in this neighborhood? How have they handled a bathroom with a tall, narrow window? Both paths lead back to the same photographs.",
      ],
      image: gallery,
      alt: "A four-column gallery of completed interiors and exteriors with room filters and a neighborhood view.",
      caption: "One collection, browsable by room or neighborhood.",
    },
    {
      heading: "Making room for the next step",
      paragraphs: [
        "The opening image moves a little slower than the type. I scale the photograph past the edges of its frame so the parallax never exposes a gap. A set of staggered strips covers the page while the Next.js App Router changes views, then clears to reveal the next one.",
        "The inquiry form is where I wanted the least friction. Someone might have plans and a lot, or just a rough location in mind. A server action checks the contact fields and passes the details they have to Resend as HTML and plain text. The builder can reply directly to the person who wrote in.",
      ],
      image: mobile,
      alt: "Mobile views of the home, gallery and process pages.",
      caption: "The opening, gallery and process pages on a phone.",
    },
  ],
} satisfies PublishedProject;
