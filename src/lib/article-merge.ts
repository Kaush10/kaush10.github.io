import type { ArticleCopy } from "@/components/admin/github-publish";
import type { Project } from "@/content/projects";

export function mergeArticleCopy(project: Project, copy?: ArticleCopy): Project {
  if (!copy) return project;
  const { title, summary, lead } = copy;
  return {
    ...project, title, summary, lead,
    links: copy.links ?? project.links,
    closing: copy.closing ?? project.closing,
    frames: project.frames.map((frame, i) => {
      if (i >= copy.frames.length) return frame;
      const { caption, heading, paragraphs } = copy.frames[i];
      return { ...frame, caption, heading, paragraphs };
    }),
  };
}
