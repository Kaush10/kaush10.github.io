import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { PaperFrame } from "@/components/paper/PaperPage";
import { projects, type ProductScreen } from "@/content/projects";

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

function Screen({ image, alt, eager = false }: ProductScreen & { eager?: boolean }) {
  return (
    <a href={image.src} className="block cursor-zoom-in border border-ink/20" aria-label={`View full size: ${alt}`}>
      <Image src={image} alt={alt} unoptimized loading={eager ? "eager" : "lazy"} className="h-auto w-full" />
    </a>
  );
}

export default async function ProjectPage({ params }: Props) {
  const { slug } = await params;
  const { title, role, year, summary, links, specs, hero, frames } = getProject(slug);
  const details = { Role: role, Scope: specs.scope, Year: year };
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
        <Screen {...hero} eager />
        <dl className="mt-6 grid grid-cols-[1fr_1.8fr_1fr] gap-4 border-y border-rule py-6 md:grid-cols-[1fr_2.5fr_1fr]">
          {Object.entries(details).map(([label, value]) => (
            <div key={label}>
              <dt className="font-mono text-[10px] tracking-[0.16em] text-[#555550] uppercase">{label}</dt>
              <dd className="mt-2 text-[13px] leading-snug text-pretty sm:text-[15px]">{value}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-10 space-y-10 md:mt-16 md:space-y-16">
          {frames.map(({ image, alt, caption }) => (
            <figure key={image.src}>
              <Screen image={image} alt={alt} />
              <figcaption className="mt-3 text-[13px] text-[#555550] sm:text-sm">{caption}</figcaption>
            </figure>
          ))}
        </div>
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
