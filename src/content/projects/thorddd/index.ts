import type { PublishedProject } from "..";
import canvas from "./canvas.webp";
import copy from "./copy.json";

export const thorDDD = {
  ...copy,
  category: "Apps & Tools",
  stageTone: "dark",
  role: "Design & Windows engineering",
  year: "2026",
  specs: { scope: "Electron, USB over ADB, scrcpy streams, display canvas, profiles, and crash recovery" },
  links: [
    { label: "Visit ThorDDD", href: "https://kaushrajesh.com/ThorDDD/" },
    { label: "Source", href: "https://github.com/Kaush10/ThorDDD" },
  ],
  hero: { image: canvas, alt: "ThorDDD display canvas in demo mode showing a vertical two-monitor layout with lower display set to Auto (4)." },
  frames: [],
} satisfies PublishedProject;
