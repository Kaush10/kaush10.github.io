import type { PublishedProject } from "..";
import walk from "./walk.webp";
import walkNarrow from "./walk-narrow.webp";
import route from "./route.webp";
import home from "./home.webp";
import ask from "./ask.webp";
import copy from "./copy.json";

export const seoulwalk = {
  ...copy,
  category: "Apps & Tools",
  stageTone: "light",
  role: "UI design, Expo frontend & formative study",
  year: "2026",
  specs: {
    scope: "Expo SDK 54, React Native, Leaflet, Zustand, and a six-person formative study at Yonsei University (backend by Hwi Joo Park: FastAPI, ChromaDB, Tavily, Naver)",
  },
  links: [],
  hero: {
    image: walk,
    narrow: walkNarrow,
    alt: "SeoulWalk's field prototype beside its post-study redesign. In the prototype, a card covers the Admiral Yi Sun-sin Statue pin and a menu floats between map and chat. In the redesign, the pins and route are red on a gray map, your position is labeled You, and a removable Admiral Yi Sun-sin Statue chip sits above the question bar.",
  },
  frames: [
    { ...copy.frames[0], image: route, alt: "Post-study redesign of SeoulWalk's route preview: Gyeongbokgung Palace, Gwanghwamun Square, and Cheonggyecheon Stream numbered on a map and in a list with times and prices, handles to reorder them, and a Save this route button." },
    { ...copy.frames[1], image: home, alt: "Post-study redesign of SeoulWalk's handoff: asked to go home, it says it doesn't know where home is, then shows the Korean search for Bukchon Hanok Village above an Open in Naver Map button." },
    { ...copy.frames[2], image: ask, alt: "Post-study redesign of SeoulWalk's walking view: a photo of a Haetae statue and the question \"Is this a lion or something?\", an answer being read aloud, the visitor's position on a map, and buttons for Photo, Tap to talk, and Pause." },
  ],
} satisfies PublishedProject;
