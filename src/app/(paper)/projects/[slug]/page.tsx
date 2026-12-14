import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PaperFrame } from "@/components/paper/PaperPage";
import { projects } from "@/content/projects";

export const dynamicParams = false;

export function generateStaticParams() {
  return Object.keys(projects).map((slug) => ({ slug }));
}

function getProject(slug: string) {
  return projects[slug] ?? notFound();
}

type Props = PageProps<"/projects/[slug]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { title, summary } = getProject((await params).slug);
  return { title: `${title} · Kaush Rajesh`, description: summary };
}

export default async function ProjectPage({ params }: Props) {
  const { slug } = await params;
  const { title, role, year, summary, links, Story } = getProject(slug);
  const others = Object.entries(projects).filter(([key]) => key !== slug);

  return (
    <PaperFrame>
      <main className="mx-auto w-full max-w-[1160px]">
        <header className="grid items-end gap-7 pt-[clamp(56px,6vw,96px)] pb-[clamp(32px,4vw,64px)] md:grid-cols-2">
          <div>
            <h1 className="font-serif text-[clamp(4rem,11vw,10rem)] leading-[0.95] tracking-[-0.035em] [overflow-wrap:anywhere] max-md:text-[min(23vw,7rem)]">
              {title}
            </h1>
            <p className="mt-4 font-mono text-xs tracking-tight text-[#555550]">
              {role} <span className="mx-2 text-ink-soft">/</span> {year}
            </p>
          </div>
          <div className="max-w-[28rem] md:ml-[min(5vw,68px)]">
            <p className="text-[clamp(18px,1.55vw,23px)] leading-[1.4] tracking-[-0.025em] text-pretty">{summary}</p>
            <div className="mt-5 flex flex-wrap gap-x-7 gap-y-2 text-[15px]">
              {links.map(({ href, label }) => (
                <a key={href} href={href} target="_blank" rel="noreferrer" className="border-b border-ink/40 pb-1 hover:border-ink">
                  {label} <span aria-hidden>↗</span>
                </a>
              ))}
            </div>
          </div>
        </header>
        <Story />
        <footer className="mt-16 flex flex-wrap justify-between gap-6 border-t border-rule py-9 text-sm">
          <a href="/" className="hover:underline">← Horizon</a>
          {others.length > 0 && (
            <nav aria-label="Other projects" className="flex flex-wrap gap-6">
              {others.map(([key, other]) => (
                <a key={key} href={`/projects/${key}/`} className="hover:underline">{other.title} →</a>
              ))}
            </nav>
          )}
        </footer>
      </main>
    </PaperFrame>
  );
}
