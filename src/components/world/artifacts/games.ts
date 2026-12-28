import * as THREE from "three";
import { topThree, type Game } from "../catalog";
import { glide } from "../lighting";
import plan from "../room.json";
import type { Studio } from "../studio";
import { gameFront, gameSpine } from "./covers";
import type { GameThemes } from "./game-themes";
import { reachBox, type Hit, type Part } from "./part";
import { loadImage, type Typefaces } from "./print";

const { slots: SLOTS, step: STEP } = plan.library;
/** A case is as deep as its cover is wide. It clears its neighbours before it turns. */
const DEPTH = 0.19;
const CLEAR = DEPTH + 0.05;
/** The camera stands a little to the right of the shelf, and a cover looks at it. */
const FACE = 0.16;

type Box = {
  node: THREE.Object3D;
  rest: THREE.Vector3;
  turn: number;
  /** 0 on the shelf, 1 in the visitor's hand, and how fast it is getting there. */
  out: number;
  speed: number;
  front: THREE.MeshStandardMaterial;
  spine: THREE.MeshStandardMaterial;
  game?: Game;
};

const { smoothstep } = THREE.MathUtils;

/** Three favourites face out on their plinths, over a shelf where the whole library stands spine by spine. */
export function games({ part, face, materials }: Studio, type: Typefaces, themes: GameThemes, events: {
  refresh(): void;
  /** Look at the library, or back at the top three. */
  browse(library: boolean): void;
}): Part & {
  stock(games: Game[]): void;
  browse(library: boolean): void;
} {
  const wall = part("games");
  const box = (name: string): Box => {
    const node = part(name);
    const [front, spine] = [materials.printed("games", 1.5), materials.printed("games", 1.5)];
    face(`${name}-front`).material = front;
    face(`${name}-spine`).material = spine;
    return { node, rest: node.position.clone(), turn: node.rotation.y, out: 0, speed: 0, front, spine };
  };
  const heroes = [0, 1, 2].map((i) => box(`hero-${i}`));
  const cases = Array.from({ length: SLOTS }, (_, i) => box(`case-${i}`));
  /** What the pointer finds for a case. It stays on the shelf, so a case that slides out does not slip from under the pointer. */
  const slots = cases.map(() => reachBox(wall, [STEP, 0.285, DEPTH], [0, 0, 0]));
  const ends = [-1, 1].map((side, i) => ({ side, node: part(`bookend-${i}`) }));
  const fronts = new Map<Game, { texture: THREE.CanvasTexture; request: AbortController }>();
  let library: Game[] = [];
  let page = 0;
  let browsing = false;
  /** Whether the pointer in the room is on the library shelf, or null when it is on no box. */
  let over: boolean | null = null;

  function cover(game: Game) {
    const known = fronts.get(game);
    if (known) return known.texture;
    const front = { texture: gameFront(game, type, null), request: new AbortController() };
    fronts.set(game, front);
    if (game.coverUrl) loadImage(game.coverUrl, front.request.signal).then((image) => {
      if (fronts.get(game) !== front) return;
      front.texture.dispose();
      front.texture = gameFront(game, type, image);
      for (const box of [...heroes, ...cases]) if (box.game === game) dress(box, game);
      events.refresh();
    }, () => {});
    return front.texture;
  }

  function dress(target: Box, game: Game | undefined) {
    if (target.game) target.spine.map?.dispose();
    target.game = game;
    target.node.visible = Boolean(game);
    const front = target.front.map = game ? cover(game) : null;
    const share = heroes.includes(target) ? 0.053 / 0.38 : 0.06 / 0.285;
    target.spine.map = game && front ? gameSpine(game, type, share, front.image) : null;
  }

  function discard(game: Game) {
    const front = fronts.get(game)!;
    fronts.delete(game);
    front.request.abort();
    front.texture.dispose();
  }

  /** The cases stand together in the middle of the shelf, between two bookends. */
  function arrange() {
    const shown = library.slice(page * SLOTS, (page + 1) * SLOTS);
    cases.forEach((each, i) => {
      dress(each, shown[i]);
      each.rest.x = (i - (shown.length - 1) / 2) * STEP;
      slots[i].visible = Boolean(shown[i]);
      slots[i].matrixWorld.copy(wall.matrixWorld).multiply(new THREE.Matrix4().makeTranslation(each.rest.x, each.rest.y + 0.1425, each.rest.z));
    });
    for (const { side, node } of ends) node.position.x = side * (shown.length * STEP * 0.5 + 0.002);
    for (const game of fronts.keys()) {
      if (!shown.includes(game) && !heroes.some((hero) => hero.game === game)) discard(game);
    }
  }

  function stock(next: Game[]) {
    library = next;
    page = 0;
    const best = topThree(library);
    heroes.forEach((hero, i) => dress(hero, best[i]));
    arrange();
  }

  const find = ({ item }: Hit) => {
    if (!item) return undefined;
    const [row, i] = item.split(":");
    const game = (row === "hero" ? heroes : cases)[Number(i)].game;
    return game && { mark: game.mark, shelved: row === "case" };
  };
  const reach = reachBox(wall, [1.98, 1.96, 0.5], [0, 0.26, 0.05]);

  return {
    targets: [
      ...heroes.map(({ node }, i) => ({ object: node, stop: "games" as const, item: `hero:${i}` })),
      ...[slots, cases.map(({ node }) => node)].flatMap((row) => row.map((object, i) => ({ object, stop: "games" as const, item: `case:${i}` }))),
      { object: reach, stop: "games" },
    ],
    tick({ dt, stop }) {
      const { selected, pointed } = themes.state();
      const there = stop === "games";
      const at = library.findIndex(({ mark }) => mark === selected);
      if (at >= 0 && Math.floor(at / SLOTS) !== page) {
        page = Math.floor(at / SLOTS);
        arrange();
      }
      // A favourite stands in the room twice. Only the box that was meant comes out.
      const move = (each: Box, shelved: boolean) => {
        const mark = there && each.game?.mark;
        const goal = mark && mark === selected && shelved === browsing ? 1 : mark && mark === pointed && shelved === (over ?? browsing) ? 0.18 : 0;
        [each.out, each.speed] = glide(each.out, each.speed, goal, 7, dt);
        return each.out;
      };
      for (const hero of heroes) {
        const { node, rest, turn } = hero;
        const out = move(hero, false);
        node.position.set(rest.x, rest.y + 0.012 * out, rest.z + 0.17 * out);
        node.rotation.set(-0.05 * out, turn * (1 - out), 0);
      }
      for (const each of cases) {
        const { node, rest, turn } = each;
        const out = move(each, true);
        const slide = smoothstep(out, 0, 0.6);
        const spin = smoothstep(out, 0.42, 1);
        node.position.set(rest.x * (1 - 0.3 * spin), rest.y + 0.016 * spin, rest.z + CLEAR * slide + 0.05 * spin);
        node.rotation.set(-0.04 * spin, turn + (FACE - turn) * spin, 0);
      }
    },
    hover(hit) {
      const found = hit && find(hit);
      over = found ? found.shelved : null;
      themes.hover(found ? found.mark : null);
      return Boolean(found);
    },
    press(hit) {
      const found = find(hit);
      if (!found) return;
      // The other box of the game that is out: they change places.
      const swap = themes.state().selected === found.mark && found.shelved !== browsing;
      events.browse(found.shelved);
      if (!swap) themes.select(found.mark);
    },
    stock,
    browse(next) {
      browsing = next;
    },
    dispose() {
      for (const game of fronts.keys()) discard(game);
      [reach, ...slots].forEach(({ geometry }) => geometry.dispose());
    },
  };
}
