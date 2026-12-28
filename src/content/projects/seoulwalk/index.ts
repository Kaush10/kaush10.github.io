import type { PublishedProject } from "..";
import walk from "./walk.webp";
import walkNarrow from "./walk-narrow.webp";
import route from "./route.webp";
import home from "./home.webp";
import ask from "./ask.webp";
import walkthrough from "./walkthrough.webp";
import plan from "./plan.webp";
import stop from "./stop.webp";
import detour from "./detour.webp";
import listen from "./listen.webp";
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
    { ...copy.frames[0], image: route, alt: "Post-study redesign of SeoulWalk's route preview: Gyeongbokgung Palace, Gwanghwamun Square, and Cheonggyecheon Stream numbered on a map and in a list with times and prices, 3 stops in 4 hours for 3,000 won, handles to reorder them, and a Save this route button." },
    { ...copy.frames[1], image: home, alt: "Post-study redesign of SeoulWalk's handoff: asked to go home, it says it doesn't know where home is, then shows the Korean search for Bukchon Hanok Village above an Open in Naver Map button." },
    { ...copy.frames[2], image: ask, alt: "Post-study redesign of SeoulWalk's walking view: a photo of a Haetae statue and the question \"Is this a lion or something?\", an answer being read aloud, two follow-up questions to tap, the visitor's position on a map, and buttons for Photo, Tap to talk, and Pause." },
  ],
  plates: [
    { image: walkthrough, video: new URL("./walkthrough.mp4", import.meta.url).pathname, caption: "The whole walk in half a minute.",
      alt: "Silent film of SeoulWalk's post-study redesign: a route is planned and saved, the visitor walks to the palace gate, asks aloud about a photo of a Haetae, taps the Admiral Yi Sun-sin Statue on the map, and opens Naver Map with the Korean name for Bukchon Hanok Village." },
    { image: plan, caption: "Stops that fit your hours and budget.",
      alt: "Post-study redesign of SeoulWalk's planner: a Wednesday start at 11:00 AM, 4 hours and 5,000 won chosen, three numbered stops picked and the National Palace Museum left out, a bar showing 4 hr of 4 hr used, and a Check this route button." },
    { image: stop, caption: "Hours, closing day and walk up front.",
      alt: "Post-study redesign of SeoulWalk's stop card for Gyeongbokgung Palace: Tuesday crossed out in the week, open until 6:00 PM with last entry at 5:00 PM, an 8 min walk up Sejong-daero drawn on the map, a 3,000 won ticket, and a Walk to the gate button." },
    { image: detour, caption: "What a detour does to the day.",
      alt: "Post-study redesign of SeoulWalk's detour card: the National Palace Museum, 3 min away and not on the route, with later times for the two stops still to come, a finish at 3:48 PM instead of 3:00, and buttons to add it next or keep the route." },
    { image: listen, caption: "Your words, shown as it hears them.",
      alt: "Post-study redesign of SeoulWalk while it listens: a photo of a Haetae statue, the words \"Is this a lion or some\" as they are heard, a sound wave, a note that it listens until you tap Done, and buttons for Cancel, Done, and Type." },
  ],
} satisfies PublishedProject;
