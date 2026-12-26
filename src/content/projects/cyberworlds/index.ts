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
  stageTone: "dark",
  role: "Game design & development",
  year: "2026",
  specs: { scope: "Headless simulation, realm data, Three.js rendering, Blender pipeline, and WebAudio score" },
  links: [
    { label: "Play Cyberworlds", href: "https://kaushrajesh.com/cyberworlds/" },
    { label: "Source", href: "https://github.com/Kaush10/cyberworlds" },
  ],
  hero: { image: title, alt: "The Voyager faces a tilted disc of green glass rising out of the sea at sunrise in The Glass Meridian." },
  frames: [
    { ...copy.frames[0], image: soar, alt: "The Voyager glides above the clouds toward the suspended towers of The Alabaster Zenith." },
    { ...copy.frames[1], image: relay, alt: "A mountain and its reflection meet in the still water of The Crystalline Conduit." },
    { ...copy.frames[2], image: atlas, alt: "The Realm Atlas shows all seven stations lit, with The Quiet Continuum selected and its Codex entry visible." },
    { ...copy.frames[3], image: photo, alt: "The Voyager crosses the shallow water of the final sanctuary toward a glowing ring in The Quiet Continuum." },
  ],
} satisfies PublishedProject;
