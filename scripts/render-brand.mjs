// Cuts the site's icons and marks from the two full-size drawings in public/brand/:
//
//   node scripts/render-brand.mjs
//
// A paper keyline runs round each drawing, like a sticker's edge. On paper it
// can't be seen. On black it is what keeps the hair from disappearing.
// sharp comes with Next.

import { writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import sharp from "sharp";

const ROOT = resolve(import.meta.dirname, "..");
const PAPER = "#eeeeea";
const TILE = "#f6f5f0";

/** The drawing alone, with its empty border cut off. */
async function trimmed(name) {
  const { data, info } = await sharp(join(ROOT, `public/brand/${name}.png`)).trim({ threshold: 24 }).png().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

/** The drawing on its keyline, `line` wide as a share of the longer side, centred in a square. */
async function sticker(name, line) {
  const art = await trimmed(name);
  const reach = Math.round(Math.max(art.width, art.height) * line);
  const side = Math.max(art.width, art.height) + 2 * reach + 4;
  const canvas = { create: { width: side, height: side, channels: 4, background: "#00000000" } };
  const placed = await sharp(canvas).composite([{ input: art.data, gravity: "centre" }]).png().toBuffer();
  // Blurred by half the reach, the silhouette still shows above a low cut that far out.
  const { data, info } = await sharp(placed).extractChannel(3).blur(reach / 1.6).raw().toBuffer({ resolveWithObject: true });
  const edge = Buffer.alloc(info.width * info.height * 4);
  const [r, g, b] = [1, 3, 5].map((at) => Number.parseInt(PAPER.slice(at, at + 2), 16));
  for (let i = 0; i < data.length / info.channels; i++) {
    edge.set([r, g, b, Math.min(255, Math.max(0, (data[i * info.channels] - 10) * 12))], i * 4);
  }
  return sharp(edge, { raw: { width: info.width, height: info.height, channels: 4 } }).composite([{ input: placed }]).png().toBuffer();
}

/** Shrinks in linear light, so the stipple averages to the tone it reads as rather than to a darker one. */
const shrink = (input, size) => sharp(input).gamma(2.2).resize(size, size, { kernel: "lanczos3" });

/**
 * The face on a paper tile, for browser chrome of any colour. `fill` is how
 * much of the tile it takes. `lift` brightens the skin, which the smallest
 * sizes need to stay apart from the hair.
 */
async function tile(size, { fill, radius, lift = 1 }) {
  const art = await trimmed("kaush-face");
  const square = await sharp(art.data).resize({ width: 1600, height: 1600, fit: "contain", background: "#00000000" }).png().toBuffer();
  const small = await shrink(square, Math.round(size * fill)).png().toBuffer();
  const face = await sharp(small).linear([lift, lift, lift, 1], [0, 0, 0, 0]).png().toBuffer();
  const back = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><rect width="${size}" height="${size}" rx="${size * radius}" fill="${TILE}"/></svg>`);
  return sharp(back).composite([{ input: face, gravity: "centre" }]).png({ compressionLevel: 9, palette: size > 64, quality: 90 }).toBuffer();
}

/** An .ico holding PNGs, which every browser that reads the format has taken for a decade. */
function ico(images) {
  const head = Buffer.alloc(6 + 16 * images.length);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(images.length, 4);
  let offset = head.length;
  images.forEach(({ size, png }, i) => {
    const at = 6 + 16 * i;
    head.writeUInt8(size, at);
    head.writeUInt8(size, at + 1);
    head.writeUInt16LE(1, at + 4);
    head.writeUInt16LE(32, at + 6);
    head.writeUInt32LE(png.length, at + 8);
    head.writeUInt32LE(offset, at + 12);
    offset += png.length;
  });
  return Buffer.concat([head, ...images.map(({ png }) => png)]);
}

const save = (path, data) => {
  writeFileSync(join(ROOT, path), data);
  console.log(`${path} ${(data.length / 1024).toFixed(1)} KB`);
};

const TAB = { fill: 0.94, radius: 0.22 };
save("src/app/favicon.ico", ico(await Promise.all([16, 32, 48].map(async (size) => ({ size, png: await tile(size, { ...TAB, lift: size < 32 ? 1.3 : 1.2 }) })))));
save("src/app/icon.png", await tile(192, { ...TAB, lift: 1.2 }));
// iOS rounds the corners itself, and shows a transparent one as black.
save("src/app/apple-icon.png", await tile(180, { fill: 0.8, radius: 0, lift: 1.1 }));
save("public/brand/face.webp", await shrink(await sticker("kaush-face", 0.035), 102).webp({ quality: 88, alphaQuality: 100 }).toBuffer());
save("public/brand/boba.webp", await shrink(await sticker("kaush-boba", 0.02), 288).webp({ quality: 86, alphaQuality: 100 }).toBuffer());
