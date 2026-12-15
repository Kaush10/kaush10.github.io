import type { Metadata } from "next";
import { ProjectGallery } from "@/components/paper/ProjectGallery";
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
  const { title, role, year, summary, links, specs, hero, frames, draft } = getProject(slug);
  const details = { Role: role, Scope: specs.scope, Year: year };
  const others = listProjects().filter((other) => other.slug !== slug);

  return (
    <PaperFrame current="/projects/">
      <main className="mx-auto w-full max-w-[1160px]">
        <header className="grid items-end gap-7 pt-[clamp(56px,6vw,96px)] pb-[clamp(32px,4vw,64px)] md:grid-cols-2">
          <div>
            <h1 className="paper-title font-serif text-[clamp(4rem,11vw,10rem)] leading-[0.95] tracking-[-0.035em] [overflow-wrap:anywhere] max-md:text-[min(23vw,7rem)]">
              <span>{title}</span>
            </h1>
            <p className="mt-4 font-mono text-xs tracking-tight text-[#555550]">
              {draft && <span className="mr-3">[draft]</span>}
              {role} {role && year && <span className="mx-2 text-ink-soft">/</span>} {year}
            </p>
          </div>
          <div className="max-w-[28rem] md:ml-[min(5vw,68px)]">
            <p className="text-[clamp(18px,1.55vw,23px)] leading-[1.4] tracking-[-0.025em] text-balance">{summary}</p>
            <div className="mt-5 flex flex-wrap gap-x-7 gap-y-2 text-[15px]">
              {links.map(({ href, label }) => (
                <a key={href} href={href} target="_blank" rel="noreferrer" className="border-b border-ink/40 pb-1 hover:border-ink">
                  {label} <span aria-hidden>↗</span>
                </a>
              ))}
            </div>
          </div>
        </header>
        <ProjectGallery hero={hero} frames={frames} title={title}>
          <dl className="mt-6 grid grid-cols-[1fr_1.8fr_1fr] gap-4 py-6 md:grid-cols-[1fr_2.5fr_1fr]">
            {Object.entries(details).map(([label, value]) => (
              <div key={label}>
                <dt className="font-mono text-[10px] tracking-[0.16em] text-[#555550] uppercase">{label}</dt>
                <dd className="mt-2 text-[13px] leading-snug text-pretty sm:text-[15px]">{value}</dd>
              </div>
            ))}
          </dl>
        </ProjectGallery>
        <footer className="mt-16 flex flex-wrap justify-between gap-6 border-t border-rule py-9 text-sm">
          <a href="/projects/" className="hover:underline">← All projects</a>
          {others.length > 0 && (
            <nav aria-label="Other projects" className="flex flex-wrap gap-6">
              {others.map((other) => (
                <a key={other.slug} href={`/projects/${other.slug}/`} className="hover:underline">
                  {other.title} {other.draft && <span className="font-mono text-xs">[draft]</span>} →
                </a>
              ))}
            </nav>
          )}
        </footer>
      </main>
    </PaperFrame>
  );
}
