"use client";

import { useEffect, useState } from "react";
import type { Project } from "@/content/projects";
import { fetchWorldContent, mergeArticleCopy, siteApi, type WorldContent } from "@/lib/world-data";
import { CorpStage } from "@/components/paper/CorpStage";
import { GameStage } from "@/components/paper/LiveStages";
import { ProjectGallery } from "@/components/paper/ProjectGallery";
import { RiduPhoneStage } from "@/components/paper/RiduPhoneStage";

export function ProjectArticle({ project, slug }: { project: Project; slug: string }) {
  const [copy, setCopy] = useState<WorldContent["articles"][string]>();
  useEffect(() => {
    if (!siteApi) return;
    let active = true;
    fetchWorldContent().then(({ articles }) => {
      if (active) setCopy(articles[slug]);
    }).catch(() => {});
    return () => { active = false; };
  }, [slug]);
  const { title, role, year, summary, links, specs, hero, frames, draft, demo, lead, closing } = mergeArticleCopy(project, copy);
  const details = { Role: role, Scope: specs.scope, Year: year };

  return (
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
  );
}
