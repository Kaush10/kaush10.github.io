import type { PublishedProject } from "..";
import title from "./title.webp";
import shout from "./shout.webp";
import seat from "./seat.webp";
import clapback from "./clapback.webp";
import copy from "./copy.json";

export const fuhdev = {
  ...copy,
  category: "Experiments",
  stageTone: "dark",
  role: "Game design & development",
  year: "2026",
  specs: { scope: "Three.js, pixel shaders, an idle economy, a fighting game, 74 sound clips, and one bus" },
  links: [
    { label: "Play Fuh You Dev Tycoon", href: "https://kaushrajesh.com/fuhdev/" },
    { label: "Source", href: "https://github.com/Kaush10/fuhdev" },
  ],
  hero: { image: title, alt: "The title screen. Dev stands in the aisle of a pixelated bus with six friends behind him, under a sign that says Hop On The Bus." },
  frames: [
    { ...copy.frames[0], image: shout, alt: "Dev leans into the camera and shouts Yo! Go back to middle school! while the six friends behind him cry laughing." },
    { ...copy.frames[1], image: seat, alt: "The bus cut open from the side at night. Sound waves fill the cabin from the front seats while Dev, in the back, says I am a seat." },
    { ...copy.frames[2], image: clapback, alt: "Dev and one of the kids square up in the rain outside a pixelated McDonald’s as Dev’s words, Go back to middle school!, fly across the street." },
  ],
} satisfies PublishedProject;
