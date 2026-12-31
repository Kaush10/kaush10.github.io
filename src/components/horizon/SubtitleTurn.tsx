"use client";

import { animate, clamp, easeInOut, mix, useMotionValue, useMotionValueEvent } from "motion/react";
import { useCallback, useEffect, useRef } from "react";
import { pToH } from "./p-to-h";

const LINES = ["product design & hci", "human computer interaction"] as const;
const SECONDS = 0.44;
const HINGE = 0.62;
const LETTER = 0.24;
const LEAN = 0.15;

type Letter = { style: CSSStyleDeclaration; inked: boolean; x: number; y: number; width: number };
type Slot = { from?: Letter; to?: Letter; along: number };
type Row = { y: number; slots: Slot[]; short: number; full: number };

const total = (numbers: number[]) => numbers.reduce((sum, n) => sum + n, 0);
const widthOf = (letters: Letter[]) => total(letters.map(({ width }) => width));

function lettersOf(line: Element, drawn: Element): Letter[] {
  const box = line.getBoundingClientRect();
  const range = document.createRange();
  const letters = [...drawn.children].flatMap((letter, i) => {
    range.setStart(line.firstChild!, i);
    range.setEnd(line.firstChild!, i + 1);
    const { left, top, width } = range.getBoundingClientRect();
    return width ? [{ style: (letter as HTMLElement).style, inked: letter.textContent !== " ", x: left - box.left, y: top, width }] : [];
  });
  const top = letters[0].y;
  return letters.map((letter, i) => {
    const next = letters[i + 1];
    return { ...letter, y: letter.y - top, width: next?.y === letter.y ? next.x - letter.x : letter.width };
  });
}

function pair(from: Letter[], to: Letter[]): Slot[] {
  const swap = from.length > to.length;
  const [few, many] = swap ? [to, from] : [from, to];
  const middle = (letters: Letter[], i: number) => (letters[i].x + letters[i].width / 2) / widthOf(letters);
  let i = 0;
  return many.map((letter, j) => {
    const along = middle(many, j);
    const mated = i < few.length && (many.length - j === few.length - i || Math.abs(middle(few, i) - along) <= Math.abs(middle(few, i) - middle(many, j + 1)));
    const mate = mated ? few[i++] : undefined;
    return swap ? { from: letter, to: mate, along } : { from: mate, to: letter, along };
  });
}

function rowsOf(from: Letter[], to: Letter[]): Row[] {
  const tops = [...new Set([...from, ...to].map(({ y }) => y))].sort((a, b) => a - b);
  return tops.map((top) => {
    const [out, into] = [from, to].map((letters) => letters.filter(({ y }) => y === top));
    return { y: top, slots: pair(out, into), short: widthOf(out), full: widthOf(into) };
  });
}

function draw(t: number, rows: Row[], hinge: SVGPathElement | null) {
  const length = total(rows.map(({ short, full }) => Math.max(short, full)));
  let before = 0;
  rows.forEach(({ y, slots, short, full }, row) => {
    const long = Math.max(short, full);
    const turns = slots.map(({ from, to, along }, i) => {
      const hinged = !row && !i && hinge;
      const [start, span] = hinged ? [0, HINGE] : [((before + along * long) / length) * (1 - LETTER), LETTER];
      const at = easeInOut(clamp(0, 1, (t - start) / span));
      const flips = from?.inked && to?.inked;
      const edge = hinged ? 0 : 1 - Math.abs(Math.cos(Math.PI * at));
      const [out, into] = hinged ? [Number(at === 0), Number(at === 1)] : flips ? (at < 0.5 ? [1 - edge, 0] : [0, 1 - edge]) : [1 - at, at];
      const room = mix(from?.width ?? 0, to?.width ?? 0, at);
      const drawn = hinged ? room : Math.max((from?.width ?? 0) * out, (to?.width ?? 0) * into);
      return { from, to, hinged, at, edge, out, into, drawn, spare: Math.max(0, room - drawn) };
    });
    const sum = (key: "edge" | "drawn" | "spare") => total(turns.map((turn) => turn[key]));
    const turned = total(turns.map(({ at, from, to }) => at * ((from?.width ?? 0) + (to?.width ?? 0)))) / (short + full);
    const end = Math.max(Math.min(short, full), mix(short, full, turned) - (LEAN * sum("edge") * long) / turns.length);
    const give = Math.max(0, (end - sum("drawn")) / (sum("spare") || 1));

    let x = 0;
    for (const { from, to, hinged, at, out, into, drawn, spare } of turns) {
      const width = drawn + spare * give;
      const place = (letter: Letter | undefined, scale: number) => {
        if (letter) letter.style.transform = `translate(${x + (width - letter.width) / 2}px, ${y}px) scaleX(${scale})`;
      };
      place(from, out);
      place(to, into);
      if (hinged) hinged.setAttribute("d", at > 0 && at < 1 ? pToH(at) : "");
      x += width;
    }
    before += long;
  });
}

export function SubtitleTurn({ open, reduceMotion }: { open: boolean; reduceMotion: boolean }) {
  const short = useRef<HTMLSpanElement>(null);
  const full = useRef<HTMLSpanElement>(null);
  const turning = useRef<HTMLSpanElement>(null);
  const rows = useRef<Row[]>(null);
  const t = useMotionValue(0);

  const render = useCallback((now: number) => {
    const at = { short: now === 0, full: now === 1, turning: now > 0 && now < 1 };
    short.current!.style.visibility = at.short ? "inherit" : "hidden";
    full.current!.style.visibility = at.full ? "inherit" : "hidden";
    turning.current!.style.visibility = at.turning ? "inherit" : "hidden";
    if (!at.turning) {
      rows.current = null;
      return;
    }
    const [hinge, from, to] = turning.current!.children;
    rows.current ??= rowsOf(lettersOf(short.current!, from), lettersOf(full.current!, to));
    const font = getComputedStyle(hinge).fontFamily.split(",")[0];
    draw(now, rows.current, document.fonts.check(`1em ${font}`) ? hinge.querySelector("path") : null);
  }, []);
  useMotionValueEvent(t, "change", render);

  useEffect(() => {
    if (reduceMotion) {
      t.jump(Number(open));
      return;
    }
    const turn = animate(t, Number(open), { duration: SECONDS * Math.abs(Number(open) - t.get()), ease: "linear" });
    return () => turn.stop();
  }, [open, reduceMotion, t]);

  useEffect(() => {
    const observer = new ResizeObserver(() => {
      rows.current = null;
      render(t.get());
    });
    observer.observe(short.current!);
    observer.observe(full.current!);
    return () => observer.disconnect();
  }, [render, t]);

  return (
    <>
      <span ref={short} aria-hidden>{LINES[0]}</span>
      <span ref={full} aria-hidden style={{ visibility: "hidden" }}>{LINES[1]}</span>
      <span ref={turning} aria-hidden className="subtitle-turn" style={{ visibility: "hidden" }}>
        <svg viewBox="0 -600 600 600"><path /></svg>
        {LINES.map((line) => <span key={line}>{[...line].map((letter, i) => <span key={i}>{letter}</span>)}</span>)}
      </span>
    </>
  );
}
