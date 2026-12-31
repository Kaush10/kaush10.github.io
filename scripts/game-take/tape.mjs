export const FORMAT = "kaush-take/1";

const cleared = value => Object.fromEntries(Array.from({ length: 10 }, (_, i) => [i + 1, value]));

export const GAMES = {
  "wirt-dash": {
    name: "Wirt Dash", rate: 120, width: 6, address: "/wirt-dash/", key: "night-shift.set.3",
    fresh: { last: 1, best: cleared(99), scores: cleared(50), race: 2, slow: false },
    film: { graphics: "Ultra", calm: false, mute: true, slow: false },
  },
  "nightline-90": {
    name: "NIGHTLINE 90", rate: 60, width: 5, address: "/nightline-90/?qa=held", key: "nightline90",
    fresh: { version: 2, career: { credits: 250000, rep: 250000, owned: [], stages: {}, stars: {}, marks: {} } },
    film: { quality: 0, native4K: true, volume: 0, music: 0 },
  },
};

const TOLERANCE = 1e-6;

export function append(rows, held) {
  const last = rows.at(-1);
  if (last && held.every((value, i) => value === last[i + 1])) last[0]++;
  else rows.push([1, ...held]);
}

export function* inputs(rows) {
  for (const [count, ...held] of rows) for (let i = 0; i < count; i++) yield held;
}

export const lengthOf = rows => rows.reduce((sum, [count]) => sum + count, 0);

export function drift(expected, found) {
  if (expected.length !== found.length) return Infinity;
  return expected.reduce((most, value, i) => {
    const off = Math.abs(value - found[i]) / Math.max(1, Math.abs(value));
    return Number.isNaN(off) ? Infinity : Math.max(most, off);
  }, 0);
}

export function hold(expected, found, at, rate) {
  const off = drift(expected, found);
  if (off <= TOLERANCE) return off;
  throw new Error(`The take drifted at ${(at / rate).toFixed(2)} s. It expected ${expected.join(", ")} and the game reached ${found.join(", ")}`);
}

const isRow = (row, width) => Array.isArray(row) && row.length === width + 1 && row.every(Number.isFinite) && Number.isInteger(row[0]) && row[0] > 0;
const isMark = (mark, end) => Array.isArray(mark) && mark.length > 1 && mark.every(Number.isFinite) && Number.isInteger(mark[0]) && mark[0] >= 0 && mark[0] < end;
const isRecord = value => typeof value === "object" && value !== null && !Array.isArray(value);

export function parseTake(text) {
  const take = JSON.parse(text);
  if (take?.format !== FORMAT) throw new Error(`Not a take. Expected ${FORMAT}`);
  const game = Object.hasOwn(GAMES, take.game) && GAMES[take.game];
  if (!game) throw new Error(`Unknown game: ${take.game}`);
  const { rows, marks, cues, save, start, build } = take;
  if (!Array.isArray(rows) || !rows.length || !rows.every(row => isRow(row, game.width))) throw new Error("The controls in this take are damaged");
  const end = lengthOf(rows);
  if (!Array.isArray(marks) || marks[0]?.[0] !== 0 || marks.at(-1)[0] !== end - 1 || !marks.every(mark => isMark(mark, end))) throw new Error("The checkpoints in this take are damaged");
  if (!Array.isArray(cues) || !cues.every(cue => Array.isArray(cue) && Number.isInteger(cue[0]) && ["flash", "camera"].includes(cue[1]))) throw new Error("The cues in this take are damaged");
  if (typeof build !== "string" || !isRecord(start) || !isRecord(save) || !Object.values(save).every(value => typeof value === "string")) throw new Error("The setup in this take is damaged");
  return take;
}
