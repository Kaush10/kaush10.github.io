import { tones, type Disc, type Game } from "../catalog";
import { clip, cover, draft, sheet, wrap, type Pen, type Typefaces } from "./print";

const GROUND = "#100e14";
/** Every front in this file has the same shape, so one sheet fits the boxes and the cases. */
export const FRONT = { width: 900, height: 1272 };

const TURN = Math.PI * 2;
/** Screen rulings in pixels, fixed so that every cover prints at the same grain whatever its shapes measure. */
const DOT = 18;
const BAR = 32;

type Screen = (pen: Pen, size: number) => void;

/** One shape in one ink on a square plate, its tone built by cutting a screen out of it. */
function plate(size: number, ink: string, border: number, shape: (pen: Pen, paint: "stroke" | "fill") => void, screen?: Screen) {
  const { canvas, pen } = draft(size, size);
  // A border of bare ground separates this shape from the one behind it.
  pen.strokeStyle = GROUND;
  pen.lineWidth = border;
  shape(pen, "stroke");
  pen.fillStyle = ink;
  shape(pen, "fill");
  // Only paint where the shape already is, so the cuts never spill on the one behind.
  pen.globalCompositeOperation = "source-atop";
  pen.fillStyle = GROUND;
  screen?.(pen, size);
  return canvas;
}

/** A 45 degree dot screen that opens up towards the top. */
function halftone(pen: Pen, size: number) {
  pen.beginPath();
  for (let row = 0; row * DOT < size; row++) {
    const radius = DOT * (0.9 - (0.75 * row * DOT) / size);
    for (let x = row % 2 ? DOT : 0; x < size; x += DOT * 2) {
      pen.moveTo(x + radius, row * DOT);
      pen.arc(x, row * DOT, radius, 0, TURN);
    }
  }
  pen.fill();
}

/** Horizontal bars that thin out towards the bottom. */
function lines(pen: Pen, size: number) {
  for (let y = 0; y < size; y += BAR) pen.fillRect(0, y, size, BAR * (0.78 - (0.72 * y) / size));
}

const TONES = [halftone, lines, undefined];

type Art = (pen: Pen, game: Pick<Game, "mark" | "ink">, width: number, height: number) => void;

/** The mark steps across the front and runs off the sheet. */
const letters: Art = (pen, { mark, ink }, width, height) => {
  const glyphs = [...mark];
  const cap = height * 0.5;
  const size = cap * 1.3;
  glyphs.forEach((glyph, i) => {
    const art = plate(size, ink, cap * 0.075, (ctx, paint) => {
      ctx.font = `900 ${cap * 1.39}px "Arial Black", "Helvetica Neue", Arial, sans-serif`;
      ctx.textAlign = "center";
      ctx[`${paint}Text`](glyph, size / 2, size / 2 + cap / 2);
    }, TONES[i + TONES.length - glyphs.length]);
    const step = i / Math.max(1, glyphs.length - 1);
    pen.drawImage(art, width * (0.13 + step * 0.76) - size / 2, height * (0.49 + step * 0.36) - size / 2);
  });
};

function disc(pen: Pen, ink: string, x: number, y: number, radius: number, tone?: Screen) {
  const size = radius * 2 + 48;
  pen.drawImage(plate(size, ink, 48, (ctx, paint) => {
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, radius, 0, TURN);
    ctx[paint]();
  }, tone), x - size / 2, y - size / 2);
}

/** A lock plate in three rings, with the keyhole cut through the middle. */
const keyhole: Art = (pen, { ink }, width, height) => {
  const [x, y] = [width * 0.653, height * 0.67];
  [0.42, 0.28, 0.16].forEach((share, i) => disc(pen, ink, x, y, height * share, TONES[i]));
  pen.fillStyle = GROUND;
  pen.beginPath();
  pen.arc(x, y - 50, 68, 0, TURN);
  pen.fill();
  pen.beginPath();
  pen.moveTo(x - 26, y - 34);
  pen.lineTo(x + 26, y - 34);
  pen.lineTo(x + 68, y + 128);
  pen.lineTo(x - 68, y + 128);
  pen.fill();
};

