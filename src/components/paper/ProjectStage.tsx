import Image from "next/image";
import type { CSSProperties } from "react";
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
type Scene = { film?: string; focus?: string };

export const devices: Record<string, Device | Showcase | undefined> = places;
/** Phones hang in the air. The rest stand on the floor. */
const AFLOAT = ["ridu-station", "seoulwalk"];
const scenes: Record<string, Scene> = {
  cyberworlds: { film: "/previews/cyberworlds.mp4", focus: "28% 50%" },
  "nightline-90": { film: "/previews/nightline-90.mp4" },
  "wirt-dash": { film: "/stages/wirt-dash.mp4", focus: "30% 50%" },
  fuhdev: { focus: "50% 24%" },
};

/** How much of the stage's width each wordmark takes. The rest are set in type. */
const MARKS: Record<string, number> = {
  vinskal: 22, "ridu-station": 28, "rr-custom-homes": 11, "thock-co": 26, cyberworlds: 28, "nightline-90": 25, "wirt-dash": 21, kslop: 17, fuhdev: 20,
};

/** What a stage has to say about its picture, as it is also seen away from the article. */
const NOTES: Record<string, string> = { seoulwalk: "Redesign, drawn after the study" };

const share = (value: number) => `${(100 * value).toFixed(3)}cqw`;

/** Browsers draw a round-cornered film in space at the size it is laid out, then stretch it over a sharp display's pixels. So it is laid out this much larger, and shrunk on its way. */
const SHARP = 2;
/** How large a showcase is drawn. Its picture is the first frame of its film, pixel for pixel. */
const SQUARE = 1920;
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
export function ProjectStage({ slug, title, active, first, sizes }: { slug: string; title: string; active: boolean; first?: boolean; sizes: string }) {
  const device = devices[slug];
  const load = { loading: "eager", decoding: "async", fetchPriority: first ? "high" : "low", unoptimized: true } as const;
  const secondary = { loading: "eager", decoding: "async", fetchPriority: "low", unoptimized: true } as const;
  const showcase = device && "across" in device;
  const { film, focus } = scenes[slug] ?? {};
  const mark = MARKS[slug];
  const showcaseSrcSet = showcase
    ? `/stages/${slug}-1000.webp ${Math.round(1000 * device.across)}w, /stages/${slug}.webp ${Math.round(SQUARE * device.across)}w`
    : undefined;
  const deviceSrcSet = device && !showcase ? `/stages/${slug}-1000.webp 1000w, /stages/${slug}.webp 2000w` : undefined;

  if (first) {
    preload(`/stages/${slug}.webp`, {
      as: "image",
      fetchPriority: "high",
      ...(showcaseSrcSet ? { imageSrcSet: showcaseSrcSet, imageSizes: sizes } : deviceSrcSet ? { imageSrcSet: deviceSrcSet, imageSizes: sizes } : {}),
    });
  }

  return (
    <span className="project-cover">
      {device && !showcase && <Image {...secondary} alt="" className="stage-light" src={`/stages/light/${slug}.webp`} width={480} height={480} />}
      <span aria-hidden className="stage-frame"><i /><i /><i /><i /></span>
      {showcase ? (
        <span className="stage-device stage-showcase" style={{ "--across": device.across, "--down": device.down } as CSSProperties}>
          <picture>
            {/* The widths are of the part that shows. */}
            <source srcSet={showcaseSrcSet} sizes={sizes} />
            <Image {...load} alt="" src={`/stages/${slug}.webp`} width={SQUARE} height={SQUARE} />
          </picture>
          <Film src={`/stages/${slug}.mp4`} active={active} />
        </span>
      ) : device ? (
        <span className={`stage-device${AFLOAT.includes(slug) ? " stage-afloat" : ""}`} style={{ "--ratio": device.ratio, "--shift": device.shift } as CSSProperties}>
          <picture>
            <source srcSet={deviceSrcSet} sizes={sizes} />
            <Image {...load} alt="" src={`/stages/${slug}.webp`} width={2000} height={Math.round(2000 / device.ratio)} />
          </picture>
          {device.film && (
            <span className="stage-screen" style={lay(device.film)}>
              <Film src={`/stages/${slug}.mp4`} active={active} />
            </span>
          )}
        </span>
      ) : (
        <span className="stage-scene">
          <Image {...load} alt="" src={`/stages/${slug}.webp`} width={1240} height={800} style={{ objectPosition: focus }} />
          {film && <Film src={film} active={active} focus={focus} />}
        </span>
      )}
      {mark ? (
        <Image {...secondary} alt="" className="stage-mark" src={`/stages/marks/${slug}.webp`} width={528} height={100} style={{ "--mark": mark } as CSSProperties} />
      ) : (
        <span aria-hidden className="stage-mark">{title}</span>
      )}
      {NOTES[slug] && <span aria-hidden className="stage-label">{NOTES[slug]}</span>}
    </span>
  );
}
