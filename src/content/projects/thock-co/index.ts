import type { PublishedProject } from "..";
import neo from "./neo-ergo.webp";
import azoth from "./azoth.webp";
import gallery from "./gallery.webp";

export const thockCo = {
  title: "Thock & Co.",
  category: "Web & Client",
  role: "Keyboard builds & development",
  year: "2025 to present",
  summary: "A small studio for the mechanical keyboards I build, photograph, and record.",
  specs: { scope: "Keyboard tuning, photography, sound and a React gallery" },
  links: [
    { label: "Visit the studio", href: "https://thockco.com" },
    { label: "Source", href: "https://github.com/Kaush10/thock-co" },
  ],
  lead: "Whenever I wrap up a build, the first thing I do is type a few normal sentences and then tap the space bar on the far left, dead center, and far right. That five-second test usually tells me right away if I’m pulling the keycaps back off.",
  hero: { image: neo, alt: "The two angled halves of a Neo Ergo on a desk in violet light." },
  frames: [
    {
      heading: "Keeping the desk in the shot",
      paragraphs: [
        "Tight macro shots are great for checking keycap legends and alignment, but pulling back a bit tells you way more about living with a board: the typing angle, how much desk space stays open for a mouse, and how light catches the top row. I like pairing both perspectives.",
        "Sound tests have the same shift in scale. You hear a single switch on its own, then the full cadence of real typing with a louder space bar cutting through it, plus whatever the desk mat and room acoustics add to the mix.",
      ],
      image: azoth,
      alt: "An overhead view of the Azoth surrounded by spare caps, bags and a small light.",
      caption: "Azoth with spare caps still on the desk.",
    },
    {
      heading: "One folder per build",
      paragraphs: [
        "I didn’t want publishing a new board to turn into a whole production. A single cover photo is enough to get an entry live, and I can drop in numbered build shots or a sound clip later once I’ve finished chasing down a stabilizer rattle.",
        "The gallery is built with React and TypeScript, using Sharp at build time to generate responsive WebP sizes from the source files. That way the full-res shots stay crisp enough to inspect legends without forcing browsers to download massive photos just to render a thumbnail grid.",
      ],
      image: gallery,
      alt: "Four photographs of Bauer Lite, Azoth, Neo Ergo and NuPhy 65.",
      caption: "Bauer Lite, Azoth, Neo Ergo, and NuPhy 65.",
    },
  ],
} satisfies PublishedProject;
