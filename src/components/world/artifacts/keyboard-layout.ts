// The owner's Neo Ergo, measured from the photograph in the project notes.
// Key units on the deck plane: x to the right, z towards the typist, one unit per key pitch.

/** Metres between key centres. */
export const PITCH = 0.01905;

type Cluster = { x: number; z: number; turn: number };
const degrees = Math.PI / 180;
// Each half is two rigid blocks. The outer ones rise towards the middle, the inner ones fall away
// to the centre gap. Inner blocks are measured from the corner next to that gap.
const outerLeft: Cluster = { x: -8.064, z: 0, turn: 1.5 * degrees };
const innerLeft: Cluster = { x: -0.68, z: 0.262, turn: -4.5 * degrees };
const innerRight: Cluster = { x: 0.68, z: 0.262, turn: 4.5 * degrees };
const outerRight: Cluster = { x: 5.065, z: -0.012, turn: -1.5 * degrees };

/** The middle of the case, so the board stands centred on its footprint. */
const middle = { x: -0.25, z: 2.415 };

export type Spot = { x: number; z: number };
const centred = (x: number, z: number): Spot => ({ x: (x - middle.x) * PITCH, z: (z - middle.z) * PITCH });

/** A point of a cluster as metres on the deck. */
function on({ x, z, turn }: Cluster, u: number, v: number) {
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  return centred(x + u * c + v * s, z - u * s + v * c);
}

export type Glyph = "back" | "tab" | "caps" | "shift" | "enter" | "up" | "left" | "down" | "right";
export type Legend =
  | { kind: "letter"; text: string }
  | { kind: "pair"; upper: string; lower: string }
  | { kind: "word"; text: string }
  | { kind: "glyph"; glyph: Glyph }
  | { kind: "blank" };

type Cap = { code: string; width: number; dark: boolean; legend: Legend };
export type Key = Cap & Spot & { row: number; turn: number };

const letters = (text: string): Cap[] =>
  [...text].map((letter) => ({ code: `Key${letter}`, width: 1, dark: false, legend: { kind: "letter", text: letter } }));
const pair = (code: string, upper: string, lower: string, width = 1): Cap => ({
  code,
  width,
  dark: false,
  legend: { kind: "pair", upper, lower },
});
const digits = (uppers: string, lowers: string) => [...lowers].map((lower, i) => pair(`Digit${lower}`, uppers[i], lower));
const word = (code: string, text: string, width = 1): Cap => ({ code, width, dark: true, legend: { kind: "word", text } });
const glyph = (code: string, name: Glyph, width = 1): Cap => ({ code, width, dark: true, legend: { kind: "glyph", glyph: name } });
const space = (width: number): Cap => ({ code: "Space", width, dark: false, legend: { kind: "blank" } });

const rows: [cluster: Cluster, row: number, start: number, caps: Cap[]][] = [
  [outerLeft, 0, -1.5, [word("Home", "Home")]],
  [outerLeft, 1, -1.5, [word("Insert", "Insert")]],
  [outerLeft, 2, -1.5, [word("Pause", "Pause")]],
  [outerLeft, 3, -1.5, [word("Fn", "Fn")]],

  [outerLeft, 0, 0, [word("Escape", "Esc"), ...digits("!@", "12")]],
  [outerLeft, 1, 0, [glyph("Tab", "tab", 1.5), ...letters("Q")]],
  [outerLeft, 2, 0, [glyph("CapsLock", "caps", 1.75), ...letters("A")]],
  [outerLeft, 3, 0, [glyph("ShiftLeft", "shift", 2.25), ...letters("Z")]],
  [outerLeft, 4, 0, [word("ControlLeft", "Control", 1.5), word("MetaLeft", "Sys")]],

  [innerLeft, 0, -4, digits("#$%^", "3456")],
  [innerLeft, 1, -4.45, letters("WERT")],
  [innerLeft, 2, -4.15, letters("SDFG")],
  [innerLeft, 3, -3.6, letters("XCVB")],
  [innerLeft, 4, -3.35, [word("AltLeft", "Alt", 1.5), space(2.25)]],

  [innerRight, 0, 0, digits("&*()", "7890")],
  [innerRight, 1, -0.55, letters("YUIO")],
  [innerRight, 2, -0.35, letters("HJKL")],
  [innerRight, 3, -0.9, [...letters("BNM"), pair("Comma", "<", ",")]],
  [innerRight, 4, -0.9, [space(2.75), word("AltRight", "Alt")]],

  [outerRight, 0, 0, [pair("Minus", "_", "-"), pair("Equal", "+", "="), glyph("Backspace", "back", 2)]],
  [outerRight, 1, -0.5, [
    ...letters("P"), pair("BracketLeft", "{", "["), pair("BracketRight", "}", "]"), pair("Backslash", "|", "\\", 1.5),
  ]],
  [outerRight, 2, -0.25, [pair("Semicolon", ":", ";"), pair("Quote", "\"", "'"), glyph("Enter", "enter", 2.25)]],
  [outerRight, 3, -0.75, [
    pair("Period", ">", "."), pair("Slash", "?", "/"), glyph("ArrowUp", "up"), glyph("ShiftRight", "shift", 1.75),
  ]],
  [outerRight, 4, 0.25, [glyph("ArrowLeft", "left"), glyph("ArrowDown", "down"), glyph("ArrowRight", "right")]],
];

