import { NIGHT_PRINTS } from "@/components/horizon/print-light";
import { listProjects, type StageTone } from "./projects";

/** A `night` print has its own dark light. The rest are clear, and lit by the strip. */
export type Preview = { title: string; slug: string; stageTone: StageTone; night: boolean };

export function listPreviews(): Preview[] {
  return listProjects().filter(project => !project.draft).map(({ title, slug, stageTone }) => ({ title, slug, stageTone, night: slug in NIGHT_PRINTS }));
}