/** An umbrella glider coming in on the wind, one tone to each panel. */
const glider: Art = (pen, { ink }, width, height) => {
  const radius = width * 0.58;
  const tilt = 0.3;
  const size = radius * 2.3;
  pen.save();
  pen.translate(width * 0.41, height * 0.675);
  pen.save();
  pen.rotate(tilt);
  pen.strokeStyle = ink;
  pen.lineWidth = 26;
  pen.beginPath();
  pen.moveTo(0, -radius * 1.09);
  pen.lineTo(0, radius * 0.62);
  pen.arc(-60, radius * 0.62, 60, 0, Math.PI);
  pen.stroke();
  pen.restore();
  // Ribs of a round canopy seen from the side are half ellipses that meet at the top.
  const ribs = [-1, -0.36, 0.36, 1];
  TONES.forEach((tone, i) => {
    const [left, right] = [ribs[i] * radius, ribs[i + 1] * radius];
    pen.drawImage(plate(size, ink, 30, (ctx, paint) => {
      ctx.save();
      ctx.translate(size / 2, size / 2);
      ctx.rotate(tilt);
      ctx.beginPath();
      ctx.ellipse(0, 0, Math.abs(left), radius, 0, -Math.PI / 2, left < 0 ? -Math.PI : 0, left < 0);
      ctx.quadraticCurveTo((left + right) / 2, -radius * 0.24, right, 0);
      ctx.ellipse(0, 0, Math.abs(right), radius, 0, right < 0 ? -Math.PI : 0, -Math.PI / 2, right > 0);
      ctx.closePath();
      ctx[paint]();
      ctx.restore();
    }, tone), -size / 2, -size / 2);
  });
  pen.restore();
};

/** A bench under a lamp, somewhere deep down. */
const lantern: Art = (pen, { ink }, width, height) => {
  const [x, y] = [width * 0.6, height * 0.47];
  [0.4, 0.25, 0.085].forEach((share, i) => disc(pen, ink, x, y, height * share, TONES[i]));
  pen.fillStyle = GROUND;
  pen.fillRect(x - 9, y + height * 0.075, 18, height);
  pen.fillRect(x - 70, y - height * 0.1, 140, 16);
  const seat = height * 0.86;
  pen.fillRect(0, seat + 96, width, height);
  pen.fillStyle = ink;
  pen.fillRect(0, seat + 96, width, 10);
  pen.fillStyle = GROUND;
  pen.fillRect(width * 0.08, seat - 12, width * 0.44, 120);
  pen.fillStyle = ink;
  for (const drop of [0, 34]) pen.fillRect(width * 0.1, seat + drop, width * 0.4, 20);
  for (const leg of [0.14, 0.44]) pen.fillRect(width * leg, seat + 54, 18, 44);
  pen.fillRect(width * 0.1, seat - 74, width * 0.4, 16);
  for (const post of [0.12, 0.29, 0.46]) pen.fillRect(width * post, seat - 74, 12, 80);
};

/** A needle that pulls its thread through the sheet. */
const needle: Art = (pen, { ink }, width, height) => {
  const size = height * 1.2;
  [0.105, 0.05].forEach((weight, i) => {
    pen.drawImage(plate(size, ink, 40, (ctx, paint) => {
      ctx.save();
      if (paint === "fill") ctx.strokeStyle = ink;
      ctx.lineWidth = height * weight + (paint === "stroke" ? 40 : 0);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(-40, size * (0.5 + i * 0.1));
      ctx.bezierCurveTo(size * 0.4, size * (0.2 + i * 0.1), size * 0.62, size * (0.86 - i * 0.1), size * 0.36, size * 0.8);
      ctx.bezierCurveTo(size * 0.14, size * 0.74, size * 0.3, size * 0.46, size * 0.9, size * (0.62 + i * 0.12));
      ctx.stroke();
      ctx.restore();
    }, TONES[i]), -width * 0.05, -height * 0.02);
  });
  pen.save();
  pen.translate(width * 0.56, height * 0.6);
  pen.rotate(0.62);
  const long = height * 0.47;
  pen.beginPath();
  pen.moveTo(0, long);
  pen.quadraticCurveTo(-34, -long * 0.3, -24, -long * 0.84);
  pen.quadraticCurveTo(0, -long * 1.06, 24, -long * 0.84);
  pen.quadraticCurveTo(34, -long * 0.3, 0, long);
  pen.strokeStyle = GROUND;
  pen.lineWidth = 44;
  pen.stroke();
  pen.fillStyle = ink;
  pen.fill();
  pen.fillStyle = GROUND;
  pen.beginPath();
  pen.ellipse(0, -long * 0.76, 8, 46, 0, 0, TURN);
  pen.fill();
  pen.restore();
};

/** Towers cut into slices that no longer line up. */
const signal: Art = (pen, { ink }, width, height) => {
  const base = height * 0.3;
  const art = plate(height, ink, 0, (ctx, paint) => {
    if (paint === "stroke") return;
    [0.42, 0.2, 0.55, 0.32, 0.7, 0.12, 0.48].forEach((top, i) => {
      ctx.fillRect(i * width * 0.15 - 20, height * (0.1 + top * 0.5), width * 0.128, height);
    });
  }, lines);
  const slices = 17;
  for (let i = 0; i < slices; i++) {
    const [y, step] = [(i / slices) * height, height / slices];
    const slip = i % 4 === 1 ? 74 : i % 5 === 2 ? -52 : i % 7 === 3 ? 26 : 0;
    pen.drawImage(art, 0, y, height, step, slip, y + base * 0.55, height, step + 1);
  }
  disc(pen, ink, width * 0.72, height * 0.44, height * 0.135);
  pen.fillStyle = GROUND;
  for (const share of [0.41, 0.455, 0.49, 0.52, 0.545]) pen.fillRect(width * 0.4, height * share, width * 0.6, (0.56 - share) * 190);
  pen.fillStyle = ink;
  pen.fillRect(0, height * 0.9, width * 0.6, 14);
  pen.fillRect(width * 0.66, height * 0.9, width * 0.08, 14);
};

