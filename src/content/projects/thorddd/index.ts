import type { PublishedProject } from "..";
import light from "./light.webp";
import dark from "./dark.webp";
import copy from "./copy.json";

export const thorDDD = {
  ...copy,
  category: "Apps & Tools",
  role: "Design & Windows engineering",
  year: "2026",
  specs: { scope: "Electron, USB over ADB, display placement and session recovery" },
  demo: "thorddd",
  links: [
    { label: "Source", href: "https://github.com/Kaush10/ThorDDD" },
  ],
  hero: { image: light, alt: "ThorDDD assigns the top screen to a 2560 by 1440 monitor and the bottom to a 1920 by 1080 monitor." },
  frames: [
    { ...copy.frames[0], image: dark, alt: "The active dual-screen session shows the elapsed time, resolution and bandwidth for both displays." },
  ],
} satisfies PublishedProject;
