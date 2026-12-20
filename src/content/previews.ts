import { listProjects } from "./projects";

export type Preview = { title: string; slug: string };

export function listPreviews(): Preview[] {
  return listProjects().filter(project => !project.draft).map(({ title, slug }) => ({ title, slug }));
}