export const keys: Key[] = rows.flatMap(([cluster, row, start, caps]) => {
  let x = start;
  return caps.map((cap) => {
    x += cap.width;
    return { ...cap, ...on(cluster, x - cap.width / 2, row + 0.5), row, turn: cluster.turn };
  });
});

/** Corners of a closed outline, clockwise as seen from above, each with its radius in metres. */
export type Corner = Spot & { radius: number };

const corner = (x: number, z: number, radius: number): Corner => ({ ...centred(x, z), radius: radius * PITCH });
export const outline: Corner[] = [
  corner(-10.3, -0.5, 0.5), corner(-3.8, -0.92, 4), corner(0, -0.52, 16), corner(3.8, -0.92, 4), corner(9.8, -0.5, 0.5),
  corner(9.35, 5.5, 0.5), corner(4.3, 5.35, 14), corner(0, 5.75, 18), corner(-4.3, 5.35, 14), corner(-9.85, 5.5, 0.5),
];

/** Clearance between a key cell and the edge of its opening. */
const m = 0.06;
const opening = (...points: [cluster: Cluster, u: number, v: number][]): Corner[] =>
  points.map(([cluster, u, v]) => ({ ...on(cluster, u, v), radius: m * PITCH }));
export const openings: Corner[][] = [
  opening([outerLeft, -1.5 - m, -m], [outerLeft, m - 0.5, -m], [outerLeft, m - 0.5, 4 + m], [outerLeft, -1.5 - m, 4 + m]),
  opening(
    [outerLeft, -m, -m], [outerLeft, 3, -m], [innerLeft, -4, -m], [innerLeft, m, -m],
    [innerLeft, m, 1 + m], [innerLeft, m - 0.45, 1 + m], [innerLeft, m - 0.45, 2 - m], [innerLeft, m - 0.15, 2 - m],
    [innerLeft, m - 0.15, 3 - m], [innerLeft, m + 0.4, 3 - m], [innerLeft, m + 0.4, 5 + m], [innerLeft, -3.35 - m, 5 + m],
    [innerLeft, -3.35 - m, 4 + m], [innerLeft, -3.6, 4 + m], [outerLeft, 3.25, 4 + m], [outerLeft, 2.5 + m, 4 + m], [outerLeft, 2.5 + m, 5 + m], [outerLeft, -m, 5 + m],
  ),
  opening(
    [innerRight, -m, -m], [innerRight, 4, -m], [outerRight, 0, -m], [outerRight, 4 + m, -m], [outerRight, 4 + m, 4 + m],
    [outerRight, 3.25 + m, 4 + m], [outerRight, 3.25 + m, 5 + m], [outerRight, 0.25 - m, 5 + m], [outerRight, 0.25 - m, 4 + m], [outerRight, -0.75, 4 + m], [innerRight, 3.1, 4 + m],
    [innerRight, 2.85 + m, 4 + m], [innerRight, 2.85 + m, 5 + m], [innerRight, -0.9 - m, 5 + m], [innerRight, -0.9 - m, 3 - m],
    [innerRight, -0.35 - m, 3 - m], [innerRight, -0.35 - m, 2 + m], [innerRight, -0.55 - m, 2 + m],
    [innerRight, -0.55 - m, 1 - m], [innerRight, -m, 1 - m],
  ),
];

/** The slim ribs that fill the wedge between two blocks, one per row. */
export const ribs: (Spot & { turn: number })[] = [0, 1, 2, 3].flatMap((row) => {
  const z = row + 0.5;
  const between = (a: Spot, b: Spot, turn: number) => ({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, turn });
  const [left, right] = [[3, 2.5, 2.75, 3.25][row], [0, -0.5, -0.25, -0.75][row]];
  return [
    between(on(outerLeft, left, z), on(innerLeft, [-4, -4.45, -4.15, -3.6][row], z), (outerLeft.turn + innerLeft.turn) / 2),
    between(on(innerRight, [4, 3.45, 3.65, 3.1][row], z), on(outerRight, right, z), (innerRight.turn + outerRight.turn) / 2),
  ];
});

/** Three indicator holes under the Fn key. */
export const indicators: Spot[] = [4.42, 4.62, 4.82].map((z) => centred(-8.45, z));
