import type { PublishedProject } from "..";
import light from "./light.webp";
import dark from "./dark.webp";

export const thorDDD = {
  title: "ThorDDD",
  category: "Apps & Tools",
  role: "Design & Windows engineering",
  year: "2026",
  summary: "Plug a closed Ayn Thor into a Windows PC and play across two monitors.",
  specs: { scope: "Electron, USB over ADB, display placement and session recovery" },
  demo: "thorddd",
  links: [
    { label: "Source", href: "https://github.com/Kaush10/ThorDDD" },
  ],
  lead: "I wanted to drop my Ayn Thor closed on the desk, plug in one cable, and have the top screen show up on my main monitor with the bottom screen right underneath it. Just as important, when I unplug it, I want the handheld back in the exact state I left it.",
  hero: { image: light, alt: "The light Electron console pairs the two Thor streams with a 2560 by 1440 and a 1920 by 1080 monitor." },
  closing: {
    heading: "Clean teardown matters as much as docking",
    paragraphs: [
      "Closing both stream windows only gets you halfway back to normal. The secondary panel still carries a custom resolution and density override, and Windows is still sitting on a virtual desktop that didn’t exist a minute ago.",
      "To make sure a crash or sudden unplug doesn’t leave things scrambled, the app writes a session journal of every display change it makes. On the next launch it checks for leftover state and cleans it up, so I can unplug the Thor, flip the lid open, and pick up right where I stopped.",
    ],
  },
  frames: [
    {
      heading: "Mapping Android panels onto real monitors",
      paragraphs: [
        "My first script just used a fixed vertical offset to place the second window underneath the first. That worked fine on one desk layout until Windows scaled one monitor differently or I moved the secondary display to the left, which flipped the math completely.",
        "The Electron companion reads actual monitor bounds from Windows and converts desktop coordinates into real screen pixels, keeping Android display IDs cleanly decoupled from Windows targets. Under the hood, ADB manages the handheld while scrcpy opens a separate stream for each panel onto its own virtual desktop.",
        "Presets trade bandwidth against latency: Maximum runs at 99 and 48 Mbps with raw audio, while Balanced steps down to 48 and 24 Mbps at 60 frames a second with Opus. You can try the layout mapping in the simulator above using a sample pair of monitors, with zero hardware access involved.",
      ],
      image: dark,
      alt: "The dark companion shows a connected Thor, the two display targets and the Maximum 99M preset.",
      caption: "Dark-mode companion ready to start a session.",
    },
  ],
} satisfies PublishedProject;
