import type { DraftProject } from "..";
import library from "./library.webp";
import game from "./game.webp";
import saves from "./saves.webp";
import conflict from "./conflict.webp";
import copy from "./copy.json";

export const kslop = {
  ...copy,
  draft: true,
  category: "Products",
  stageTone: "dark",
  role: "Design & development",
  year: "2026",
  specs: { scope: "Storefront, save sync API, and the client library inside each game" },
  links: [{ label: "Open kslop", href: "https://kaushrajesh.com/kslop/" }],
  hero: { image: library, alt: "The kslop library on NIGHTLINE 90, with four games on the shelf below." },
  frames: [
    { ...copy.frames[0], image: game, alt: "The NIGHTLINE 90 page in kslop. Beside a pink Play button it reads 17 of 48 stars, synced just now." },
    { ...copy.frames[1], image: saves, alt: "The Saves page. NIGHTLINE 90 has matching saves in the cloud and on this device, with the contents of the save below." },
    { ...copy.frames[2], image: conflict, alt: "A dialog over the game asks which save to keep. The cloud has 17 of 48 stars and this device has 14." },
  ],
} satisfies DraftProject;
