import * as THREE from "three";
import type { Studio } from "../studio";
import { ease } from "../lighting";
import type { Part } from "./part";

const CRUISE = 5.5;
const RUSH = 26;

/** The Z20. Its fans turn slowly, and a press on the glass sends them up for a moment. */
export function rig({ part, materials }: Studio): Part {
  const fans = [0, 1, 2].map((i) => part(`fan-${i}`));
  const { pulse, time } = materials.shared;
  const reach = new THREE.Mesh(new THREE.BoxGeometry(0.41, 0.32, 0.26).translate(0, 0.16, 0));
  part("fan-0").parent!.getWorldPosition(reach.position);
  reach.rotation.y = -0.3;
  reach.updateMatrixWorld();
  let speed = CRUISE;
  return {
    targets: [{ object: reach, stop: "rig" }],
    tick({ dt, time: now }) {
      time.value = now;
      if (dt === Infinity) return;
      pulse.value += dt;
      speed = ease(speed, pulse.value < 1.4 ? RUSH : CRUISE, pulse.value < 1.4 ? 5 : 0.9, dt);
      for (const fan of fans) fan.rotateZ(speed * dt);
    },
    hover: (hit) => Boolean(hit),
    press() {
      pulse.value = 0;
    },
    dispose: () => reach.geometry.dispose(),
  };
}
