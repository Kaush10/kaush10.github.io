import type { PublishedProject } from "..";
import hero from "./hero-light.webp";
import glance from "./glance-dark.webp";
import flow from "./flow-light.webp";

export const riduStation = {
  title: "Ridu Station",
  category: "Apps & Tools",
  role: "Design & iOS engineering",
  year: "2026",
  summary: "Battery Charge, daily check-ins, and endgame timers for Zenless Zone Zero on iPhone and Apple Watch.",
  specs: { scope: "SwiftUI, WidgetKit, Live Activities and watchOS" },
  links: [
    { label: "Visit Ridu Station", href: "https://kaushrajesh.com/ridu-station/" },
    { label: "Source", href: "https://github.com/Kaush10/ridu-station" },
  ],
  lead: "Seeing “214 out of 240” still makes me do mental math every time I check it. Seeing “Full at 12:17” tells me right away that I can put my phone down until lunch, and I wanted that answer to be as quick to read as the clock.",
  hero: { image: hero, alt: "A metal instrument face reads 214 of 240, full at 12:17 PM, with a check-in due." },
  frames: [
    {
      heading: "Designing down to a Watch face",
      paragraphs: [
        "On iPhone, the main instrument face has room for the battery gauge, four daily rituals, and two endgame cycles all together. Trying to cram that onto a wrist falls apart fast, so the Watch app splits Today, Weeklies, and Endgame into separate pages where I can tap through a quick check-in without pulling my phone out.",
        "The trickier call was deciding when the app actually deserves space on the Lock Screen. Battery only spins up a Live Activity during the final four hours before it caps, and an unfinished endgame cycle only shows up on its last day. If both overlap, Battery takes priority so the Lock Screen never gets noisy.",
      ],
      image: glance,
      alt: "Sample records on the Station and Endgame widgets, a Live Activity and Apple Watch.",
      caption: "One day’s sample data across three surfaces.",
    },
    {
      heading: "Keeping sign-in strictly on the phone",
      paragraphs: [
        "You can browse events, redemption codes, the Codex, and pull planning as a guest, then link HoYoLAB if you want your own timers and records synced. The phone talks straight to those sources and stores the session in its Keychain, while widgets only ever receive the computed reading and timestamp instead of a sign-in cookie.",
        "That same separation runs through the Swift packages. StationCore owns the API clients, local persistence, and math like pull odds, and a shared design kit handles the instrument styling. Phone screens and widget timelines stay in separate packages so tweaking an iPhone view never accidentally breaks a Watch complication.",
      ],
      image: flow,
      alt: "Records flow from public sources and HoYoLAB to the phone. Only the phone holds the session.",
      caption: "Session stays on iPhone; readings sync out.",
    },
  ],
} satisfies PublishedProject;
