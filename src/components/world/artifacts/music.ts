import * as THREE from "three";
import { RACK_SLOTS, type Disc } from "../catalog";
import { ease } from "../lighting";
import { sleeve } from "../music";
import { artifacts } from "../plaques";
import plan from "../room.json";
import type { Studio } from "../studio";
import { discArt } from "./covers";
import { reachBox, type Hit, type Part } from "./part";
import { clip, loadImage, sheet, type Typefaces } from "./print";

/** Radians a second at 33⅓. */
const SPEED = ((100 / 3) * Math.PI * 2) / 60;
/** From the platter's centre to the arm's pivot, and the arm's length. */
const { pivot: [PIVOT_X, PIVOT_Z], arm: ARM } = plan.turntable;
const [LEAD_IN, RUN_OUT] = [0.146, 0.066];
/** A side lasts about twenty minutes. */
const SIDE_SECONDS = 1200;

/** How far the arm swings in for its needle to stand `radius` metres from the centre. */
export function armAngle(radius: number) {
  const gap = (angle: number) => Math.hypot(PIVOT_X - ARM * Math.sin(angle), PIVOT_Z + ARM * Math.cos(angle)) - radius;
  let [low, high] = [0, 0.95];
  for (let i = 0; i < 30; i++) {
    const middle = (low + high) / 2;
    if (gap(middle) > 0) low = middle;
    else high = middle;
  }
  return (low + high) / 2;
}
const START = armAngle(LEAD_IN);
const END = armAngle(RUN_OUT);

/** A meter needle at rest, and how far full level moves it. Radians. */
const REST = 0.8;
const SWEEP = 1.45;

/** The page hears nothing of the record, so the meters follow a made-up bar of four beats. */
function loudness(time: number) {
  const beat = time * 1.95;
  const kick = Math.exp(-5 * (beat % 1)) * (Math.floor(beat) % 4 === 3 ? 0.7 : 1);
  return 0.34 + 0.3 * kick + 0.1 * Math.sin(time * 1.7) + 0.08 * Math.sin(time * 7.3) * Math.sin(time * 3.1);
}

/** The dial of a level meter, lit from behind. */
function meterDial(type: Typefaces) {
  const { pen, texture } = sheet(624, 384);
  const [x, y, radius] = [312, 366, 246];
  const glow = pen.createRadialGradient(x, y, 30, x, y, 390);
  glow.addColorStop(0, "#ffc26a");
  glow.addColorStop(0.55, "#f39a3c");
  glow.addColorStop(1, "#a8521a");
  pen.fillStyle = glow;
  pen.fillRect(0, 0, 624, 384);
  const at = (level: number) => -Math.PI / 2 - REST + SWEEP * level;
  pen.lineWidth = 5;
  for (const [from, to, tone] of [[0, 0.76, "#1c0d04"], [0.76, 1.05, "#8f1204"]] as const) {
    pen.strokeStyle = tone;
    pen.beginPath();
    pen.arc(x, y, radius, at(from), at(to));
    pen.stroke();
  }
  pen.textAlign = "center";
  pen.font = `500 27px ${type.sans}`;
  for (const [level, words] of [[0, "20"], [0.19, "10"], [0.36, "7"], [0.5, "5"], [0.63, "3"], [0.76, "0"], [0.91, "3"], [1.05, ""]] as const) {
    const [cos, sin] = [Math.cos(at(level)), Math.sin(at(level))];
    pen.strokeStyle = pen.fillStyle = level < 0.76 ? "#1c0d04" : "#8f1204";
    pen.beginPath();
    pen.moveTo(x + cos * radius, y + sin * radius);
    pen.lineTo(x + cos * (radius + 24), y + sin * (radius + 24));
    pen.stroke();
    pen.fillText(words, x + cos * (radius + 48), y + sin * (radius + 48) + 9);
  }
  pen.fillStyle = "#1c0d04";
  pen.font = `500 38px ${type.sans}`;
  pen.fillText("VU", x, y - 122);
  return texture;
}

type Events = { pickDisc(id: string): void; loadDisc(id: string | null): void; refresh(): void };
type Slot = { node: THREE.Object3D; rest: THREE.Vector3; lean: number; out: number; art: THREE.MeshStandardMaterial };

