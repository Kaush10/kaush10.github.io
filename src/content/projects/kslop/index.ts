import type { PublishedProject } from "..";
import conflict from "./conflict.webp";
import copy from "./copy.json";

export const kslop = {
  ...copy,
  category: "Products",
  stageTone: "dark",
  role: "Design & development",
  year: "2026",
  specs: { scope: "Storefront, save sync API, and the client library inside each game" },
  links: [{ label: "Open kslop", href: "https://kaushrajesh.com/kslop/" }],
  hero: { image: conflict, alt: "Demo save choice with 17 of 48 stars in the cloud and 14 of 48 on this device." },
  frames: [],
} satisfies PublishedProject;
