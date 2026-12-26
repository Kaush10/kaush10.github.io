import type { PublishedProject } from "..";
import screenTopDrawer from "./screen-top-drawer.webp";
import screenYixuanDiscs from "./screen-yixuan-discs.webp";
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
  hero: { image: screenTopDrawer, alt: "Today shows 182 of 240 Battery Charge, 400 of 400 engagement and the activity grid." },
  frames: [
    { ...copy.frames[0], image: screenYixuanDiscs, alt: copy.frames[0].caption },
  ],
} satisfies PublishedProject;
