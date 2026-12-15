import type { StaticImageData } from "next/image";
import { vinskal } from "./vinskal";

export type ProductScreen = {
  image: StaticImageData;
  alt: string;
};

type ProjectDetails = {
  title: string;
  role: string;
  year: string;
  summary: string;
  links: { label: string; href: `https://${string}` }[];
  specs: { scope: string };
  frames: (ProductScreen & { caption: string })[];
};

export type PublishedProject = ProjectDetails & { draft?: false; hero: ProductScreen };
export type DraftProject = ProjectDetails & { draft: true; hero?: ProductScreen };
export type Project = PublishedProject | DraftProject;

const projects: Record<string, Project> = { vinskal };

export function includeProjectDrafts() {
  return process.env.NODE_ENV === "development" || process.env.SHOW_PROJECT_DRAFTS === "1";
}

export function listProjects() {
  return Object.entries(projects)
    .filter(([, project]) => !project.draft || includeProjectDrafts())
    .map(([slug, project]) => ({ slug, ...project }));
}

export function getProjectBySlug(slug: string) {
  return listProjects().find((project) => project.slug === slug);
}
