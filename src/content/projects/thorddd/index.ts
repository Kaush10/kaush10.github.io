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
  lead: "I wanted to leave the Thor closed on my desk. With the cable plugged in, the top screen should appear on my main monitor and the bottom one below it. When I’m done, I want the handheld back the way I left it.",
  hero: { image: light, alt: "The light Electron console pairs the two Thor streams with a 2560 by 1440 and a 1920 by 1080 monitor." },
  closing: {
    heading: "The last step is undoing it",
    paragraphs: [
      "Closing both windows is only part of undocking. The secondary display still has a size and density override, and the PC is on a desktop it didn’t have a minute ago.",
      "I keep a session journal so the app has a record of what it changed, even if it quits halfway through. On the next launch it can check for work left over from the last session. I want to be able to unplug the Thor, open the lid and pick up where I left off.",
    ],
  },
  frames: [
    {
      heading: "Two kinds of pixels",
      paragraphs: [
        "The original launcher used a vertical offset to put the second window under the first. That works on my desk until Windows scales one display differently or I move it to the left. Then even the sign of the offset can change.",
        "The Electron app reads monitor bounds and converts desktop coordinates to screen pixels. It keeps the Android display IDs separate from the Windows destinations. ADB handles the device and scrcpy opens a stream for each panel on a dedicated virtual desktop.",
        "Maximum pairs 99 and 48 Mbps with raw audio. Balanced drops to 48 and 24, runs at 60 frames a second and uses Opus. The browser console above lets you try the mapping with a sample pair of monitors. All the hardware stays out of it.",
      ],
      image: dark,
      alt: "The dark companion shows a connected Thor, the two display targets and the Maximum 99M preset.",
      caption: "The desktop companion in dark mode, ready to start.",
    },
  ],
} satisfies PublishedProject;
