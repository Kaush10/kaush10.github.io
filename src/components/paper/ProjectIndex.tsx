"use client";

import { LayoutGroup, motion, useReducedMotion } from "motion/react";
import { useState } from "react";
import type { Category, Project } from "@/content/projects";
import { DraftCover } from "./DraftCover";
import { ProjectCover } from "./LiveStages";

type Entry = Pick<Project, "title" | "category" | "year" | "summary" | "draft"> & { slug: string };

const filters: ("All" | Category)[] = ["All", "Products", "Apps & Tools", "Web & Client", "Experiments"];

export function ProjectIndex({ entries }: { entries: Entry[] }) {
  const [filter, setFilter] = useState(filters[0]);
  const [active, setActive] = useState(0);
  const [hovered, setHovered] = useState<string>();
  const [focused, setFocused] = useState<string>();
  const reduced = useReducedMotion();
  const visible = entries
    .map((entry, index) => ({ ...entry, number: index + 1 }))
    .filter(entry => filter === "All" || entry.category === filter);

  return (
    <>
      <LayoutGroup>
        <div role="group" aria-label="Filter projects" className="project-filters">
          {filters.map((label, i) => (
            <button
              type="button"
              key={label}
              aria-pressed={label === filter}
              onClick={() => { setHovered(undefined); setActive(0); setFilter(label); }}
              onKeyDown={event => {
                const next = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: filters.length - 1 }[event.key];
                if (next === undefined) return;
                event.preventDefault();
                const buttons = event.currentTarget.parentElement!.querySelectorAll("button");
                const button = buttons[(next + buttons.length) % buttons.length];
                button.focus();
                button.click();
              }}
            >
              {filter === label && <motion.span className="filter-ink" layoutId={reduced ? undefined : "filter"} transition={{ type: "spring", stiffness: 420, damping: 36 }} />}
              {label}
            </button>
          ))}
          <span role="status" className="ml-auto font-mono text-xs">{String(visible.length).padStart(2, "0")} <span className="sr-only">projects</span> / {String(entries.length).padStart(2, "0")}</span>
        </div>
      </LayoutGroup>
      <ol key={filter} className="specimens" style={{ gridTemplateRows: `repeat(${visible.length}, max-content) 1fr` }}>
        {visible.map(({ slug, title, category, year, summary, draft, number }, index) => (
          <li
            key={slug}
            data-active={active === index}
            onPointerEnter={event => {
              if (event.pointerType !== "mouse") return;
              setActive(index);
              setHovered(slug);
            }}
            onPointerLeave={() => setHovered(undefined)}
          >
            <a
              className="specimen-label paper-rule focus-visible:z-10"
              style={{ animationDelay: `${index * 45}ms` }}
              href={`/projects/${slug}/`}
              onFocus={event => {
                setActive(index);
                if (event.currentTarget.matches(":focus-visible")) setFocused(slug);
              }}
              onBlur={() => setFocused(undefined)}
            >
              <span className="font-mono text-xs text-[#555550]">{String(number).padStart(2, "0")}</span>
              <span className="font-serif text-[clamp(26px,2.65vw,40px)] leading-none tracking-[-0.035em]">
                {title} {draft && <span className="font-mono text-xs tracking-normal">[draft]</span>}
              </span>
              <span aria-hidden className="paper-arrow text-xl">→</span>
              <span className="col-start-2 -col-end-1 font-mono text-[11px] text-[#555550]">{category} / {year}</span>
              <span className="sr-only">{summary}</span>
            </a>
            <a href={`/projects/${slug}/`} tabIndex={-1} aria-hidden="true" className="specimen-preview">
              {draft ? <DraftCover /> : (
                <ProjectCover slug={slug} active={active === index && (hovered === slug || focused === slug)} eager={index === 0} />
              )}
              <span className="mt-4 block max-w-[45ch] text-base leading-snug tracking-tight text-pretty">{summary}</span>
            </a>
          </li>
        ))}
      </ol>
    </>
  );
}
