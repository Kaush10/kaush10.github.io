import type { Metadata } from "next";
import { CorpStage } from "@/components/paper/CorpStage";
import { DockStage, GameStage } from "@/components/paper/LiveStages";
import { ProjectGallery } from "@/components/paper/ProjectGallery";
import { RiduPhoneStage } from "@/components/paper/RiduPhoneStage";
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
  const { title, role, year, summary, links, specs, hero, frames, draft, demo, lead, closing } = getProject(slug);
  const details = { Role: role, Scope: specs.scope, Year: year };
  const projects = listProjects();
  const position = projects.findIndex(project => project.slug === slug);
  const previous = projects.at(position - 1)!;
  const next = projects[(position + 1) % projects.length];

  return (
    <PaperFrame current="/projects/">
      <main className="mx-auto w-full max-w-[1160px]">
        <article>
          <header className="article-header">
            <div>
              <a className="mb-5 inline-block text-sm hover:underline" href="/projects/">← All projects</a>
              <h1 className="paper-title font-serif">
                <span>{title}</span>
              </h1>
              <p className="mt-6 font-mono text-xs tracking-tight text-[#555550]">
                {draft && <span className="mr-3">[draft]</span>}
                {role} {role && year && <span className="mx-2 text-ink-soft">/</span>} {year}
              </p>
            </div>
            <div className="max-w-[28rem]">
              <p className="text-[clamp(18px,1.55vw,23px)] leading-[1.4] tracking-[-0.025em] text-balance">{summary}</p>
              {links.length > 0 && <div className="mt-5 flex flex-wrap gap-x-7 gap-y-2 text-[15px]">
                {links.map(({ href, label }) => (
                  <a key={href} href={href} target="_blank" rel="noreferrer" className="border-b border-ink/40 pb-1 hover:border-ink">
                    {label} <span aria-hidden>↗</span>
                  </a>
                ))}
              </div>}
            </div>
          </header>
          {demo === "corp" && <CorpStage />}
          {demo === "ridu-station" && <RiduPhoneStage />}
          {demo === "thorddd" && <DockStage />}
          {demo === "wirt-dash" && <GameStage />}
          <ProjectGallery {...{ hero, frames, title, demo, lead, closing }}>
            <dl className="mt-6 grid grid-cols-[1fr_auto] gap-4 py-6 sm:grid-cols-[1fr_2.5fr_1fr] max-sm:[&>div:nth-child(2)]:order-last max-sm:[&>div:nth-child(2)]:col-span-full">
              {Object.entries(details).map(([label, value]) => (
                <div key={label}>
                  <dt className="font-mono text-[10px] tracking-[0.16em] text-[#555550] uppercase">{label}</dt>
                  <dd className="mt-2 text-[13px] leading-snug text-pretty sm:text-[15px]">{value}</dd>
                </div>
              ))}
            </dl>
          </ProjectGallery>
        </article>
        {projects.length > 1 && (
          <nav aria-label="Other projects" className="article-end">
            <a href={`/projects/${previous.slug}/`}><small>← Previous</small>{previous.title}</a>
            <a href={`/projects/${next.slug}/`}><small>Next →</small>{next.title}</a>
          </nav>
        )}
      </main>
    </PaperFrame>
  );
}
