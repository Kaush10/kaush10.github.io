"use client";

import { LayoutGroup, motion, useMotionTemplate, useReducedMotion, useSpring, useTransform } from "motion/react";
import Image from "next/image";
import { useState, type PointerEvent } from "react";
import type { Category, Project } from "@/content/projects";
import { DraftCover } from "./DraftCover";
import { glide } from "./motion";

type Entry = Pick<Project, "title" | "category" | "year" | "summary" | "draft"> & { slug: string };

function Preview({ slug, eager }: { slug: string; eager: boolean }) {
  const alternate = `url("/prints/${slug}-alt.webp")`;
  const reduced = useReducedMotion();
  const x = useSpring(0, glide);
  const y = useSpring(0, glide);
  const clipPath = useMotionTemplate`circle(112px at ${x}px ${y}px)`;
  const shiftX = useTransform(x, (v) => -v);
  const shiftY = useTransform(y, (v) => -v);

  function inspect(event: PointerEvent<HTMLSpanElement>) {
    if (reduced || event.pointerType !== "mouse") return;
    const { left, top } = event.currentTarget.getBoundingClientRect();
    const move = event.type === "pointerenter" ? "jump" : "set";
    x[move](event.clientX - left);
    y[move](event.clientY - top);
  }

  return (
    <span className="specimen-image" onPointerEnter={inspect} onPointerMove={inspect}>
      <Image src={`/prints/${slug}.webp`} width={850} height={548} alt="" loading={eager ? "eager" : "lazy"} unoptimized className="h-auto w-full" />
      <span aria-hidden className="specimen-lens bg-cover" style={{ backgroundImage: alternate }}>
        <motion.span className="absolute inset-0" style={{ clipPath }}>
          <motion.span
            className="absolute inset-0 origin-top-left bg-cover"
            style={{ backgroundImage: alternate, x: shiftX, y: shiftY, scale: 2 }}
          />
        </motion.span>
        <motion.span className="absolute -top-28 -left-28 size-56 rounded-full border border-white/50" style={{ x, y }} />
      </span>
    </span>
  );
}

const filters: ("All" | Category)[] = ["All", "Products", "Apps & Tools", "Web & Client", "Experiments"];

export function ProjectIndex({ entries }: { entries: Entry[] }) {
  const [filter, setFilter] = useState(filters[0]);
  const [active, setActive] = useState(0);
  const reduced = useReducedMotion();
  const visible = entries.filter(entry => filter === "All" || entry.category === filter);

  return (
    <>
      <LayoutGroup>
        <div role="group" aria-label="Filter projects" className="project-filters">
          {filters.map((label, i) => (
            <button
              type="button"
              key={label}
              aria-pressed={label === filter}
              onClick={() => { setActive(0); setFilter(label); }}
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
        {visible.map(({ slug, title, category, year, summary, draft }, index) => (
          <li key={slug} data-active={active === index}>
            <a
              className="specimen-label paper-rule focus-visible:z-10"
              style={{ animationDelay: `${index * 45}ms` }}
              href={`/projects/${slug}/`}
              onFocus={() => setActive(index)}
              onPointerEnter={event => { if (event.pointerType === "mouse") setActive(index); }}
            >
              <span className="font-mono text-xs text-[#555550]">{String(index + 1).padStart(2, "0")}</span>
              <span className="font-serif text-[clamp(26px,2.65vw,40px)] leading-none tracking-[-0.035em]">
                {title} {draft && <span className="font-mono text-xs tracking-normal">[draft]</span>}
              </span>
              <span aria-hidden className="paper-arrow text-xl">→</span>
              <span className="col-start-2 -col-end-1 font-mono text-[11px] text-[#555550]">{category} / {year}</span>
              <span className="sr-only">{summary}</span>
            </a>
            <a href={`/projects/${slug}/`} tabIndex={-1} aria-hidden="true" className="specimen-preview">
              {draft ? <DraftCover /> : <Preview slug={slug} eager={index === 0} />}
              <span className="mt-4 block max-w-[45ch] text-base leading-snug tracking-tight text-pretty">{summary}</span>
            </a>
          </li>
        ))}
      </ol>
    </>
  );
}