/** Covers drawn for one game, by mark. Any other game gets its letters. */
const drawings: Record<string, Art> = { DL: keyhole, FN: glider, HK: lantern, SS: needle, CP: signal };

/** The front of a box: an uploaded picture if there is one, else one ink on black. */
export function gameFront(game: Game, type: Typefaces, image: HTMLImageElement | null) {
  const { width, height } = FRONT;
  const { pen, texture } = sheet(width, height);
  pen.fillStyle = GROUND;
  pen.fillRect(0, 0, width, height);
  if (image) {
    cover(pen, image, 0, 0, width, height);
    return texture;
  }
  (drawings[game.mark] ?? letters)(pen, game, width, height);
  const margin = 52;
  const words = game.title.replace(":", "").split(" ");
  const size = words.length > 1 ? Math.min(96, 260 / words.length) : 104;
  // A band of ground keeps the title clear of the drawing.
  const band = pen.createLinearGradient(0, 0, 0, height * 0.36);
  band.addColorStop(0, GROUND);
  band.addColorStop(0.72, GROUND);
  band.addColorStop(1, `${GROUND}00`);
  pen.fillStyle = band;
  pen.fillRect(0, 0, width, height * 0.36);
  pen.fillStyle = game.ink;
  pen.font = `500 ${size}px ${type.sans}`;
  words.forEach((word, i) => pen.fillText(word, margin - 4, margin + size * (0.74 + i * 0.98), width * 0.72));
  pen.fillRect(margin, height * 0.25, width - margin * 2, 5);
  pen.textAlign = "right";
  pen.font = `400 34px ${type.mono}`;
  pen.fillText(game.platform, width - margin, margin + 28);
  return texture;
}

/** The spine reads down, as it does on a shelf. `share` is its width over its height. */
export function gameSpine(game: Game, type: Typefaces, share: number) {
  const height = 1272;
  const width = Math.round(height * share);
  const { pen, texture } = sheet(width, height);
  pen.fillStyle = GROUND;
  pen.fillRect(0, 0, width, height);
  pen.fillStyle = game.ink;
  pen.fillRect(0, 0, width, 40);
  pen.translate(width / 2, 84);
  pen.rotate(Math.PI / 2);
  pen.textBaseline = "middle";
  const size = Math.min(width * 0.52, 74);
  pen.font = `500 ${size}px ${type.sans}`;
  pen.fillText(clip(pen, game.title, height * 0.72), 0, 2);
  pen.textAlign = "right";
  pen.font = `400 ${size * 0.8}px ${type.mono}`;
  pen.fillText(game.mark, height - 130, 2);
  return texture;
}

/** The booklet of a jewel case, and the face of the disc in the player. */
export function discArt({ id, name, count }: Disc, type: Typefaces, image: HTMLImageElement | null) {
  const size = 640;
  const { pen, texture } = sheet(size, size);
  if (image) {
    cover(pen, image, 0, 0, size, size);
    return texture;
  }
  const [bright, mid, dark, hash] = tones(id);
  pen.fillStyle = dark;
  pen.fillRect(0, 0, size, size);
  // Overlapping arcs, like a sound seen from above
  const [x, y] = [size * (0.25 + (hash % 50) / 100), size * (0.62 + (hash % 17) / 100)];
  for (let i = 9; i > 0; i--) {
    pen.fillStyle = i % 2 ? mid : i === 6 ? bright : dark;
    pen.globalAlpha = 0.92;
    pen.beginPath();
    pen.arc(x + i * 9, y - i * 5, i * 46, 0, TURN);
    pen.fill();
  }
  pen.globalAlpha = 1;
  const shade = pen.createLinearGradient(0, 0, 0, size * 0.5);
  shade.addColorStop(0, "#000000b0");
  shade.addColorStop(1, "#00000000");
  pen.fillStyle = shade;
  pen.fillRect(0, 0, size, size * 0.5);
  pen.fillStyle = "#fbf7ff";
  pen.font = `400 82px ${type.serif}`;
  wrap(pen, name, size - 80, 2).forEach((line, i) => pen.fillText(line, 40, 96 + i * 80));
  if (count === null) {
    pen.font = `400 26px ${type.mono}`;
    pen.fillText("preview", 40, size - 40);
  }
  return texture;
}
