import { PasskeyLockGate } from "@/components/auth/PasskeyLockGate";
import type { Metadata } from "next";
import { ProjectArticle } from "@/components/paper/ProjectArticle";
import { notFound } from "next/navigation";
import { PaperFrame } from "@/components/paper/PaperPage";
import { getProjectBySlug, listProjects } from "@/content/projects";

export const dynamicParams = false;

export function generateStaticParams() {
  return listProjects().map(({ slug }) => ({ slug }));
}

function getProject(slug: string) {
  return getProjectBySlug(slug) ?? notFound();
}

type Props = PageProps<"/projects/[slug]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { title, summary } = getProject((await params).slug);
  return { title: `${title} · Kaush Rajesh`, description: summary };
}

export default async function ProjectPage({ params }: Props) {
  const { slug } = await params;
  const project = getProject(slug);
  const projects = listProjects();
  const position = projects.findIndex(project => project.slug === slug);
  const previous = projects.at(position - 1)!;
  const next = projects[(position + 1) % projects.length];

  return (
    <PasskeyLockGate route={`project:${slug}`} title={project.title}>
      <PaperFrame current="/projects/">
        <main className="mx-auto w-full max-w-[1160px]">
          <ProjectArticle key={slug} project={project} slug={slug} />
          {projects.length > 1 && (
            <nav aria-label="Other projects" className="article-end">
              <a href={`/projects/${previous.slug}/`}><small>← Previous</small>{previous.title}</a>
              <a href={`/projects/${next.slug}/`}><small>Next →</small>{next.title}</a>
            </nav>
          )}
        </main>
      </PaperFrame>
    </PasskeyLockGate>
  );
}
