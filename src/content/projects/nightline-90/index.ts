import type { PublishedProject } from "..";
import title from "./title.webp";
import loop from "./loop.webp";
import wacker from "./wacker.webp";
import shore from "./shore.webp";
import photo from "./photo.webp";
import copy from "./copy.json";

export const nightline90 = {
  ...copy,
  hideFromLanding: true,
  category: "Experiments",
  role: "Game design & development",
  year: "2026",
  specs: { scope: "Route design, driving physics, traffic, car models and WebGL rendering" },
  links: [
    { label: "Play NIGHTLINE 90", href: "https://kaushrajesh.com/nightline-90/" },
    { label: "Source", href: "https://github.com/Kaush10/nightline-90" },
  ],
  hero: { image: title, alt: "The NIGHTLINE 90 car selector beside a GT-90 Fastback on a wet expressway, with the Chicago skyline behind it." },
  frames: [
    { ...copy.frames[0], image: loop, alt: "Windshield wipers sweep across a view of the Loop from the driver's seat. The dashboard reads 99 mph." },
    { ...copy.frames[1], image: wacker, alt: "Two strips of amber light trace the low ceiling above the car on Lower Wacker Drive." },
    { ...copy.frames[2], image: shore, alt: "A blue car approaches a white arch on Lake Shore Drive, with apartment towers on the left and waves on the right." },
    { ...copy.frames[3], image: photo, alt: "Photo Mode looks down at the blue Interceptor and its twin gold stripes, with the orbit and save controls below." },
  ],
} satisfies PublishedProject;
