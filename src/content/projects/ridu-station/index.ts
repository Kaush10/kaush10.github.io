import type { PublishedProject } from "..";
import hero from "./hero-light.webp";
import glance from "./glance-dark.webp";
import flow from "./flow-light.webp";
import copy from "./copy.json";

export const riduStation = {
  ...copy,
  demo: "ridu-station",
  category: "Apps & Tools",
  stageTone: "light",
  role: "Design & iOS engineering",
  year: "2026",
  specs: { scope: "SwiftUI, WidgetKit, Live Activities, Keychain sync, and watchOS" },
  links: [
    { label: "Visit Ridu Station", href: "https://kaushrajesh.com/ridu-station/" },
    { label: "Source", href: "https://github.com/Kaush10/ridu-station" },
  ],
  hero: {
    image: hero,
    alt: "Today shows the Inter-Knot Pass ticket over a chart of 13,590 Polychromes collected, 182 of 240 Battery Charge full at 3:29 PM, and the HoYoLAB check-in, between the launch visor and the claimed check-in.",
  },
  frames: [
    { ...copy.frames[0], image: glance, video: new URL("./clip-agents.mp4", import.meta.url).pathname, alt: "Yixuan's and Remielle's Drive Discs side by side, with a grade on all six slots and the substat rolls of the selected disc." },
    { ...copy.frames[1], image: flow, video: new URL("./clip-codex.mp4", import.meta.url).pathname, alt: "The Codex W-Engine shelf, the Qingming Birdcage W-Engine page, and the Bangboo shelf." },
  ],
} satisfies PublishedProject;
