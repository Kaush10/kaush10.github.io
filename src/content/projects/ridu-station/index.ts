import type { PublishedProject } from "..";
import hero from "./hero-light.webp";
import glance from "./glance-dark.webp";
import flow from "./flow-light.webp";
import copy from "./copy.json";

export const riduStation = {
  ...copy,
  demo: "ridu-station",
  category: "Apps & Tools",
  role: "Design & iOS engineering",
  year: "2026",
  specs: { scope: "SwiftUI, WidgetKit, Live Activities and watchOS" },
  links: [
    { label: "Visit Ridu Station", href: "https://kaushrajesh.com/ridu-station/" },
    { label: "Source", href: "https://github.com/Kaush10/ridu-station" },
  ],
  hero: {
    image: hero,
    video: new URL("./first-signal.mp4", import.meta.url).pathname,
    alt: "The opening film beside Today with Battery Charge, time to full and daily check-in rewards.",
  },
  frames: [
    { ...copy.frames[0], image: glance, alt: "The Pulls drawer shows the odds for both targets, then the patch income and the probability curve." },
    { ...copy.frames[1], image: flow, alt: "Yixuan's build grade beside the Dead End Butcher trial conditions and score thresholds." },
  ],
} satisfies PublishedProject;
