import type { StaticImageData } from "next/image";
import { listProjects } from "./projects";
import wirtDash from "./wirt-dash/cover.webp";
import daybreak from "./wirt-dash/run.webp";

export type Preview = {
  title: string;
  href: `/${string}` | `https://${string}`;
  image: StaticImageData;
  hoverImage?: StaticImageData;
};

// Standalone pages and external links follow the published projects.
const links: Preview[] = [
  { title: "Wirt Dash", href: "/wirt-dash/", image: wirtDash, hoverImage: daybreak },
];

export function listPreviews(): Preview[] {
  const previews: Preview[] = [];
  for (const project of listProjects()) {
    if (project.draft) continue;
    previews.push({
      title: project.title,
      href: `/projects/${project.slug}/`,
      image: project.hero.image,
      hoverImage: project.frames.at(-1)?.image,
    });
  }
  return [...previews, ...links];
}
