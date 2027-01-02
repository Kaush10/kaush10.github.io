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
import { useWarmImages } from "./useWarmImages";
import { EASE } from "./motion";
import { ProjectDetails } from "./ProjectDetails";
import { ProjectStage } from "./ProjectStage";

type Entry = Pick<Project, "title" | "category" | "year" | "role" | "summary" | "draft" | "stageTone"> & { slug: string; scope: string };
type Filter = "All" | Category;
type View = { filter: Filter; open?: string };

const filters: Filter[] = ["All", "Products", "Apps & Tools", "Web & Client", "Experiments"];

/** A pointer has to stay on a row, or off them all, this long to change the picture, so sweeping down the list doesn't riffle through it. */
const SETTLE_MS = 60;

const fits = (category: Category, filter: Filter) => filter === "All" || category === filter;
const inView = ({ slug, category }: Entry, { filter, open }: View) => (open ? slug === open : fits(category, filter));
/** A picture is all the way in by now, and what is under it can go. */
const COVERED_MS = 700;
const GLIDE_MS = 560;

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
  const [view, setView] = useState<View>({ filter: "All" });
  const { filter, open } = view;
  /** What the list shows. It follows `view` once the rows that go have gone. */
  const [listed, setListed] = useState(view);
  /** Where each row stood before the list changed. */
  const stood = useRef(new Map<HTMLElement, number>());
  const scrolled = useRef(0);
  const opened = useRef<Element>(null);
  const settle = useRef(0);
  const parked = useRef(false);
  const [wide, setWide] = useState(false);
  const [pointed, setPointed] = useState<string>();
  const [focused, setFocused] = useState<string>();
  const [pile, setPile] = useState<Pile>({ up: entries.slice(0, 1).map(({ slug }) => slug), height: {}, down: false });
  const edges = useScrollEdges(list, "y", `${listed.filter} ${listed.open} ${entries.length}`);
  useWarmImages(list);

  function rest(filter: Filter) {
    const next = { filter };
    setView(next);
    setListed(next);
  }

  const total = entries.filter(({ category }) => fits(category, filter)).length;
  const playing = open ?? pointed ?? focused;
  const shown = pile.up.at(-1);
  const activeIndex = shown ? entries.findIndex(({ slug }) => slug === shown) : -1;
  // The Console can take away the last project of a category, or the one on the stage.
  if (open ? !entries.some(({ slug }) => slug === open) : filter !== "All" && !total) {
    rest(total ? filter : "All");
  } else if (shown ? !entries.some(({ slug }) => slug === shown) : entries.length) {
    const next = entries.find(({ category }) => fits(category, filter));
    setPile({ up: next ? [next.slug] : [], height: {}, down: false });
  }
  const show = (slug: string) => setPile((old) => (old.up.at(-1) === slug ? old : raise(old, slug, entries.map((entry) => entry.slug))));
  const point = (slug: string) => {
    if (!wide) return;
    parked.current = false;
    clearTimeout(settle.current);
    settle.current = window.setTimeout(() => {
      show(slug);
      setPointed(slug);
    }, SETTLE_MS);
  };

  const expand = (slug: string) => {
    clearTimeout(settle.current);
    if (!listed.open) scrolled.current = list.current!.scrollTop;
    show(slug);
    setPointed(undefined);
    setView({ filter, open: slug });
  };
  const collapse = () => {
    parked.current = true;
    setView({ filter });
  };

  const layoutChanged = useEffectEvent((wide: boolean) => {
    clearTimeout(settle.current);
    setWide(wide);
    if (!wide) {
      setPointed(undefined);
      if (focused) show(focused);
      rest(filter);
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

  useLayoutEffect(() => {
    const row = opened.current;
    opened.current = open ? list.current!.querySelector("li[data-open=true]") : null;
    if (opened.current) {
      opened.current.querySelector<HTMLElement>(".specimen-close")!.focus({ preventScroll: true });
    } else if (row && (document.activeElement === document.body || row.contains(document.activeElement))) {
      row.querySelector<HTMLElement>(".specimen-label")!.focus();
    }
  }, [open]);

  const escaped = useEffectEvent((event: KeyboardEvent) => {
    if (event.key === "Escape" && !event.defaultPrevented) collapse();
  });
  useEffect(() => {
    if (!open) return;
    window.addEventListener("keydown", escaped);
    return () => window.removeEventListener("keydown", escaped);
  }, [open]);

  // The rows that don't belong fade where they stand.
  useLayoutEffect(() => {
    if (view === listed) return;
    const rows = rowsOf(list.current!);
    const going = rows.filter((row) => row.closest("li")!.inert);
    if (!view.open) going.push(...list.current!.querySelectorAll<HTMLElement>(".project-details"));
    const exits = reduced ? [] : going.map((row) => row.animate({ opacity: 0 }, { duration: 130, easing: "ease-out", fill: "forwards" }));
    let current = true;
    Promise.all(exits.map(({ finished }) => finished)).then(() => {
      if (!current) return;
      stood.current = new Map(rows.map((row) => [row, row.getBoundingClientRect().top]));
      setListed(view);
    }, () => { /* Another category was picked before they had gone. */ });
    return () => {
      current = false;
      exits.forEach((exit) => (exit.playState === "running" ? exit.updatePlaybackRate(-1) : exit.cancel()));
    };
  }, [view, listed, reduced]);

  // The rows that stay glide to their new places, and the new ones rise into theirs.
  useLayoutEffect(() => {
    const before = stood.current;
    if (!before.size) return;
    stood.current = new Map();
    list.current!.scrollTop = listed.open ? 0 : scrolled.current;
    if (reduced) return;
    const rows = rowsOf(list.current!);
    const deltas = rows.map((row) => {
      const from = before.get(row);
      return from === undefined ? null : from - row.getBoundingClientRect().top;
    });
    const gliding: HTMLElement[] = [];
    const moves = rows.map((row, i) => {
      const delta = deltas[i];
      if (delta === null) {
        return row.animate({ opacity: [0, 1], translate: ["0 14px", "0 0"] }, { duration: 420, delay: 40 + i * 22, easing: EASE, fill: "backwards" });
      }
      row.dataset.gliding = "";
      gliding.push(row);
      const move = row.animate({ translate: [`0 ${delta}px`, "0 0"] }, { duration: GLIDE_MS, easing: EASE });
      void move.finished.then(() => { delete row.dataset.gliding; }, () => {});
      return move;
    });
    return () => {
      moves.forEach((move) => move.cancel());
      gliding.forEach((row) => { delete row.dataset.gliding; });
    };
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
            if (next === filter) return open && collapse();
            clearTimeout(settle.current);
            scrolled.current = 0;
            const first = entries.find(({ category }) => fits(category, next));
            if (first) show(first.slug);
            setPointed(undefined);
            setView({ filter: next });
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
        {entries.map((entry, index) => {
          const { slug, title, category, year, summary, draft, stageTone } = entry;
          const href = `/work/${slug}/`;
          const isOpen = open === slug;
          return <li
            key={slug}
            aria-hidden={!inView(entry, listed)}
            inert={!inView(entry, view)}
            data-category={category}
            data-open={isOpen}
            data-active={shown === slug}
            data-stage-tone={stageTone}
            // Focusing a distant row scrolls other rows under a stationary pointer.
            onPointerEnter={event => { if (event.pointerType === "mouse" && !parked.current) point(slug); }}
            onPointerMove={event => { if (event.pointerType === "mouse" && parked.current) point(slug); }}
            onPointerLeave={() => {
              if (!wide || parked.current) return;
              clearTimeout(settle.current);
              settle.current = window.setTimeout(() => {
                setPointed(undefined);
                if (focused) show(focused);
              }, SETTLE_MS);
            }}
          >
            <div className="specimen-row">
              <a
                className="specimen-label paper-rule focus-visible:z-10"
                style={{ animationDelay: `${index * 45}ms` }}
                {...(!isOpen && { href, "aria-expanded": wide ? false : undefined })}
                onClick={(event) => {
                  if (!wide || isOpen || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                  event.preventDefault();
                  expand(slug);
                }}
                onKeyDown={(event) => {
                  if (!wide || event.key !== " ") return;
                  event.preventDefault();
                  expand(slug);
                }}
                onFocus={(event) => {
                  if (!event.currentTarget.matches(":focus-visible")) return;
                  parked.current = true;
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
                {!isOpen && <span className="sr-only">{summary}</span>}
              </a>
              <button
                type="button"
                className="specimen-close"
                aria-label={`Close ${title}`}
                onClick={collapse}
                onKeyDown={(event) => { if (event.repeat && event.key === "Enter") event.preventDefault(); }}
              >
                <svg aria-hidden viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="m3 3 10 10M13 3 3 13" /></svg>
              </button>
              {listed.open === slug && <ProjectDetails {...entry} />}
            </div>
            <a href={href} tabIndex={-1} aria-hidden="true" className="specimen-preview" data-up={pile.up.includes(slug)} data-below={activeIndex >= 0 && index > activeIndex} style={{ zIndex: pile.height[slug] }}>
              {draft ? <DraftCover /> : (
                <ProjectStage slug={slug} title={title} active={wide && playing === slug} first={index === 0} eager={wide}
                  sizes="(min-width: 900px) and (hover: hover) 56vw, (min-width: 700px) 47vw, 93vw" />
              )}
              <span className="specimen-caption">{summary}</span>
            </a>
          </li>;
        })}
      </ol>
    </>
  );
}
