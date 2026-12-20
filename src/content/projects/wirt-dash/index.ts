import type { PublishedProject } from "..";
import title from "./title.webp";
import tracks from "./tracks.webp";
import rooftops from "./rooftops.webp";

export const wirtDash = {
  title: "Wirt Dash",
  category: "Experiments",
  role: "Game design & development",
  year: "2026",
  summary: "A browser platformer about finding a clean line through a city at night.",
  specs: { scope: "Canvas, level design, keyboard, touch and controller input" },
  demo: "wirt-dash",
  links: [
    { label: "Play Wirt Dash", href: "/wirt-dash/" },
  ],
  lead: "Right at the start, a shallow arc of records guides your jump across the first rooftop gap. Follow the curve and you land clean; clip past one and you immediately want another run at it, without needing a tutorial popup to explain the controls.",
  hero: { image: title, alt: "The Wirt Dash title screen above the railway at night." },
  frames: [
    {
      heading: "Ten tracks like a stack of records",
      paragraphs: [
        "I designed the level select like flipping through a crate of vinyl, giving each of the ten tracks its own sleeve art, tempo, best time, and remaining collectible count. Putting your personal best right beside an incomplete set gives speedrunners and completionists completely different excuses to jump back in.",
        "On a first run you’re mostly scanning ahead for the next safe ledge, while later runs are all about carrying momentum straight across gaps. Lines of pickups act like sightlines you can read at speed, even when you decide to skip them for a faster route.",
      ],
      image: tracks,
      alt: "The track list with After Hours selected and a cassette showing the skyline at sunset.",
      caption: "After Hours, the first of ten tracks.",
    },
    {
      heading: "Controls, movement, and single-file delivery",
      paragraphs: [
        "Movement, aim, jump, and dash all run through one input layer for keyboard, gamepad, and touch. The double jump buys you a beat in midair to correct your angle, while the dash locks you onto a committed line (saving it for the apex of a jump usually opens up the cleanest landing).",
        "The whole game (canvas engine, art, and audio) ships inside one standalone HTML file, and I embedded that exact build above. It stays click-to-play on purpose so reading the article doesn’t blast music out of nowhere or steal your arrow keys while scrolling.",
      ],
      image: rooftops,
      alt: "The first rooftop in After Hours, with a line of records leading over a gap in the sunset.",
      caption: "Opening rooftop jump in After Hours.",
    },
  ],
} satisfies PublishedProject;
