import type { PublishedProject } from "..";
import screenTopDrawer from "./screen-top-drawer.webp";
import screenYixuanDiscs from "./screen-yixuan-discs.webp";
import screenWEngines from "./screen-w-engines.webp";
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
  hero: { image: screenTopDrawer, alt: "Ridu Station's Today screen with the Top Drawer open." },
  frames: [
    { ...copy.frames[0], image: screenYixuanDiscs, alt: "Yixuan's Drive Discs and their grades in Ridu Station." },
    { ...copy.frames[1], image: screenWEngines, alt: "The W-Engine list in Ridu Station's Codex." },
  ],
} satisfies PublishedProject;
