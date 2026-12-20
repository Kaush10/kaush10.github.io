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
  lead: "Whenever I look at a kitchen photo, I end up peering past the island to see how it opens into the living room. A home builder’s site should let you follow a single house room to room like that, while still making it effortless to spend twenty minutes browsing kitchens.",
  hero: { image: home, alt: "The R&R homepage with a living room behind the opening lines and two routes into the site." },
  frames: [
    {
      heading: "One photo, two ways to browse",
      paragraphs: [
        "Inside Sanity, every photo stores both a room category and a reference back to the specific home it came from. That gives the team a single place to upload an image, set its crop, write a caption, and toggle whether it gets featured on the homepage without duplicating assets.",
        "Because those relationships live in the schema, the gallery handles two completely different browsing habits out of the box. You can check what else they built in a neighborhood or filter down to see how they handled a bathroom with a tall, narrow window, all powered by the same image library.",
      ],
      image: gallery,
      alt: "A four-column gallery of completed interiors and exteriors with room filters and a neighborhood view.",
      caption: "Browse one library by room or neighborhood.",
    },
    {
      heading: "Motion and a low-friction inquiry flow",
      paragraphs: [
        "On the homepage, the hero photograph drifts slightly slower than the headline as you scroll. Overscaling the image slightly past its frame edges keeps the parallax smooth without ever flashing a gap, and a brief curtain of staggered strips bridges Next.js App Router transitions between pages.",
        "For inquiries, the goal was keeping the form approachable whether someone already has blueprints and a lot or just a rough part of town in mind. A server action validates the contact fields and sends both HTML and plain-text copies through Resend so the builder can hit reply straight back to the client.",
      ],
      image: mobile,
      alt: "Mobile views of the home, gallery and process pages.",
      caption: "Home, gallery, and process views on mobile.",
    },
  ],
} satisfies PublishedProject;
