import { listProjects, type StageTone } from "./projects";

export type Preview = { title: string; slug: string; stageTone: StageTone };

export function listPreviews(): Preview[] {
  return listProjects().filter(project => !project.draft).map(({ title, slug, stageTone }) => ({ title, slug, stageTone }));
}