/** The music wall. The record and the meters follow the feed and nothing else. The CDs answer the visitor. */
export function music({ part, face, materials }: Studio, type: Typefaces, events: Events): Part & {
  spin(on: boolean): void;
  sleeve(url: string): void;
  stock(discs: Disc[]): void;
  select(id: string | null): void;
  load(id: string | null): void;
} {
  const lamps = ["deck-lamp", "player-lamp"].map((name) => {
    const material = new THREE.MeshBasicMaterial({ color: 0x050505 });
    face(name).material = material;
    return material;
  });
  const [platter, arm, lid, spinner] = ["platter", "arm", "lid", "disc"].map(part);
  const sleeveArt = materials.printed("music");
  face("sleeve-art").material = face("label").material = sleeveArt;
  const discFace = materials.printed("music");
  face("disc-art").material = discFace;
  const dial = meterDial(type);
  const dialLight = new THREE.MeshBasicMaterial({ map: dial });
  face("vu").material = dialLight;
  const needles = [0, 1].map((i) => ({ node: part(`needle-${i}`), level: 0 }));
  const oled = sheet(1240, 248);
  const oledLight = new THREE.MeshBasicMaterial({ map: oled.texture });
  face("oled").material = oledLight;

  const slots: Slot[] = Array.from({ length: RACK_SLOTS }, (_, i) => {
    const node = part(`cd-${i}`);
    const art = materials.printed("music", 1.35);
    face(`cd-art-${i}`).material = art;
    return { node, rest: node.position.clone(), lean: node.rotation.x, out: 0, art };
  });
  const seat = spinner.position.y;

  let discs: Disc[] = [];
  let page = -1;
  let selected: string | null = null;
  let hovered: string | null = null;
  let loaded: Disc | null = null;
  /** The disc in the tray now. It changes while the lid is open. */
  let seated: Disc | null = null;
  let change = 1;
  let live = false;
  let turning = 0;
  let cue = 0;
  let played = 0;
  let discSpeed = 0;
  let sleeveUrl = "";
  let sleeveRequest: AbortController | undefined;
  let covers = new AbortController();
  let sleevePrint: THREE.Texture | undefined;
  const prints = new Map<string, THREE.Texture>();

  /** Artwork by disc. The drawn one stands in until the real one has loaded. */
  function print(disc: Disc) {
    const known = prints.get(disc.id);
    if (known) return known;
    const drawn = discArt(disc, type, null);
    prints.set(disc.id, drawn);
    if (disc.cover) {
      loadImage(disc.cover, covers.signal).then((image) => {
        if (prints.get(disc.id) !== drawn) return;
        prints.set(disc.id, discArt(disc, type, image));
        drawn.dispose();
        fill(true);
        if (seated?.id === disc.id) discFace.map = prints.get(disc.id)!;
        events.refresh();
      }, () => {});
    }
    return drawn;
  }

  /** The rack holds eight. A longer list moves through it with the selection. */
  function fill(force = false) {
    const next = Math.max(0, Math.floor(discs.findIndex(({ id }) => id === selected) / RACK_SLOTS));
    if (next === page && !force) return;
    page = next;
    slots.forEach(({ node, art }, i) => {
      const disc = discs[page * RACK_SLOTS + i];
      node.visible = Boolean(disc);
      if (disc) art.map = print(disc);
    });
  }
  const inSlot = (i: number) => discs[page * RACK_SLOTS + i];

  function drawOled() {
    const { pen, texture } = oled;
    const words = artifacts.music.player;
    pen.fillStyle = "#020306";
    pen.fillRect(0, 0, 1240, 248);
    pen.fillStyle = "#bfe6ff";
    pen.font = `400 40px ${type.mono}`;
    pen.fillText(seated ? words.disc : words.empty, 36, 74);
    if (seated) {
      pen.textAlign = "right";
      pen.fillText(seated.count === null ? words.preview : `${seated.count} ${words.tracks}`, 1204, 74);
      pen.textAlign = "left";
    }
    pen.font = `500 96px ${type.sans}`;
    pen.fillText(clip(pen, seated?.name ?? words.invite, 1160), 36, 194);
    texture.needsUpdate = true;
  }
  drawOled();

  const idOf = ({ item }: Hit) => (item?.startsWith("cd") ? inSlot(Number(item.slice(2)))?.id : undefined);
  const reach = reachBox(part("music"), [1.98, 1.96, 0.5], [0, 0.26, 0.24]);
  const tray = reachBox(part("player"), [0.26, 0.085, 0.21], [0, 0.04, 0]);

  function clearPrints() {
    covers.abort();
    prints.forEach((texture) => texture.dispose());
    prints.clear();
  }

  function showSleeve(url: string) {
    if (url === sleeveUrl) return;
    sleeveUrl = url;
    sleeveRequest?.abort();
    sleeveRequest = new AbortController();
    const { signal } = sleeveRequest;
    loadImage(url, signal).then((image) => {
      if (signal.aborted) return;
      const { pen, texture, canvas } = sheet(640, 640);
      pen.drawImage(image, 0, 0, canvas.width, canvas.height);
      sleevePrint?.dispose();
      sleeveArt.map = sleevePrint = texture;
      events.refresh();
    }, () => {
      if (!signal.aborted && url !== sleeve) showSleeve(sleeve);
    });
  }

  return {
    targets: [
      ...slots.map(({ node }, i) => ({ object: node, stop: "music" as const, item: `cd${i}` })),
      { object: tray, stop: "music", item: "player" },
      { object: reach, stop: "music" },
    ],
    tick({ dt, time }) {
      turning = ease(turning, live ? 1 : 0, live ? 1.6 : 1.1, dt);
      if (dt !== Infinity) {
        platter.rotateY(-SPEED * turning * dt);
        if (live) played = (played + dt) % SIDE_SECONDS;
      }
      // The arm lifts, swings and comes down, in that order both ways.
      cue = ease(cue, live ? 1 : 0, 2.2, dt);
      const swing = THREE.MathUtils.smoothstep(cue, 0.12, 0.82);
      const groove = START + (END - START) * (played / SIDE_SECONDS);
      arm.rotation.y = -groove * swing;
      const down = Math.max(THREE.MathUtils.smoothstep(cue, 0.86, 0.985), 1 - THREE.MathUtils.smoothstep(cue, 0.015, 0.12));
      arm.rotation.x = -0.05 * (1 - down) - (live ? 0.007 * down : 0);
      lamps[0].color.setRGB(3.2, 1.1, 0.3).multiplyScalar(turning).addScalar(0.004);

      // The meters glow faintly all evening. Their needles move with the record.
      dialLight.color.setScalar(0.34 + 0.9 * turning);
      needles.forEach((needle, i) => {
        const loud = live && dt !== Infinity ? loudness(time + i * 0.11) : 0;
        needle.level = ease(needle.level, loud, loud > needle.level ? 16 : 5, dt);
        needle.node.rotation.z = REST - SWEEP * needle.level;
      });

      // A new disc: the lid opens, the disc drops in, the lid closes, and it runs up.
      if (change < 1) {
        change = dt === Infinity ? 1 : Math.min(1, change + dt / 2.1);
        if (change > 0.42 && seated !== loaded) {
          seated = loaded;
          if (seated) discFace.map = print(seated);
          drawOled();
        }
      }
      const open = THREE.MathUtils.smoothstep(change, 0, 0.3) * (1 - THREE.MathUtils.smoothstep(change, 0.72, 1));
      lid.rotation.x = -1.15 * open;
      spinner.visible = Boolean(seated);
      const drop = change < 0.42 ? THREE.MathUtils.smoothstep(change, 0.24, 0.42) : 1 - THREE.MathUtils.smoothstep(change, 0.42, 0.68);
      spinner.position.y = seat + 0.085 * drop;
      discSpeed = ease(discSpeed, seated && change === 1 ? 9 : 0, 1.4, dt);
      if (dt !== Infinity) spinner.rotateY(-discSpeed * dt);
      lamps[1].color.setRGB(0.4, 1.8, 3).multiplyScalar(seated ? 1 : 0.12);

      slots.forEach((slot, i) => {
        const id = inSlot(i)?.id;
        if (!id) return;
        const goal = id === selected ? 1 : id === hovered ? 0.22 : 0;
        slot.out = ease(slot.out, goal, 9, dt);
        const { node, rest, lean, out } = slot;
        node.position.set(rest.x * (1 - 0.1 * out), rest.y + 0.07 * out, rest.z + 0.17 * out);
        node.rotation.x = lean - 0.12 * out;
        node.scale.setScalar(1 + 0.35 * out);
      });
    },
    hover(hit) {
      hovered = (hit && idOf(hit)) ?? null;
      return Boolean(hovered) || (hit?.item === "player" && Boolean(selected ?? seated));
    },
    press(hit) {
      const id = idOf(hit);
      if (id) events.pickDisc(id);
      else if (hit.item === "player") events.loadDisc(loaded && (!selected || loaded.id === selected) ? null : selected);
    },
    spin(on) {
      live = on;
      if (!on) played = 0;
    },
    sleeve: showSleeve,
    stock(next) {
      clearPrints();
      covers = new AbortController();
      discs = next;
      if (seated) {
        seated = next.find(({ id }) => id === seated?.id) ?? null;
        if (seated) discFace.map = print(seated);
        drawOled();
      }
      loaded = next.find(({ id }) => id === loaded?.id) ?? null;
      fill(true);
    },
    select(id) {
      selected = id;
      fill();
    },
    load(id) {
      const next = discs.find((disc) => disc.id === id) ?? null;
      if (next?.id === loaded?.id) return;
      loaded = next;
      change = 0;
    },
    dispose() {
      clearPrints();
      sleeveRequest?.abort();
      sleevePrint?.dispose();
      [...lamps, oledLight, dialLight].forEach((material) => material.dispose());
      [oled.texture, dial].forEach((texture) => texture.dispose());
      [reach, tray].forEach(({ geometry }) => geometry.dispose());
    },
  };
}
