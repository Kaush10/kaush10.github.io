"use client";

import { motion, useMotionTemplate, useReducedMotion, useSpring, useTransform } from "motion/react";
import Image from "next/image";
import { useState, type PointerEvent } from "react";
import type { ProductScreen, Project } from "@/content/projects";
import { DraftCover } from "./DraftCover";
import { glide } from "./motion";

type Entry = Pick<Project, "title" | "role" | "year" | "summary" | "hero" | "draft"> & { slug: string };

function Preview({ screen, eager }: { screen: ProductScreen; eager: boolean }) {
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
      <Image src={screen.image} alt={screen.alt} loading={eager ? "eager" : "lazy"} unoptimized className="h-auto w-full" />
      <motion.span aria-hidden className="specimen-lens" style={{ clipPath }}>
        <motion.span
          className="absolute inset-0 origin-top-left bg-cover"
          style={{ backgroundImage: `url("${screen.image.src}")`, x: shiftX, y: shiftY, scale: 2 }}
        />
        <motion.span className="absolute -top-28 -left-28 size-56 rounded-full border border-white/50" style={{ x, y }} />
      </motion.span>
    </span>
  );
}

export function ProjectIndex({ entries }: { entries: Entry[] }) {
  const [active, setActive] = useState(0);

  return (
    <ol className="specimens" style={{ gridTemplateRows: `repeat(${entries.length}, max-content) 1fr` }}>
      {entries.map(({ slug, title, role, year, summary, hero, draft }, index) => (
        <li key={slug} data-active={active === index}>
          <a
            className="specimen-label paper-rule"
            href={`/projects/${slug}/`}
            onFocus={() => setActive(index)}
            onPointerEnter={(event) => { if (event.pointerType === "mouse") setActive(index); }}
          >
            <span className="font-mono text-xs text-[#555550]">{String(index + 1).padStart(2, "0")}</span>
            <span className="text-[clamp(24px,2.2vw,32px)] leading-tight tracking-[-0.04em]">
              {title} {draft && <span className="font-mono text-xs tracking-normal">[draft]</span>}
            </span>
            <span aria-hidden className="paper-arrow text-xl">→</span>
            <span className="col-start-2 -col-end-1 font-mono text-[11px] text-[#555550]">{role}{role && year && " / "}{year}</span>
            <span className="col-start-2 -col-end-1 mt-3 max-w-[32ch] text-base leading-snug tracking-[-0.015em] text-pretty">{summary}</span>
          </a>
          <a
            href={`/projects/${slug}/`}
            tabIndex={-1}
            aria-label={`Open ${title}`}
            className="specimen-preview"
          >
            {hero ? <Preview screen={hero} eager={index === 0} /> : <DraftCover />}
          </a>
        </li>
      ))}
    </ol>
  );
}
