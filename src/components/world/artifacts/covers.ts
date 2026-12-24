import { pressing, type Disc, type Game } from "../catalog";
import { cover, sheet, wrap, type Pen, type Typefaces } from "./print";
import { PANEL, editions, impress, letters, type Edition } from "./riso";

/** Every box is two by three, like the official artwork, so that a front shows all of it. */
const FRONT = { width: 900, height: 1350 };
const MARGIN = 44;
const TURN = Math.PI * 2;

/** A game without a print of its own gets its letters, in its own ink and a dark one. */
const editionOf = ({ mark, ink }: Game): Edition =>
  editions[mark] ?? { stock: "#efe6d6", inks: [ink, "#1b1a22"], words: "#1b1a22", scene: letters(mark) };

/** The front of a box: the real artwork and nothing else, or a print on coloured stock for a game that has none. */
export function gameFront(game: Game, type: Typefaces, image: HTMLImageElement | null) {
  const { width, height } = FRONT;
  const { pen, texture } = sheet(width, height);
  if (image) {
    cover(pen, image, 0, 0, width, height);
    return texture;
  }
  const edition = editionOf(game);
  pen.fillStyle = edition.stock;
  pen.fillRect(0, 0, width, height);
  const top = height - MARGIN - PANEL.height;
  impress(pen, edition, MARGIN, top);

  // The title keeps to the sheet above the picture. A long one takes two lines.
  pen.fillStyle = edition.words;
  pen.textBaseline = "alphabetic";
  pen.font = `500 40px ${type.mono}`;
  pen.textAlign = "right";
  pen.fillText(game.mark, width - MARGIN, MARGIN + 34);
  pen.textAlign = "left";
  pen.fillText(game.platform, MARGIN, MARGIN + 34);
  pen.fillRect(MARGIN, MARGIN + 58, width - MARGIN * 2, 6);
  const words = game.title.toUpperCase();
  const room = width - MARGIN * 2;
  const heavy = (size: number) => (pen.font = `800 ${size}px ${type.sans}`);
  heavy(100);
  const one = Math.min(132, (100 * room) / pen.measureText(words).width);
  const lines = one >= 84 ? [words] : balance(pen, words);
  const size = lines.length === 1 ? one : Math.min(76, ...lines.map((line) => (100 * room) / pen.measureText(line).width));
  heavy(size);
  const foot = top - 30;
  lines.forEach((line, i) => pen.fillText(line, MARGIN - size * 0.05, foot - (lines.length - 1 - i) * size * 0.94));
  return texture;
}

/** Break a title into the two lines that come closest in length. */
function balance(pen: Pen, words: string) {
  const all = words.split(" ");
  const width = (line: string) => pen.measureText(line).width;
  const splits = all.slice(1).map((_, i) => [all.slice(0, i + 1).join(" "), all.slice(i + 1).join(" ")]);
  return splits.sort((a, b) => Math.max(...a.map(width)) - Math.max(...b.map(width)))[0] ?? [words];
}

/** What is printed on the back edge of a box: its ground, its lettering, one accent and who made the game. */
const SPINES: Record<string, { ground: string; words: string; accent: string; maker: string }> = {
  DL: { ground: "#17120f", words: "#efe0c2", accent: "#c98a3c", maker: "Valve" },
  FN: { ground: "#4b3cb4", words: "#ffffff", accent: "#ffd23e", maker: "Epic Games" },
  ZZZ: { ground: "#0f1624", words: "#eef3ff", accent: "#c9ed49", maker: "HoYoverse" },
  HK: { ground: "#1b2927", words: "#f1f4ea", accent: "#93b9ae", maker: "Team Cherry" },
  SS: { ground: "#9d1c22", words: "#fff1e2", accent: "#f0b277", maker: "Team Cherry" },
  CP: { ground: "#f6e71d", words: "#15140d", accent: "#17a9c4", maker: "CD Projekt Red" },
};

