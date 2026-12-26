import type { PublishedProject } from "..";
import session from "./session.webp";
import canvas from "./canvas.webp";
import profiles from "./profiles.webp";
import diagnostics from "./diagnostics.webp";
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
  hero: {
    image: session,
    alt: "ThorDDD active dual-screen session showing elapsed time, 120 Hz stream bitrates for both displays, and live reconnect and error counters.",
  },
  frames: [
    {
      ...copy.frames[0],
      image: canvas,
      alt: "Drag-and-drop Windows monitor arrangement canvas mapping top and bottom Ayn Thor screens with Android resolution and density controls.",
    },
    {
      ...copy.frames[1],
      image: profiles,
      alt: "Saved per-game display and bitrate profiles in ThorDDD Preferences.",
    },
    {
      ...copy.frames[2],
      image: diagnostics,
      alt: "Pre-flight checks for ADB, scrcpy, virtual desktop helper, and monitor layout beside redacted diagnostics and emergency display recovery.",
    },
  ],
} satisfies PublishedProject;
