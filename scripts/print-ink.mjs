/** Where every cover keeps its two parts: left, top, width and height, as shares of the whole. */
const PARTS = { wordmark: [0, 0.5, 0.34, 0.5], drawing: [0.5, 0, 0.5, 0.65] };
/** The faintest part has over four times this many edges. The light alone has none. */
const LEAST = 0.001;

/**
 * Names the parts of a cover that have nothing drawn in them. `page` is any page that can load `src`.
 * The light changes slowly from one pixel to the one below it, so a sharp step between them is ink.
 * A daylight cover has no light of its own. Its ink is dark, so it goes on paper to be seen.
 */
export function missingInk(page, src) {
  return page.evaluate(async ([src, parts, least]) => {
    const image = new Image();
    image.src = src;
    await image.decode();
    const context = new OffscreenCanvas(image.width, image.height).getContext("2d");
    context.fillStyle = "#fdf3df";
    context.fillRect(0, 0, image.width, image.height);
    context.drawImage(image, 0, 0);
    return Object.keys(parts).filter(part => {
      const [x, y, width, height] = parts[part].map((share, i) => Math.round(share * (i % 2 ? image.height : image.width)));
      const { data } = context.getImageData(x, y, width, height);
      let edges = 0;
      for (let i = 1; i + width * 4 < data.length; i += 4) if (Math.abs(data[i] - data[i + width * 4]) > 32) edges++;
      return edges < least * width * height;
    });
  }, [src, PARTS, LEAST]);
}
