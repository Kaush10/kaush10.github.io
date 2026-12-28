"use client";

import { Arrow } from "@/components/Arrow";
import { useReducedMotion } from "@/components/useReducedMotion";
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { useWorldContent } from "@/components/useWorldContent";
import { useScrollEdges } from "@/components/useScrollEdges";
import { useOrdered, useShown } from "@/components/useShown";
import type { Category, Project } from "@/content/projects";
import { CategoryMenu } from "./CategoryMenu";
import { DraftCover } from "./DraftCover";
import { moveFocus } from "./keyboard";
import { useWarmImages } from "./LiveStages";
import { EASE } from "./motion";
import { ProjectStage } from "./ProjectStage";

type Entry = Pick<Project, "title" | "category" | "year" | "summary" | "draft" | "stageTone"> & { slug: string };
type Filter = "All" | Category;

const filters: Filter[] = ["All", "Products", "Apps & Tools", "Web & Client", "Experiments"];

/** A pointer has to stay on a row, or off them all, this long to change the picture, so sweeping down the list doesn't riffle through it. */
const SETTLE_MS = 60;

const fits = (category: Category, filter: Filter) => filter === "All" || category === filter;
/** A picture is all the way in by now, and what is under it can go. */
const COVERED_MS = 700;

/** The pictures that are up, latest last, how high each one was laid when it last went up, and whether the last change went down the list. */
type Pile = { up: string[]; height: Record<string, number>; down: boolean };

/** A new picture goes on top. One that is still up is uncovered instead, by taking away what came after it. */
function raise({ up, height }: Pile, slug: string, order: string[]): Pile {
  const down = order.indexOf(slug) > order.indexOf(up.at(-1)!);
  const at = up.indexOf(slug);
  if (at >= 0) return { up: up.slice(0, at + 1), height, down };
  return { up: [...up, slug], height: { ...height, [slug]: Math.max(0, ...Object.values(height)) + 1 }, down };
}

const pad = (n: number) => String(n).padStart(2, "0");

/** The rows that are listed. The rest aren't `hidden`, as that would take a picture away before the next has covered it. */
const LISTED = "li[aria-hidden=false]";

/** What moves for a row: the row itself, or its label where the row has no box of its own. */
const rowsOf = (list: HTMLElement) =>
  [...list.querySelectorAll<HTMLElement>(LISTED)].map((li) => (li.getClientRects().length ? li : li.firstElementChild as HTMLElement));

