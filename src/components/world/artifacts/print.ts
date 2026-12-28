import * as THREE from "three";

export type Pen = CanvasRenderingContext2D;

/** An empty canvas and its pen. */
export function draft(width: number, height: number) {
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [Math.ceil(width), Math.ceil(height)];
  return { canvas, pen: canvas.getContext("2d")! };
}

/** A canvas that shows up in the room as a texture. */
export function sheet(width: number, height: number) {
  const { canvas, pen } = draft(width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  // Models count v from the top, as a canvas does.
  texture.flipY = false;
  texture.anisotropy = 8;
  return { canvas, pen, texture };
}

/** The page's own typefaces. next/font gives them generated names, so ask the page. */
export function typefaces() {
  const style = getComputedStyle(document.documentElement);
  const family = (name: string, fallback: string) => `${style.getPropertyValue(name) || fallback}, ${fallback}`;
  return {
    serif: family("--font-eb-garamond", "serif"),
    sans: family("--font-geist-sans", "sans-serif"),
    mono: family("--font-geist-mono", "monospace"),
  };
}
export type Typefaces = ReturnType<typeof typefaces>;

/** Canvas text never waits for a web font, so ask for each face before the first drawing. */
export const readyType = ({ serif, sans, mono }: Typefaces) =>
  Promise.allSettled([`400 40px ${serif}`, `400 24px ${sans}`, `500 24px ${sans}`, `400 20px ${mono}`].map((font) => document.fonts.load(font)));

export async function loadImage(url: string, signal?: AbortSignal) {
  signal?.throwIfAborted();
  const image = new Image();
  image.crossOrigin = "anonymous";
  image.src = url;
  const cancel = () => image.removeAttribute("src");
  signal?.addEventListener("abort", cancel, { once: true });
  try {
    await image.decode();
    signal?.throwIfAborted();
    return image;
  } finally {
    signal?.removeEventListener("abort", cancel);
  }
}

/** Fill a box with an image and crop what does not fit, from the top edge down. */
export function cover(pen: Pen, image: HTMLImageElement, x: number, y: number, width: number, height: number, anchor = 0.5) {
  const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
  const [w, h] = [width / scale, height / scale];
  pen.drawImage(image, (image.naturalWidth - w) / 2, (image.naturalHeight - h) * anchor, w, h, x, y, width, height);
}

/** Cut a line to what fits, with an ellipsis. */
export function clip(pen: Pen, words: string, width: number) {
  if (pen.measureText(words).width <= width) return words;
  let end = words.length;
  while (end > 0 && pen.measureText(`${words.slice(0, end).trimEnd()}…`).width > width) end--;
  return `${words.slice(0, end).trimEnd()}…`;
}

/** Break words into at most `most` lines. */
export function wrap(pen: Pen, words: string, width: number, most: number) {
  const lines: string[] = [];
  let line = "";
  const all = words.split(/\s+/).filter(Boolean);
  for (let i = 0; i < all.length; i++) {
    const longer = line ? `${line} ${all[i]}` : all[i];
    if (line && pen.measureText(longer).width > width) {
      if (lines.length === most - 1) return [...lines, clip(pen, [line, ...all.slice(i)].join(" "), width)];
      lines.push(line);
      line = all[i];
    } else line = longer;
  }
  return line ? [...lines, clip(pen, line, width)] : lines;
}