/** The spine reads down, as it does on a shelf. `share` is its width over its height. The artwork of the front wraps round its foot. */
export function gameSpine(game: Game, type: Typefaces, share: number, front: CanvasImageSource) {
  const { height } = FRONT;
  const width = Math.round(height * share);
  const { pen, texture } = sheet(width, height);
  const { ground, words, accent, maker } = SPINES[game.mark] ?? { ground: "#17161d", words: "#f3efe6", accent: game.ink, maker: "" };
  pen.fillStyle = ground;
  pen.fillRect(0, 0, width, height);

  // The middle of the picture, where the faces are, fades up into the ground.
  const foot = Math.round(width * 1.18);
  const cut = FRONT.width * 0.46;
  pen.drawImage(front, (FRONT.width - cut) / 2, FRONT.height * 0.15, cut, (cut * foot) / width, 0, height - foot, width, foot);
  const fade = pen.createLinearGradient(0, height - foot, 0, height - foot * 0.62);
  fade.addColorStop(0, ground);
  fade.addColorStop(1, `${ground}00`);
  pen.fillStyle = fade;
  pen.fillRect(0, height - foot, width, foot * 0.4);

  const band = Math.round(width * 0.34);
  pen.fillStyle = accent;
  pen.fillRect(0, 0, width, band);
  pen.fillStyle = ground;
  pen.textAlign = "center";
  pen.textBaseline = "middle";
  pen.font = `800 ${band * 0.62}px ${type.sans}`;
  pen.fillText(game.platform, width / 2, band / 2 + 3);

  pen.save();
  pen.translate(width / 2, band + 44);
  pen.rotate(Math.PI / 2);
  pen.textAlign = "left";
  pen.fillStyle = words;
  const long = height - band - foot - 60;
  const title = game.title.toUpperCase();
  const fit = (line: string) => {
    pen.font = `800 100px ${type.sans}`;
    return (100 * long) / pen.measureText(line).width;
  };
  const lines = fit(title) < width * 0.34 ? balance(pen, title) : [title];
  const size = Math.min(width * (lines.length > 1 ? 0.33 : 0.46), ...lines.map(fit));
  pen.font = `800 ${size}px ${type.sans}`;
  lines.forEach((line, i) => pen.fillText(line, 0, (i - (lines.length - 1) / 2) * size * 1.02 - width * 0.07));
  pen.fillStyle = accent;
  pen.font = `600 ${width * 0.12}px ${type.sans}`;
  pen.fillText(maker, 2, width * 0.36);
  pen.restore();

  // Printed card: a lighter fold at one edge and a darker one at the other
  const fold = pen.createLinearGradient(0, 0, width, 0);
  fold.addColorStop(0, "#ffffff2e");
  fold.addColorStop(0.05, "#ffffff00");
  fold.addColorStop(0.93, "#00000000");
  fold.addColorStop(1, "#00000059");
  pen.fillStyle = fold;
  pen.fillRect(0, 0, width, height);
  return texture;
}

