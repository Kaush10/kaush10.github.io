import type { PublishedProject } from "..";
import hero from "./hero-light.webp";
import glance from "./glance-dark.webp";
import flow from "./flow-light.webp";

export const riduStation = {
  title: "Ridu Station",
  category: "Apps & Tools",
  role: "Design & iOS engineering",
  year: "2026",
  summary: "Battery Charge, daily check-ins and endgame timers for Zenless Zone Zero on iPhone and Apple Watch.",
  specs: { scope: "SwiftUI, WidgetKit, Live Activities and watchOS" },
  links: [
    { label: "Visit Ridu Station", href: "https://kaushrajesh.com/ridu-station/" },
    { label: "Source", href: "https://github.com/Kaush10/ridu-station" },
  ],
  lead: "“214 out of 240” still leaves me doing math. “Full at 12:17” tells me I can put my phone away until lunch. I wanted the answer to that small question to be as easy to find as the time.",
  hero: { image: hero, alt: "A metal instrument face reads 214 of 240, full at 12:17 PM, with a check-in due." },
  frames: [
    {
      heading: "How much fits on a wrist",
      paragraphs: [
        "The full face has space for a battery gauge, four daily rituals and two endgame cycles. On the Watch I split Today, Weeklies and Endgame into separate pages. I can check in from Today without getting my phone out.",
        "The harder decision was when to take up space on the Lock Screen. Battery gets a Live Activity in the last four hours before it fills. An unfinished endgame cycle gets one in its last day. When both qualify, Battery goes first.",
      ],
      image: glance,
      alt: "Sample records on the Station and Endgame widgets, a Live Activity and Apple Watch.",
      caption: "The same day, drawn at three sizes with sample data.",
    },
    {
      heading: "Keeping the account on the phone",
      paragraphs: [
        "Events, codes, the Codex and pull planning work as a guest. Linking HoYoLAB adds personal records. The phone talks to the sources directly and keeps the session in its Keychain. A widget needs a reading and a time. It has no use for a sign-in cookie.",
        "That boundary carries through the Swift packages. StationCore owns the clients, local storage and calculations, including the odds for pulls. The design kit supplies the shared face. Screens and widget timelines live in separate packages so a change to the phone layout can leave the Watch complication alone.",
      ],
      image: flow,
      alt: "Records flow from public sources and HoYoLAB to the phone. Only the phone holds the session.",
      caption: "Where the session stops and the records go on.",
    },
  ],
} satisfies PublishedProject;