export function ProjectIndex({ entries: all }: { entries: Entry[] }) {
  const isShown = useShown("showInProjects");
  const articles = useWorldContent()?.articles ?? {};
  const entries = useOrdered("work", all).filter(({ slug }) => isShown(`project:${slug}`)).map((entry) => ({
    ...entry,
    title: articles[entry.slug]?.title ?? entry.title,
    summary: articles[entry.slug]?.summary ?? entry.summary,
  }));
  const list = useRef<HTMLOListElement>(null);
  const reduced = useReducedMotion();
  const [filter, setFilter] = useState<Filter>("All");
  /** What the list shows. It follows `filter` once the rows that go have gone. */
  const [listed, setListed] = useState<Filter>("All");
  /** Where each row stood before the list changed. */
  const stood = useRef(new Map<HTMLElement, number>());
  const settle = useRef(0);
  const keyboard = useRef(false);
  const [wide, setWide] = useState(false);
  const [pointed, setPointed] = useState<string>();
  const [focused, setFocused] = useState<string>();
  const [pile, setPile] = useState<Pile>({ up: entries.slice(0, 1).map(({ slug }) => slug), height: {}, down: false });
  const edges = useScrollEdges(list, "y", `${listed} ${entries.length}`);
  useWarmImages(list);

  const total = entries.filter(({ category }) => fits(category, filter)).length;
  const playing = pointed ?? focused;
  const shown = pile.up.at(-1);
  const activeIndex = shown ? entries.findIndex(({ slug }) => slug === shown) : -1;
  const activeTone = activeIndex >= 0 ? entries[activeIndex].stageTone : undefined;

  // Scope stage-tone and direction attributes directly to `.paper-nav` instead of `:has()` on `.paper-page`.
  useLayoutEffect(() => {
    const nav = list.current?.closest(".paper-page")?.querySelector<HTMLElement>(":scope > .paper-nav");
    if (!nav) return;
    if (activeTone) nav.dataset.navTone = activeTone;
    else delete nav.dataset.navTone;
    nav.dataset.navDown = String(pile.down);
  }, [activeTone, pile.down]);

  useEffect(() => {
    const nav = list.current?.closest(".paper-page")?.querySelector<HTMLElement>(":scope > .paper-nav");
    return () => {
      if (!nav) return;
      delete nav.dataset.navTone;
      delete nav.dataset.navDown;
    };
  }, []);
  // The Console can take away the last project of a category, or the one on the stage.
  if (filter !== "All" && !total) {
    setFilter("All");
    setListed("All");
  } else if (shown ? !entries.some(({ slug }) => slug === shown) : entries.length) {
    const next = entries.find(({ category }) => fits(category, filter));
    setPile({ up: next ? [next.slug] : [], height: {}, down: false });
  }
  const show = (slug: string) => setPile((old) => (old.up.at(-1) === slug ? old : raise(old, slug, entries.map((entry) => entry.slug))));
  const point = (slug: string) => {
    if (!wide) return;
    keyboard.current = false;
    clearTimeout(settle.current);
    settle.current = window.setTimeout(() => {
      show(slug);
      setPointed(slug);
    }, SETTLE_MS);
  };

  const layoutChanged = useEffectEvent((wide: boolean) => {
    clearTimeout(settle.current);
    setWide(wide);
    if (!wide) {
      setPointed(undefined);
      if (focused) show(focused);
    }
    list.current?.querySelector(".specimen-label:focus-visible")?.scrollIntoView({ block: "nearest" });
  });
  useEffect(() => {
    const media = matchMedia("(min-width: 900px) and (hover: hover)");
    const sync = () => layoutChanged(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => {
      clearTimeout(settle.current);
      media.removeEventListener("change", sync);
    };
  }, []);

  useEffect(() => {
    if (pile.up.length < 2) return;
    const timer = setTimeout(() => setPile(({ up, height, down }) => ({ up: up.slice(-1), height, down })), COVERED_MS);
    return () => clearTimeout(timer);
  }, [pile.up]);

  // The rows that don't belong fade where they stand.
  useLayoutEffect(() => {
    if (filter === listed) return;
    const rows = rowsOf(list.current!);
    const going = rows.filter((row) => !fits(row.closest("li")!.dataset.category as Category, filter));
    const exits = reduced ? [] : going.map((row) => row.animate({ opacity: 0 }, { duration: 130, easing: "ease-out", fill: "forwards" }));
    let current = true;
    Promise.all(exits.map(({ finished }) => finished)).then(() => {
      if (!current) return;
      stood.current = new Map(rows.map((row) => [row, row.getBoundingClientRect().top]));
      setListed(filter);
    }, () => { /* Another category was picked before they had gone. */ });
    return () => {
      current = false;
      exits.forEach((exit) => exit.cancel());
    };
  }, [filter, listed, reduced]);

  // The rows that stay glide to their new places, and the new ones rise into theirs.
  useLayoutEffect(() => {
    const before = stood.current;
    if (!before.size) return;
    stood.current = new Map();
    list.current!.scrollTop = 0;
    if (reduced) return;
    const moves = rowsOf(list.current!).map((row, i) => {
      const from = before.get(row);
      return from === undefined
        ? row.animate({ opacity: [0, 1], translate: ["0 14px", "0 0"] }, { duration: 420, delay: 40 + i * 22, easing: EASE, fill: "backwards" })
        : row.animate({ translate: [`0 ${from - row.getBoundingClientRect().top}px`, "0 0"] }, { duration: 480, easing: EASE });
    });
    return () => moves.forEach((move) => move.cancel());
  }, [listed, reduced]);

  return (
    <>
      <div className="projects-head">
        <h1 className="paper-title font-serif">
          <span>Work</span>
        </h1>
        <CategoryMenu
          value={filter}
          options={filters.map((value) => ({ value, count: entries.filter(({ category }) => fits(category, value)).length })).filter(({ value, count }) => value === "All" || count)}
          onPick={(next) => {
            if (next === filter) return;
            clearTimeout(settle.current);
            const first = entries.find(({ category }) => fits(category, next));
            if (first) show(first.slug);
            setPointed(undefined);
            setFilter(next);
          }}
        />
        <span role="status" className="projects-count">
          <span aria-hidden>{pad(total)} / {pad(entries.length)}</span>
          <span className="sr-only">{total} of {entries.length} projects</span>
        </span>
      </div>
      <ol
        ref={list}
        className="specimens"
        data-start={edges.start}
        data-end={edges.end}
        data-down={pile.down}
        onKeyDown={(event) => moveFocus(event, `${LISTED}:not([inert]) .specimen-label`, "y")}
      >
        {entries.map(({ slug, title, category, year, summary, draft, stageTone }, index) => (
          <li
            key={slug}
            aria-hidden={!fits(category, listed)}
            inert={!fits(category, filter)}
            data-category={category}
            data-active={shown === slug}
            data-stage-tone={stageTone}
            // Focusing a distant row scrolls other rows under a stationary pointer.
            onPointerEnter={event => { if (event.pointerType === "mouse" && !keyboard.current) point(slug); }}
            onPointerMove={event => { if (event.pointerType === "mouse" && keyboard.current) point(slug); }}
            onPointerLeave={() => {
              if (!wide || keyboard.current) return;
              clearTimeout(settle.current);
              settle.current = window.setTimeout(() => {
                setPointed(undefined);
                if (focused) show(focused);
              }, SETTLE_MS);
            }}
          >
            <a
              className="specimen-label paper-rule focus-visible:z-10"
              style={{ animationDelay: `${index * 45}ms` }}
              href={`/work/${slug}/`}
              onFocus={(event) => {
                if (!event.currentTarget.matches(":focus-visible")) return;
                keyboard.current = true;
                clearTimeout(settle.current);
                show(slug);
                setPointed(undefined);
                setFocused(slug);
              }}
              onBlur={() => setFocused(undefined)}
            >
              <span className="specimen-number">{pad(index + 1)}</span>
              <span className="specimen-title">
                {title} {draft && <span className="font-mono text-xs tracking-normal">[draft]</span>}
              </span>
              <span className="specimen-arrow"><Arrow /></span>
              <span className="specimen-meta">{category} / {year}</span>
              <span className="sr-only">{summary}</span>
            </a>
            <a href={`/work/${slug}/`} tabIndex={-1} aria-hidden="true" className="specimen-preview" data-up={pile.up.includes(slug)} data-below={activeIndex >= 0 && index > activeIndex} style={{ zIndex: pile.height[slug] }}>
              {draft ? <DraftCover /> : (
                <ProjectStage slug={slug} title={title} active={wide && playing === slug} first={index === 0}
                  sizes="(min-width: 900px) and (hover: hover) 56vw, (min-width: 700px) 47vw, 93vw" />
              )}
              <span className="specimen-caption">{summary}</span>
            </a>
          </li>
        ))}
      </ol>
    </>
  );
}
