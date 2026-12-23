import type { PublishedProject } from "..";
import title from "./title.webp";
import tracks from "./tracks.webp";
import rooftops from "./rooftops.webp";
import copy from "./copy.json";

export const wirtDash = {
  ...copy,
  category: "Experiments",
  role: "Game design & development",
  year: "2026",
  specs: { scope: "Canvas engine, movement tuning, Gold Line ghosts, keyboard, touch, and gamepad" },
  demo: "wirt-dash",
  links: [
    { label: "Play Wirt Dash", href: "/wirt-dash/" },
  ],
  hero: { image: title, video: new URL("./title.mp4", import.meta.url).pathname, alt: "Wirt Dash title screen above the railway at night." },
  frames: [
    { ...copy.frames[0], image: tracks, video: new URL("./tracks.mp4", import.meta.url).pathname, alt: "Track selection with a sleeve, tempo, best time and record count for each track." },
    { ...copy.frames[1], image: rooftops, video: new URL("./rooftops.mp4", import.meta.url).pathname, alt: "A run across the opening rooftops in After Hours, collecting six records." },
  ],
} satisfies PublishedProject;
