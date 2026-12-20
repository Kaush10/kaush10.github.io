import type { PublishedProject } from "..";
import title from "./title.webp";
import tracks from "./tracks.webp";
import rooftops from "./rooftops.webp";

export const wirtDash = {
  title: "Wirt Dash",
  category: "Experiments",
  role: "Game design & development",
  year: "2026",
  summary: "A browser platformer about finding a line through a city at night.",
  specs: { scope: "Canvas, level design, keyboard, touch and controller input" },
  demo: "wirt-dash",
  links: [
    { label: "Play Wirt Dash", href: "/wirt-dash/" },
  ],
  lead: "The first few records make a shallow arc over a gap. Follow them and you land on the next roof. Miss one and you already have a reason to go back. That little curve does most of the teaching.",
  hero: { image: title, alt: "The Wirt Dash title screen above the railway at night." },
  frames: [
    {
      heading: "A track list for a city",
      paragraphs: [
        "I built the level picker like a stack of records. Each track has its own sleeve, tempo and count of things left to find. You can see a best time and an incomplete collection on the same screen. Those are two very different invitations to play again.",
        "On a first pass I’m looking for the next safe landing. On the next one I’m trying to carry speed through it. A row of pickups gives me a route I can read at a glance, even when I decide to skip it.",
      ],
      image: tracks,
      alt: "The track list with After Hours selected and a cassette showing the skyline at sunset.",
      caption: "After Hours, the first of ten tracks.",
    },
    {
      heading: "One jump, three ways to ask for it",
      paragraphs: [
        "The game reads movement, aim, jump and dash from keys, a controller or touches. A second jump in the air buys time to change direction. The dash commits you to a line. Try waiting until the top of the jump before you use it.",
        "The canvas, art and sound travel together in a single HTML file. I kept that same build here. The game only loads when you press Play, so you can read the page without starting the music or giving the arrow keys to the game.",
      ],
      image: rooftops,
      alt: "The first rooftop in After Hours, with a line of records leading over a gap in the sunset.",
      caption: "The opening jump in After Hours.",
    },
  ],
} satisfies PublishedProject;
