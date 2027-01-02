import { PasskeyLockGate } from "@/components/auth/PasskeyLockGate";
import type { Metadata } from "next";
import { Neighbours } from "@/components/paper/Neighbours";
import { ProjectArticle } from "@/components/paper/ProjectArticle";
import stages from "@/components/paper/stages.json";
import { notFound } from "next/navigation";
import { PaperFrame } from "@/components/paper/PaperPage";
import { getProjectBySlug, listProjects } from "@/content/projects";
import { publicPage } from "@/lib/site-auth";
import "../article.css";

export const dynamicParams = false;

export function generateStaticParams() {
  return listProjects().map(({ slug }) => ({ slug }));
}

function getProject(slug: string) {
  return getProjectBySlug(slug) ?? notFound();
}

type Props = PageProps<"/work/[slug]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const { title, summary } = getProject(slug);
  return { title: `${title} · Kaush Rajesh`, description: summary, alternates: { canonical: publicPage(`project:${slug}`) } };
}

export default async function ProjectPage({ params }: Props) {
  const { slug } = await params;
  const project = getProject(slug);

  return (
    <PasskeyLockGate route={`project:${slug}`} title={project.title} links={project.links}>
      <PaperFrame>
        <main className="mx-auto w-full max-w-[1160px]">
          <ProjectArticle key={slug} project={project} slug={slug} hasDevice={Object.hasOwn(stages, slug)} />
          <Neighbours slug={slug} projects={listProjects().map(({ slug, title }) => ({ slug, title }))} />
        </main>
      </PaperFrame>
    </PasskeyLockGate>
  );
}