type Motif = (pen: Pen, first: string, second: string) => void;
const dot = (pen: Pen, x: number, y: number, radius: number, from = 0, to = TURN) => {
  pen.beginPath();
  pen.arc(x, y, radius, from, to);
  pen.fill();
};
/** One drawing for each pressing in the series, on 640 by 440. */
const MOTIFS: Motif[] = [
  // Windows across the street, most of them dark
  (pen, first, second) => {
    for (let i = 0; i < 40; i++) {
      pen.fillStyle = i === 21 ? second : first;
      dot(pen, 62 + (i % 8) * 74, 52 + Math.floor(i / 8) * 80, i === 21 ? 34 : 8 + ((i * 29) % 7) * 3);
    }
  },
  // Rain, and one drop that catches the light
  (pen, first, second) => {
    pen.lineWidth = 15;
    pen.lineCap = "round";
    for (let i = 0; i < 16; i++) {
      const [x, y, long] = [66 + i * 38, (i % 2 ? 236 : 16) + ((i * 37) % 48), 90 + ((i * 53) % 66)];
      pen.strokeStyle = i === 9 ? second : first;
      pen.beginPath();
      pen.moveTo(x, y);
      pen.lineTo(x - long * 0.36, y + long);
      pen.stroke();
    }
  },
  // The road and a low sun
  (pen, first, second) => {
    pen.fillStyle = first;
    dot(pen, 320, 210, 150, Math.PI, TURN);
    pen.fillStyle = second;
    pen.beginPath();
    [[286, 210], [354, 210], [640, 440], [0, 440]].forEach(([x, y]) => pen.lineTo(x, y));
    pen.fill();
    pen.fillStyle = first;
    for (let i = 0; i < 4; i++) pen.fillRect(317 - i * 3, 228 + i * i * 14 + i * 14, 6 + i * 6, 12 + i * 13);
  },
  // Rings round one point
  (pen, first, second) => {
    pen.strokeStyle = first;
    pen.lineWidth = 13;
    for (let i = 1; i < 9; i++) {
      pen.beginPath();
      pen.arc(320, 440, i * 48, Math.PI, TURN);
      pen.stroke();
    }
    pen.fillStyle = second;
    dot(pen, 320, 440, 40, Math.PI, TURN);
  },
  // Quarter circles, turned like tiles in a lift lobby
  (pen, first, second) => {
    for (let i = 0; i < 24; i++) {
      const [x, y, turn] = [(i % 6) * 107, Math.floor(i / 6) * 110, (i * 7 + Math.floor(i / 6)) % 4];
      pen.fillStyle = i % 3 ? first : second;
      pen.beginPath();
      const [cx, cy] = [x + (turn % 3 ? 107 : 0), y + (turn > 1 ? 110 : 0)];
      pen.moveTo(cx, cy);
      pen.arc(cx, cy, 104, 0, TURN);
      pen.save();
      pen.clip(new Path2D(`M${x} ${y}h105v108h-105z`));
      pen.fill();
      pen.restore();
    }
  },
  // The other side of the record
  (pen, first, second) => {
    pen.fillStyle = first;
    dot(pen, 250, 220, 190);
    pen.fillStyle = second;
    dot(pen, 390, 220, 190, -Math.PI / 2, Math.PI / 2);
  },
  // Steam
  (pen, first, second) => {
    pen.lineWidth = 20;
    for (let i = 0; i < 7; i++) {
      pen.strokeStyle = i === 4 ? second : first;
      pen.beginPath();
      for (let y = 0; y <= 440; y += 10) pen.lineTo(64 + i * 84 + Math.sin(y / 62 + i * 0.5) * 26, y);
      pen.stroke();
    }
  },
  // Lit carriages, going past
  (pen, first, second) => {
    for (let row = 0; row < 4; row++) {
      pen.fillStyle = first;
      pen.fillRect(row % 2 ? 60 : -20, 14 + row * 108, 600, 78);
      pen.fillStyle = second;
      for (let i = 0; i < 7; i++) if ((i + row * 2) % 5) pen.fillRect((row % 2 ? 88 : 8) + i * 80, 34 + row * 108, 52, 32);
    }
  },
];

/** The booklet of a jewel case, and the face of the disc in the player. */
export function discArt({ id, name, count }: Disc, type: Typefaces, image: HTMLImageElement | null) {
  const size = 640;
  const { pen, texture } = sheet(size, size);
  if (image) {
    cover(pen, image, 0, 0, size, size);
    return texture;
  }
  const { number, colors: [paper, words, first, second] } = pressing(id);
  pen.fillStyle = paper;
  pen.fillRect(0, 0, size, size);
  pen.save();
  pen.translate(0, size - 440);
  MOTIFS[number](pen, first, second);
  pen.restore();
  pen.fillStyle = words;
  pen.font = `400 104px ${type.serif}`;
  pen.font = `400 ${Math.max(60, Math.min(104, (104 * (size - 72)) / pen.measureText(name).width))}px ${type.serif}`;
  wrap(pen, name, size - 72, 1).forEach((line) => pen.fillText(line, 36, 112));
  pen.font = `500 28px ${type.mono}`;
  pen.fillText(`${String(number + 1).padStart(2, "0")}${count === null ? "  preview" : ""}`, 38, 164);
  return texture;
}
