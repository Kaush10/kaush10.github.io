import type { ReactNode } from "react";

import { ArticleLink } from "@/components/room/ArticleLink";
import {
  DeublinGlyph,
  HfesGlyph,
  HoerbigerGlyph,
  MetalTekGlyph,
  RRGlyph,
  StevensonGlyph,
  UiucGlyph,
  VinskalGlyph,
  YonseiGlyph,
} from "@/components/room/glyphs";
import { ResumeDrop } from "@/components/room/ResumeDrop";
import {
  FloatingEntry,
  SpineNode,
  TimelineTrack,
} from "@/components/room/timeline-motion";

type Role = {
  /** The organisation's mark, shown beside the entry on the spine's side. */
  glyph?: ReactNode;
  period: string;
  /** A role held before this one at the same organisation, shown as the
   *  first step of the period line. */
  earlier?: { title: string; period: string };
  title: string;
  org: string;
  summary: string;
  stack?: string[];
  /** Its article, which the whole entry then links to. */
  article?: `/work/${string}/`;
  /** The organisation's own website, for an entry without an article. */
  href?: `https://${string}`;
};

type Side = "left" | "right";

type Entry =
  | ({ kind: "role"; side: Side } & Role)
  | {
      kind: "cluster";
      side: Side;
      label: string;
      period: string;
      roles: Role[];
    };

const entries: Entry[] = [
  {
    kind: "role",
    side: "left",
    period: "2026 to present",
    title: "Co-founder & Product Lead",
    glyph: <VinskalGlyph />,
    org: "Vinskal",
    summary: "Product design and front-end engineering for the job search app.",
    stack: ["React", "Tailwind", "FastAPI"],
    article: "/work/vinskal/",
  },
  {
    kind: "role",
    side: "right",
    period: "2026",
    title: "Multimodal HCI Researcher",
    glyph: <YonseiGlyph />,
    org: "Yonsei University (SeoulWalk)",
    summary:
      "Built a spatial navigation app using computer vision and RAG to cut down LLM hallucinations.",
    stack: ["Expo", "React Native", "FastAPI", "CV", "RAG"],
    article: "/work/seoulwalk/",
  },
  {
    kind: "role",
    side: "left",
    period: "2026",
    title: "Lead Product Designer",
    glyph: <RRGlyph />,
    org: "R&R Custom Homes",
    summary:
      "Designed and built the website and project gallery for a custom home builder in Oklahoma.",
    stack: ["Next.js", "Tailwind CSS", "Sanity"],
    article: "/work/rr-custom-homes/",
  },
  {
    kind: "role",
    side: "left",
    period: "2024 to 2025",
    earlier: { title: "VP", period: "2023" },
    title: "Student Chapter President",
    glyph: <HfesGlyph />,
    org: "Human Factors & Ergonomics Society (HFES)",
    summary:
      "Led the UIUC student chapter, ran UX workshops, and coordinated ergonomics research projects.",
  },
  {
    kind: "cluster",
    side: "right",
    label: "Enterprise & industrial UX",
    period: "2024 to 2025",
    roles: [
      {
        period: "2025",
        title: "UX Development Intern",
        glyph: <MetalTekGlyph />,
        org: "MetalTek International",
        summary:
          "Rebuilt the company intranet structure and internal search.",
        href: "https://www.metaltek.com/",
      },
      {
        period: "2025",
        title: "IT Intern (Enterprise UX)",
        glyph: <HoerbigerGlyph />,
        org: "HOERBIGER",
        summary:
          "Built UI standards and automated workflows for a company-wide system migration.",
        href: "https://www.hoerbiger.com/",
      },
      {
        period: "2024",
        title: "IT Intern",
        glyph: <DeublinGlyph />,
        org: "Deublin Company",
        summary:
          "Designed the global HR portal and mapped out ERP workflows.",
        href: "https://www.deublin.com/",
      },
    ],
  },
  {
    kind: "role",
    side: "left",
    period: "2024",
    title: "Undergraduate ML Researcher",
    glyph: <UiucGlyph />,
    org: "Dr. Zhang Lab (UIUC)",
    summary:
      "Worked on data modeling and decision tree optimization on large datasets.",
  },
  {
    kind: "role",
    side: "right",
    period: "2021 to 2023",
    title: "Student Council Vice President",
    glyph: <StevensonGlyph />,
    org: "Adlai E. Stevenson High School",
    summary:
      "Oversaw 400+ members, fundraising and event budgets, and led the design and production of a winter dance that drew a record 2,400 students.",
  },
];

// Mobile: everything hangs off the frame's left rail, from the square above "02"
// (`--spine` in room.css).
// Desktop: the spine sits at 50% and entries take one half each.
const sideClasses = {
  left: {
    item: "md:w-1/2 md:pl-0 md:pr-14 md:text-right",
    node: "md:left-auto md:-right-[5px]",
  },
  right: {
    item: "md:ml-[50%] md:w-1/2 md:pl-14",
    node: "",
  },
} as const;

