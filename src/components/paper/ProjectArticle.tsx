"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import type { Project } from "@/content/projects";
import { fetchWorldContent, mergeArticleCopy, siteApi, type WorldContent } from "@/lib/world-data";
import { ProjectGallery } from "@/components/paper/ProjectGallery";
import { useUnwritten } from "@/components/useShown";

const CorpStage = dynamic(() => import("@/components/paper/CorpStage").then((m) => m.CorpStage));
const GameStage = dynamic(() => import("@/components/paper/LiveStages").then((m) => m.GameStage));
const RiduPhoneStage = dynamic(() => import("@/components/paper/RiduPhoneStage").then((m) => m.RiduPhoneStage));
const DeviceStage = dynamic(() => import("@/components/paper/DeviceStage").then((m) => m.DeviceStage));

/** The case study. An unwritten one has the same pictures and none of the text around them. */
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
  const unwritten = useUnwritten(slug);
  const { title, role, year, summary, links, specs, hero, frames, plates, draft, demo, lead, closing, stageTone } = mergeArticleCopy(project, copy);
  const details = { Role: role, Scope: specs.scope, Year: year };
  const short = !unwritten && closing?.heading === "";

  const back = <a className="article-back" href="/work/">← work</a>;
  const heading = <h1 className="paper-title font-serif"><span>{title}</span></h1>;
  const byline = (
    <p className="font-mono text-xs tracking-tight text-[#555550]">
      {draft && <span className="mr-3">[draft]</span>}
      {!short && role && <>{role} {year && <span className="mx-2 text-ink-soft">/</span>}</>} {year}
    </p>
  );
  const outside = links.length > 0 && (
    <div className="article-links flex flex-wrap gap-x-7 gap-y-2 text-[15px]">
      {links.map(({ href, label }, i) => (
        <a key={i} href={href} {...(href.startsWith("/") ? {} : { target: "_blank", rel: "noreferrer" })} className="border-b border-ink/40 pb-1 hover:border-ink">
          {label} <span aria-hidden>↗</span>
        </a>
      ))}
    </div>
  );
  const stage = <>
    {demo === "corp" && <CorpStage />}
    {demo === "ridu-station" && <RiduPhoneStage />}
    {demo === "wirt-dash" && <GameStage />}
  </>;

  if (unwritten) return (
    <article className="unwritten">
      <header className="article-header">
        {back}
        {heading}
        <p className="unwritten-summary">{summary}</p>
        <div className="unwritten-strip paper-rule">{byline}{outside}</div>
      </header>
      {demo ? stage : <DeviceStage {...{ slug, title, stageTone }} />}
      <ProjectGallery unwritten {...{ hero, frames, plates, title }} />
    </article>
  );
  return (
    <article>
      <header className="article-header">
        <div>
          {back}
          {heading}
          <div className="mt-6">{byline}</div>
        </div>
        <div className="grid max-w-[28rem] gap-5">
          {!short && <p className="text-[clamp(18px,1.55vw,23px)] leading-[1.4] tracking-[-0.025em] text-balance">{summary}</p>}
          {outside}
        </div>
      </header>
      {stage}
      <ProjectGallery {...{ hero, frames, plates, title, demo, lead, closing }}>
        {!short && <dl className="mt-6 grid grid-cols-[1fr_auto] gap-4 py-6 sm:grid-cols-[1fr_2.5fr_1fr] max-sm:[&>div:nth-child(2)]:order-last max-sm:[&>div:nth-child(2)]:col-span-full">
          {Object.entries(details).map(([label, value]) => (
            <div key={label}>
              <dt className="font-mono text-[10px] tracking-[0.16em] text-[#555550] uppercase">{label}</dt>
              <dd className="mt-2 text-[13px] leading-snug text-pretty sm:text-[15px]">{value}</dd>
            </div>
          ))}
        </dl>}
      </ProjectGallery>
    </article>
  );
}
