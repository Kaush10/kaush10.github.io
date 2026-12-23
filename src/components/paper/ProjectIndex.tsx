"use client";

import { LayoutGroup, motion, useReducedMotion } from "motion/react";
import { useState } from "react";
import type { Category, Project } from "@/content/projects";
import { DraftCover } from "./DraftCover";
import { moveFocus } from "./keyboard";
import { ProjectCover } from "./LiveStages";

type Entry = Pick<Project, "title" | "category" | "year" | "summary" | "draft"> & { slug: string };

const filters: ("All" | Category)[] = ["All", "Products", "Apps & Tools", "Web & Client", "Experiments"];

export function ProjectIndex({ entries }: { entries: Entry[] }) {
  const [filter, setFilter] = useState(filters[0]);
  const [hovered, setHovered] = useState<string>();
  const [focused, setFocused] = useState<string>();
  const [last, setLast] = useState<string>();
  const reduced = useReducedMotion();
  const visible = entries
    .map((entry, index) => ({ ...entry, number: index + 1 }))
    .filter(entry => filter === "All" || entry.category === filter);
  const playing = hovered ?? focused;
  const shown = playing ?? last ?? visible[0]?.slug;

  return (
    <>
      <LayoutGroup>
        <div role="group" aria-label="Filter projects" className="project-filters" onKeyDown={event => moveFocus(event, "button", "x")?.click()}>
          {filters.map(label => (
            <button
              type="button"
              key={label}
              aria-pressed={label === filter}
              tabIndex={label === filter ? 0 : -1}
              onClick={() => { setHovered(undefined); setLast(undefined); setFilter(label); }}
            >
              {filter === label && <motion.span className="filter-ink" layoutId={reduced ? undefined : "filter"} transition={{ type: "spring", stiffness: 420, damping: 36 }} />}
              {label}
            </button>
          ))}
          <span role="status" className="ml-auto font-mono text-xs">
            <span aria-hidden>{String(visible.length).padStart(2, "0")} / {String(entries.length).padStart(2, "0")}</span>
            <span className="sr-only">{visible.length} of {entries.length} projects</span>
          </span>
        </div>
      </LayoutGroup>
      <ol key={filter} className="specimens" style={{ gridTemplateRows: `repeat(${visible.length}, max-content) 1fr` }} onKeyDown={event => moveFocus(event, ".specimen-label", "y")}>
        {visible.map(({ slug, title, category, year, summary, draft, number }, index) => (
          <li
            key={slug}
            data-active={shown === slug}
            onPointerEnter={event => {
              if (event.pointerType !== "mouse") return;
              setLast(slug);
              setHovered(slug);
            }}
            onPointerLeave={() => setHovered(undefined)}
          >
            <a
              className="specimen-label paper-rule focus-visible:z-10"
              style={{ animationDelay: `${index * 45}ms` }}
              href={`/projects/${slug}/`}
              onFocus={event => {
                setLast(slug);
                if (!event.currentTarget.matches(":focus-visible")) return;
                setHovered(undefined);
                setFocused(slug);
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
                <ProjectCover slug={slug} active={playing === slug} eager={index === 0} />
              )}
              <span className="mt-4 block max-w-[45ch] text-base leading-snug tracking-tight text-pretty">{summary}</span>
            </a>
          </li>
        ))}
      </ol>
    </>
  );
}
