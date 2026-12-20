import type { PublishedProject } from "..";
import neo from "./neo-ergo.webp";
import azoth from "./azoth.webp";
import gallery from "./gallery.webp";

export const thockCo = {
  title: "Thock & Co.",
  category: "Web & Client",
  role: "Keyboard builds & development",
  year: "2025 to present",
  summary: "A small studio for the mechanical keyboards I build, photograph and record.",
  specs: { scope: "Keyboard tuning, photography, sound and a React gallery" },
  links: [
    { label: "Visit the studio", href: "https://thockco.com" },
    { label: "Source", href: "https://github.com/Kaush10/thock-co" },
  ],
  lead: "The first thing I do with a finished board is type a few ordinary sentences. Then I hit the space bar at the far left, in the middle and at the far right. That usually tells me whether I’m taking the keycaps off again.",
  hero: { image: neo, alt: "The two angled halves of a Neo Ergo on a desk in violet light." },
  frames: [
    {
      heading: "Leaving the desk in the frame",
      paragraphs: [
        "A close crop gives you the legends and the gaps between caps. Pull back a little and you can see the angle of the board, how much space it leaves for a mouse and where the light hits the top row. I like keeping both views.",
        "I listen for the same change of scale in a recording. There’s the sound of a single switch returning, then the rhythm of a sentence with a much louder space bar in it. The desk and the room are part of what you hear, too.",
      ],
      image: azoth,
      alt: "An overhead view of the Azoth surrounded by spare caps, bags and a small light.",
      caption: "Azoth, with the spare caps still on the desk.",
    },
    {
      heading: "A folder for each build",
      paragraphs: [
        "The smallest useful entry is a cover photograph. I can add numbered shots of the build and drop in a sound clip when I have one. A photo set can go up while I’m still working out a rattle.",
        "The site uses React and TypeScript. Sharp makes responsive WebP sizes from the source photos at build time. That lets me keep the originals large enough to read the legends without sending a desk-sized photograph for every thumbnail.",
      ],
      image: gallery,
      alt: "Four photographs of Bauer Lite, Azoth, Neo Ergo and NuPhy 65.",
      caption: "Bauer Lite, Azoth, Neo Ergo and NuPhy 65.",
    },
  ],
} satisfies PublishedProject;
