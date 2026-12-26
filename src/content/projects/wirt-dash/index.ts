import type { PublishedProject } from "..";
import title from "./title.webp";
import tracks from "./tracks.webp";
import rooftops from "./rooftops.webp";
import copy from "./copy.json";

export const wirtDash = {
  ...copy,
  category: "Experiments",
  stageTone: "dark",
  role: "Game design & development",
  year: "2026",
  specs: { scope: "Canvas engine, movement tuning, Gold Line ghosts, keyboard, touch, and gamepad" },
  demo: "wirt-dash",
  links: [
    { label: "Play Wirt Dash", href: "/wirt-dash/" },
  ],
  hero: { image: title, video: new URL("./title.mp4", import.meta.url).pathname, alt: "The runner streaks past a Ferris wheel above the Freefall skyline." },
  frames: [
    { ...copy.frames[0], image: tracks, video: new URL("./tracks.mp4", import.meta.url).pathname, alt: "The runner dashes above the Gold ghost in Freefall with a live split beside the timer." },
    { ...copy.frames[1], image: rooftops, video: new URL("./rooftops.mp4", import.meta.url).pathname, alt: "The runner leaps between rails and red-edged platforms above Carbon’s monochrome rooftops." },
  ],
} satisfies PublishedProject;