/** The organisation's mark, set inline in the title so the text wraps around it. */
function TitleMark({
  glyph,
  className = "",
}: {
  glyph: ReactNode;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={`inline-flex h-[1lh] items-center align-top text-white ${className}`}
    >
      {glyph}
    </span>
  );
}

function RoleBody({ role, side }: { role: Role; side: Side }) {
  const heading = (
    <>
      {/* On the spine's side of the first line: leading the title, or for
          left-hand entries on desktop (right-aligned), floated to the first
          line's right end. */}
      {role.glyph && (
        <TitleMark
          glyph={role.glyph}
          className={
            side === "left"
              ? "mr-2.5 md:float-right md:mr-0 md:ml-2.5"
              : "mr-2.5"
          }
        />
      )}
      <span className="entry-title">{role.title}</span>{" "}
      <span className="inline-block text-muted transition-colors duration-500 group-hover:text-foreground/80">
        @ {role.org}
        {(role.article || role.href) && (
          <span aria-hidden className="entry-arrow">
            ↗
          </span>
        )}
      </span>
    </>
  );

  return (
    <div
      className={`group relative w-fit max-w-full ${side === "left" ? "md:ml-auto" : ""}`}
    >
      <p
        className={`flex items-center gap-2.5 font-mono text-xs tracking-wider text-muted uppercase ${side === "left" ? "md:justify-end" : ""}`}
      >
        {role.earlier && (
          <>
            {/* The step before: a smaller, dimmer stop on a short rule,
                like a node further up the spine. */}
            <span className="text-faint">
              <span className="mr-1.5 text-[10px] tracking-widest">
                {role.earlier.title}
              </span>
              {role.earlier.period}
            </span>
            <span
              aria-hidden
              className="relative h-px w-6 bg-linear-to-r from-faint to-muted"
            >
              <span className="absolute top-1/2 right-0 size-1 translate-x-1/2 -translate-y-1/2 bg-muted" />
            </span>
            <span className="sr-only">then</span>
          </>
        )}
        <span>{role.period}</span>
      </p>
      <h3 className="mt-2 text-base leading-snug font-medium text-foreground">
        {role.article ? (
          <ArticleLink href={role.article} className="entry-link">
            {heading}
          </ArticleLink>
        ) : role.href ? (
          <a href={role.href} target="_blank" rel="noreferrer" className="entry-link">
            {heading}
          </a>
        ) : (
          heading
        )}
      </h3>
      <p
        className={`mt-2 max-w-sm text-sm leading-relaxed text-pretty text-muted ${side === "left" ? "md:ml-auto" : ""}`}
      >
        {role.summary}
      </p>
      {role.stack && (
        <ul
          className={`mt-3 flex flex-wrap gap-x-2 gap-y-1 font-mono text-[11px] tracking-wide text-white/60 ${side === "left" ? "md:justify-end" : ""}`}
        >
          {role.stack.map((item, i, stack) => (
            <li key={item}>
              {item}
              {i < stack.length - 1 && (
                <span aria-hidden className="ml-2 text-faint">
                  ·
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function SpatialTimeline({ resumeHref }: { resumeHref: string }) {
  let floatIndex = 0;

  return (
    <section
      id="archive"
      aria-labelledby="archive-heading"
      className="relative mx-auto w-full max-w-4xl overflow-x-clip px-10 pt-32 md:px-6"
    >
      <h2 id="archive-heading" className="sr-only">
        archive
      </h2>

      <TimelineTrack>
        {entries.map((entry) => {
          const side = sideClasses[entry.side];

          if (entry.kind === "cluster") {
            return (
              <li
                key={entry.label}
                id="enterprise"
                className={`relative my-20 scroll-mt-32 pl-10 ${side.item}`}
              >
                <SpineNode className={side.node} />
                <div className="entry-dim">
                  <p className="font-mono text-[11px] tracking-widest text-white/60 uppercase">
                    {entry.label}{" "}
                    <span className="whitespace-nowrap">[{entry.period}]</span>
                  </p>
                  <div className="relative mt-6 pl-7">
                    <span
                      aria-hidden
                      className="absolute inset-y-0 left-0 w-3 border-y border-l border-white/15"
                    />
                    <ul className="space-y-8 py-2">
                      {entry.roles.map((role) => (
                        <li key={role.org}>
                          <FloatingEntry index={floatIndex++} side="right">
                            <RoleBody role={role} side="right" />
                          </FloatingEntry>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </li>
            );
          }

          return (
            <li key={entry.org} className={`relative my-20 pl-10 ${side.item}`}>
              <SpineNode className={side.node} />
              <div className="entry-dim">
                <FloatingEntry index={floatIndex++} side={entry.side}>
                  <RoleBody role={entry} side={entry.side} />
                </FloatingEntry>
              </div>
            </li>
          );
        })}
      </TimelineTrack>
      {/* Directly under the spine, so the spine's end is the lamp. */}
      <ResumeDrop href={resumeHref} />
    </section>
  );
}
