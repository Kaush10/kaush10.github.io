import * as THREE from "three";
import { topThree, type Game } from "../catalog";
import { ease } from "../lighting";
import type { Studio } from "../studio";
import { gameFront, gameSpine } from "./covers";
import type { GameThemes } from "./game-themes";
import type { Hit, Part } from "./part";
import { loadImage, type Typefaces } from "./print";

const SLOTS = 8;
/** The step between two cases in the drawer. assets/blender/games.py has the same numbers. */
const STEP = 0.127;
const DRAWER = 0.105;

type Box = {
  node: THREE.Object3D;
  rest: THREE.Vector3;
  turn: number;
  /** 0 on the shelf, 1 in the visitor's hand. */
  out: number;
  front: THREE.MeshStandardMaterial;
  spine: THREE.MeshStandardMaterial;
  game?: Game;
};

/** Three boxed favourites in lit niches over a drawer with the whole library. */
export function games({ part, face, materials }: Studio, type: Typefaces, themes: GameThemes, events: { refresh(): void }): Part & {
  stock(games: Game[]): void;
  open(wide: boolean): void;
} {
  const box = (name: string, gain: number): Box => {
    const node = part(name);
    const [front, spine] = [materials.printed("games", gain), materials.printed("games", gain)];
    face(`${name}-front`).material = front;
    face(`${name}-spine`).material = spine;
    return { node, rest: node.position.clone(), turn: node.rotation.y, out: 0, front, spine };
  };
  const heroes = [0, 1, 2].map((i) => box(`hero-${i}`, 2.1));
  const cases = Array.from({ length: SLOTS }, (_, i) => box(`case-${i}`, 1.15));
  const drawer = part("tray");
  const closed = drawer.position.z;
  const fronts = new Map<string, THREE.Texture>();
  let library: Game[] = [];
  let page = 0;
  let pulled = 0;
  let wide = false;

  function dress(target: Box, game: Game | undefined, share: number) {
    target.game = game;
    target.node.visible = Boolean(game);
    if (!game) return;
    target.front.map = fronts.get(game.mark)!;
    target.spine.map?.dispose();
    target.spine.map = gameSpine(game, type, share);
  }

  /** The drawer shows eight at a time and centres what it has. */
  function arrange() {
    const shown = library.slice(page * SLOTS, (page + 1) * SLOTS);
    cases.forEach((each, i) => {
      dress(each, shown[i], 0.074);
      each.rest.x = (i - (shown.length - 1) / 2) * STEP;
    });
  }

  function stock(next: Game[]) {
    fronts.forEach((texture) => texture.dispose());
    fronts.clear();
    library = next;
    page = 0;
    for (const game of next) {
      fronts.set(game.mark, gameFront(game, type, null));
      if (!game.coverUrl) continue;
      loadImage(game.coverUrl).then((image) => {
        if (library !== next) return;
        fronts.get(game.mark)?.dispose();
        fronts.set(game.mark, gameFront(game, type, image));
        for (const each of [...heroes, ...cases]) if (each.game?.mark === game.mark) each.front.map = fronts.get(game.mark)!;
        events.refresh();
      }, () => {});
    }
    const best = topThree(next);
    heroes.forEach((hero, i) => dress(hero, best[i], 0.165));
    arrange();
  }

  const gameOf = ({ item }: Hit) => {
    if (!item) return undefined;
    const [row, i] = item.split(":");
    return (row === "hero" ? heroes : cases)[Number(i)].game;
  };
  const reach = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.96, 0.24));
  reach.position.set(1.64, 0.56, -0.34);
  reach.updateMatrixWorld();

  return {
    targets: [
      ...heroes.map(({ node }, i) => ({ object: node, stop: "games" as const, item: `hero:${i}` })),
      ...cases.map(({ node }, i) => ({ object: node, stop: "games" as const, item: `case:${i}` })),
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
      const favourite = heroes.some(({ game }) => game && game.mark === selected);
      // The drawer comes out when the camera arrives, and further for a game that lives only there.
      pulled = ease(pulled, there ? (wide || (selected && !favourite) ? 1 : 0.4) : 0, 4.5, dt);
      drawer.position.z = closed + DRAWER * pulled;

      for (const each of [...heroes, ...cases]) {
        const { game, node, rest, turn } = each;
        if (!game) continue;
        const hero = heroes.includes(each);
        const mine = there && game.mark === selected && (hero || !favourite);
        each.out = ease(each.out, mine ? 1 : there && game.mark === pointed ? 0.2 : 0, 7, dt);
        const { out } = each;
        if (hero) {
          node.position.set(rest.x, rest.y + 0.012 * out, rest.z + 0.17 * out);
          node.rotation.set(-0.05 * out, turn * (1 - out), 0);
        } else {
          node.position.set(rest.x * (1 - 0.12 * out), rest.y + 0.12 * out, rest.z + 0.12 * out);
          node.rotation.set(-0.08 * out, turn * (1 - out), 0);
          node.scale.setScalar(1 + 0.12 * out);
        }
      }
    },
    hover(hit) {
      const game = hit && gameOf(hit);
      themes.hover(game ? game.mark : null);
      return Boolean(game);
    },
    press(hit) {
      const game = gameOf(hit);
      if (game) themes.select(game.mark);
    },
    stock,
    open(next) {
      wide = next;
    },
    dispose() {
      fronts.forEach((texture) => texture.dispose());
      reach.geometry.dispose();
    },
  };
}
