import type { PublishedProject } from "..";
import library from "./library.webp";
import conflict from "./conflict.webp";
import saves from "./saves.webp";
import copy from "./copy.json";

export const kslop = {
  ...copy,
  category: "Products",
  stageTone: "dark",
  role: "Design & development",
  year: "2026",
  specs: { scope: "Storefront, save sync API, and the client library inside each game" },
  links: [{ label: "Open kslop", href: "https://kaushrajesh.com/kslop/" }],
  hero: { image: library, alt: "The kslop library, with a shelf of browser games." },
  frames: [
    { ...copy.frames[0], image: conflict, alt: "Nightline 90 asking which of two saves to keep, one from the cloud and one from this device." },
    { ...copy.frames[1], image: saves, alt: "The kslop saves page, listing progress in each game." },
  ],
} satisfies PublishedProject;
