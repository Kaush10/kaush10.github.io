import { memo, type CSSProperties } from "react";
import { preload } from "react-dom";
import { Film } from "./LiveStages";
import places from "./stages.json";

/** Where a device's film goes, in shares of the picture's width. assets/blender/stages.py works it out from the camera that took the picture. */
type Screen = { width: number; ratio: number; radius: number; perspective: number; x: number; y: number; turn: number[] };
/** `shift` brings the device to the middle, as the picture has room for its shadow. */
type Device = { ratio: number; shift: number; film?: Screen };
/** A film of the laptops themselves, square and in a light of its own. `across` and `down` are the middle of it that they keep to, in shares of its sides. */
type Showcase = { across: number; down: number };
/** A game fills the stage. `focus` keeps its subject in a tall frame. */
type Scene = { film?: boolean; focus?: string };

export const devices: Record<string, Device | Showcase | undefined> = places;
/** Phones hang in the air. The rest stand on the floor. */
const AFLOAT = ["ridu-station", "seoulwalk"];
const scenes: Record<string, Scene> = {
  cyberworlds: { film: true },
  "nightline-90": { film: true },
  "wirt-dash": { film: true },
  fuhdev: { focus: "50% 24%" },
};

/** How much of the stage's width each wordmark takes. The rest are set in type. */
const MARKS: Record<string, readonly [pct: number, width: number, height: number]> = {
  vinskal: [22, 560, 107],
  "ridu-station": [28, 560, 86],
  "rr-custom-homes": [11, 560, 403],
  "thock-co": [26, 560, 80],
  cyberworlds: [28, 560, 81],
  "nightline-90": [25, 560, 174],
  "wirt-dash": [21, 560, 321],
  kslop: [17, 560, 165],
  fuhdev: [20, 560, 364],
};

const share = (value: number) => `${(100 * value).toFixed(3)}cqw`;

/** Browsers draw a round-cornered film in space at the size it is laid out, then stretch it over a sharp display's pixels. So it is laid out this much larger, and shrunk on its way. */
const SHARP = 2;
/** How large a showcase is drawn. Its picture is the first frame of its film, pixel for pixel. */
const SQUARE = 1920;
const GAME = { width: 1920, height: 1792 };
/** A film laps over the picture's own first frame, so that none of it shows round the edge. */
const LAP = 1.004;

/** Lays a flat element on the screen in the picture, through the lens that took it. */
function lay({ width, ratio, radius, perspective, x, y, turn }: Screen): CSSProperties {
  const [a, b, c, d, e, f, g, h, i] = turn;
  return {
    width: share(width * SHARP),
    aspectRatio: ratio,
    borderRadius: share(radius * SHARP),
    transform: `perspective(${share(perspective)}) translate3d(${share(x)}, ${share(y)}, 0) matrix3d(${[a, b, c, 0, d, e, f, 0, g, h, i, 0, 0, 0, 0, 1].join(",")}) scale(${LAP / SHARP})`,
  };
}

/** `first` is the one that shows on arrival. The rest load right behind it, whether or not they are on screen. */
export const ProjectStage = memo(function ProjectStage({ slug, title, active, first, eager = false, sizes }: { slug: string; title: string; active: boolean; first?: boolean; eager?: boolean; sizes: string }) {
  const device = devices[slug];
  const loading = first || eager ? "eager" : "lazy";
  const load = { loading, decoding: "async", fetchPriority: first ? "high" : "low" } as const;
  const secondary = { loading, decoding: "async", fetchPriority: "low" } as const;
  const markLoad = { loading: eager ? "eager" : "lazy", decoding: "async", fetchPriority: "low" } as const;
  const showcase = device && "across" in device;
  const { film, focus } = scenes[slug] ?? {};
  const mark = MARKS[slug];
  const srcSet = showcase
    ? `/stages/${slug}-1000.webp ${Math.round(1000 * device.across)}w, /stages/${slug}.webp ${Math.round(SQUARE * device.across)}w`
    : device ? `/stages/${slug}-1000.webp 1000w, /stages/${slug}.webp 2000w`
    : film ? `/stages/${slug}-1200.webp 1200w, /stages/${slug}.webp ${GAME.width}w`
    : undefined;

  if (first) {
    preload(`/stages/${slug}.webp`, {
      as: "image",
      fetchPriority: "high",
      ...(srcSet ? { imageSrcSet: srcSet, imageSizes: sizes } : {}),
    });
  }

  return (
    <span className="project-cover">
      {device && !showcase && <img {...secondary} alt="" className="stage-light" src={`/stages/light/${slug}.webp`} width={480} height={480} />}
      <span aria-hidden className="stage-frame"><i /><i /><i /><i /></span>
      {showcase ? (
        <span className="stage-device stage-showcase" style={{ "--across": device.across, "--down": device.down } as CSSProperties}>
          <picture>
            {/* The widths are of the part that shows. */}
            <source srcSet={srcSet} sizes={sizes} />
            <img {...load} alt="" src={`/stages/${slug}.webp`} width={SQUARE} height={SQUARE} />
          </picture>
          <Film src={`/stages/${slug}.mp4`} active={active} />
        </span>
      ) : device ? (
        <span className={`stage-device${AFLOAT.includes(slug) ? " stage-afloat" : ""}`} style={{ "--ratio": device.ratio, "--shift": device.shift } as CSSProperties}>
          <picture>
            <source srcSet={srcSet} sizes={sizes} />
            <img {...load} alt="" src={`/stages/${slug}.webp`} width={2000} height={Math.round(2000 / device.ratio)} />
          </picture>
          {device.film && (
            <span className="stage-screen" style={lay(device.film)}>
              <Film src={`/stages/${slug}.mp4`} active={active} />
            </span>
          )}
        </span>
      ) : film ? (
        <span className="stage-scene">
          <picture>
            <source srcSet={srcSet} sizes={sizes} />
            <img {...load} alt="" src={`/stages/${slug}.webp`} {...GAME} style={{ objectPosition: focus }} />
          </picture>
          <Film src={`/stages/${slug}.mp4`} active={active} focus={focus} shape={GAME.width / GAME.height} />
        </span>
      ) : (
        <span className="stage-scene">
          <img {...load} alt="" src={`/stages/${slug}.webp`} width={1500} height={1690} style={{ objectPosition: focus }} />
        </span>
      )}
      {mark ? (
        <img {...markLoad} alt="" className="stage-mark" src={`/stages/marks/${slug}.webp`} width={mark[1]} height={mark[2]} style={{ "--mark": mark[0] } as CSSProperties} />
      ) : (
        <span aria-hidden className="stage-mark">{title}</span>
      )}
    </span>
  );
});
