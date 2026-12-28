"use client";

import { Arrow } from "@/components/Arrow";
import { useOrdered, useShown } from "@/components/useShown";

/** The projects on either side of this one in Work, among those that are listed. */
export function Neighbours({ slug, projects }: { slug: string; projects: { slug: string; title: string }[] }) {
  const shown = useShown("showInProjects");
  const around = useOrdered("work", projects).filter((project) => project.slug === slug || shown(`project:${project.slug}`));
  if (around.length < 2) return null;
  const position = around.findIndex((project) => project.slug === slug);
  const previous = around.at(position - 1)!;
  const next = around[(position + 1) % around.length];
  return (
    <nav aria-label="Other work" className="article-end">
      <a href={`/work/${previous.slug}/`}><small><Arrow direction="left" /> Previous</small>{previous.title}</a>
      <a href={`/work/${next.slug}/`}><small>Next <Arrow /></small>{next.title}</a>
    </nav>
  );
}
