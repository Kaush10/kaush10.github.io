import type { PublishedProject } from "..";
import title from "./title.webp";
import soar from "./soar.webp";
import relay from "./relay.webp";
import atlas from "./atlas.webp";
import photo from "./photo.webp";
import copy from "./copy.json";

export const cyberworlds = {
  ...copy,
  category: "Experiments",
  role: "Game design & development",
  year: "2026",
  specs: { scope: "Headless simulation, realm data, Three.js rendering, Blender pipeline, and WebAudio score" },
  links: [
    { label: "Play Cyberworlds", href: "https://kaushrajesh.com/cyberworlds/" },
    { label: "Source", href: "https://github.com/Kaush10/cyberworlds" },
  ],
  hero: { image: title, alt: "The Cyberworlds title screen: a small skiff on calm water in front of a colossal stone arch with a ring hanging inside it." },
  frames: [
    { ...copy.frames[0], image: soar, alt: "The skiff banks with its amber foils spread wide over a turquoise lagoon, with the astrolabe's rings and the Meridian Gate below." },
    { ...copy.frames[1], image: relay, alt: "A petaled stone relay glows on its islet while a giant ray breaches in front of the astrolabe's rings and the skiff waits on the water." },
    { ...copy.frames[2], image: atlas, alt: "The Realm Atlas shows seven numbered stations along an arc, with The Glass Meridian selected and two of three relays awake." },
    { ...copy.frames[3], image: photo, alt: "Photo Mode frames the skiff in flight beside the arch, with a shutter button, a lens scale at 20 mm, and orbit controls." },
  ],
} satisfies PublishedProject;
