import type { StaticImageData } from "next/image";
import { listProjects } from "./projects";

export type Preview = {
  title: string;
  href: `/${string}` | `https://${string}`;
  image: StaticImageData;
  hoverImage?: StaticImageData;
};

// Add articles or external links here. Published projects follow automatically.
const links: Preview[] = [];

export function listPreviews(): Preview[] {
  const previews = [...links];
  for (const project of listProjects()) {
    if (project.draft) continue;
    previews.push({
      title: project.title,
      href: `/projects/${project.slug}/`,
      image: project.hero.image,
      hoverImage: project.frames.at(-1)?.image,
    });
  }
  return previews;
}
