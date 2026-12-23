import * as THREE from "three";
import type { Studio } from "../studio";
import { createKeySound, thock } from "./key-sound";
import type { Hit, Part } from "./part";

const PITCH = 0.01905;
const TRAVEL = 0.0034;
const RIPPLES = 5;
const { abs, cos, exp, hypot, max, sin } = Math;

type Key = { code: string; x: number; z: number; width: number; rest: THREE.Matrix4 };
type Motion = { held: boolean; /** Seconds a tap still keeps the key down. */ hold: number; down: boolean; depth: number; speed: number };

/** The Halo65. Every cap is its own model, drawn together, and pressed from the page or from a real keyboard. */
export function keyboard({ part, face, materials }: Studio): Part {
  const board = part("keyboard");
  const nodes = board.children.filter(({ name }) => name.startsWith("key-"));
  const pieces = new Map<THREE.Material, { geometry: THREE.BufferGeometry; key: number }[]>();
  const box = new THREE.Box3();
  const size = new THREE.Vector3();
  const keys: Key[] = nodes.map((node, key) => {
    node.updateMatrix();
    let width = 1;
    node.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      const { geometry, material } = child as THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
      if (material.name === "cap") width = (box.setFromBufferAttribute(geometry.getAttribute("position") as THREE.BufferAttribute).getSize(size).x + 0.0011) / PITCH;
      pieces.set(material, [...(pieces.get(material) ?? []), { geometry, key }]);
    });
    node.removeFromParent();
    return { code: node.name.slice(4), x: node.position.x, z: node.position.z, width, rest: node.matrix.clone() };
  });
  const batches = [...pieces].map(([material, list]) => {
    const total = (count: (geometry: THREE.BufferGeometry) => number) => list.reduce((sum, { geometry }) => sum + count(geometry), 0);
    const batch = new THREE.BatchedMesh(list.length, total((g) => g.getAttribute("position").count), total((g) => g.index!.count), material);
    const ids = new Map(list.map(({ geometry, key }) => [key, batch.addInstance(batch.addGeometry(geometry))]));
    list.forEach(({ geometry }) => geometry.dispose());
    board.add(batch);
    return { batch, ids };
  });

  // Light between the caps. Each press sends a ring through it.
  const glow = face("keyglow");
  const rings = Array.from({ length: RIPPLES }, () => new THREE.Vector3(0, 0, 10));
  const light = new THREE.ShaderMaterial({
    uniforms: { color: { value: materials.shine.keyglow }, rings: { value: rings }, time: materials.shared.time },
    vertexShader: "varying vec3 vAt;\nvoid main() {\n  vAt = position;\n  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);\n}",
    fragmentShader: /* glsl */ `
      varying vec3 vAt;
      uniform vec3 color;
      uniform vec3 rings[${RIPPLES}];
      uniform float time;
      void main() {
        float wave = 0.72 + 0.28 * sin(vAt.x * 22.0 + time * 0.8);
        vec3 tone = mix(color, color.brg, 0.35 + 0.35 * sin(vAt.x * 9.0 - time * 0.35)) * wave * 0.22;
        for (int i = 0; i < ${RIPPLES}; i++) {
          float away = distance(vAt.xz, rings[i].xy) - rings[i].z * 0.34;
          tone += color.grb * exp(-away * away * 9000.0) * exp(-rings[i].z * 5.0);
        }
        gl_FragColor = vec4(tone, 1.0);
      }`,
  });
  glow.material = light;
  let nextRing = 0;

  const reach = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.034, 0.125).translate(0, 0.018, 0));
  reach.position.copy(board.position);
  reach.rotation.copy(board.rotation);
  reach.updateMatrixWorld();

  const sound = createKeySound();
  const state: Motion[] = keys.map(() => ({ held: false, hold: 0, down: false, depth: 0, speed: 0 }));
  const matrix = new THREE.Matrix4();
  const push = new THREE.Matrix4();
  const point = new THREE.Vector3();

  function pose(index: number) {
    matrix.copy(keys[index].rest).multiply(push.makeTranslation(0, -state[index].depth * TRAVEL, 0));
    for (const { batch, ids } of batches) {
      const id = ids.get(index);
      if (id !== undefined) batch.setMatrixAt(id, matrix);
    }
  }
  keys.forEach((_, index) => pose(index));

  function voice(index: number, down: boolean) {
    const { width, x, z } = keys[index];
    sound.strike(thock(width, x / 0.15, down, Math.random));
    if (!down) return;
    rings[nextRing].set(x, z, 0);
    nextRing = (nextRing + 1) % RIPPLES;
  }

  function release() {
    for (const key of state) key.held = false;
  }

  /** Move one key by a frame. Returns true while it has somewhere to go. */
  function advance(key: Motion, dt: number) {
    if (!key.down && key.depth === 0 && key.speed === 0) return false;
    const goal = key.down ? 1 : 0;
    if (dt === Infinity) {
      const moved = key.depth !== goal;
      key.depth = goal;
      key.speed = 0;
      return moved;
    }
    if (key.down) {
      if (key.depth === 1) return false;
      key.depth = 1 - (1 - key.depth) * exp(-150 * dt);
      if (key.depth > 0.995) key.depth = 1;
      key.speed = 0;
      return true;
    }
    // The return is an underdamped spring, solved exactly so that a slow frame cannot blow it up.
    const [damping, rate] = [52, 78];
    const kick = (key.speed + damping * key.depth) / rate;
    const fade = exp(-damping * dt);
    const [c, k] = [cos(rate * dt), sin(rate * dt)];
    const from = key.depth;
    key.depth = fade * (from * c + kick * k);
    key.speed = fade * rate * (kick * c - from * k) - damping * key.depth;
    if (abs(key.depth) < 0.004 && abs(key.speed) < 0.4) key.depth = key.speed = 0;
    return true;
  }

  function nearest({ point: at }: Hit) {
    board.worldToLocal(point.copy(at));
    const gap = ({ x, z, width }: Key) => hypot(max(0, abs(point.x - x) - ((width - 1) * PITCH) / 2), point.z - z);
    return keys.reduce((best, key, i) => (gap(key) < gap(keys[best]) ? i : best), 0);
  }

  return {
    targets: [{ object: reach, stop: "keyboard" }],
    tick({ dt, stop }) {
      for (const ring of rings) ring.z = Math.min(10, ring.z + (dt === Infinity ? 10 : dt));
      // A key released in another window never reports it.
      if (stop !== "keyboard" || !document.hasFocus()) release();
      for (let i = 0; i < state.length; i++) {
        const key = state[i];
        if (key.down) {
          // A tap has no length under reduced motion, so it keeps only its first sound.
          const instant = dt === Infinity && key.hold > 0;
          key.hold -= dt;
          if (!key.held && key.hold <= 0) {
            key.down = false;
            if (!instant) voice(i, false);
          }
        }
        if (advance(key, dt)) pose(i);
      }
    },
    hover: (hit) => Boolean(hit),
    key(code, down) {
      // macOS drops the key-up of anything held together with Command.
      if (!down && code.startsWith("Meta")) release();
      const index = keys.findIndex((key) => key.code === code);
      if (index < 0 || /^(Escape|Arrow(Left|Right)|Tab)$/.test(code)) return false;
      const key = state[index];
      if (down && !key.held) {
        voice(index, true);
        Object.assign(key, { down: true, hold: 0.045 });
      }
      key.held = down;
      return true;
    },
    press(hit) {
      const index = nearest(hit);
      Object.assign(state[index], { down: true, hold: 0.07 });
      voice(index, true);
    },
    dispose() {
      sound.dispose();
      light.dispose();
      reach.geometry.dispose();
      batches.forEach(({ batch }) => batch.dispose());
    },
  };
}
