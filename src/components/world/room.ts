import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { bakeOcclusion, occlusionUV, type Receiver } from "./occlusion";
import { between } from "./lighting";
import { block, mesh, metricUV, type Surfaces } from "./surfaces";

// The desk top is y = 0. The wall is behind it, the window is on the left.
export const DESK = { width: 2.1, depth: 0.82, back: -0.42 } as const;
const WALL = -0.46;
const FLOOR = -0.74;
const SIDE = -1.72;

/** Deterministic, so every visit and every capture gets the same room. */
function sequence(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

function planks(count: number, width: number, height: number, depth: number, gap: number) {
  const board = depth / count;
  return mergeGeometries(
    Array.from({ length: count }, (_, i) =>
      block(width, height, board - gap, 0.0025, 2).translate(0, 0, -depth / 2 + board * (i + 0.5)),
    ),
  );
}

function desk(s: Surfaces) {
  const group = new THREE.Group();
  const { width, depth, back } = DESK;
  const middle = back + depth / 2;
  const top = mesh(planks(5, width, 0.04, depth, 0.0012), s.oak.clone(), 0, -0.02, middle);
  group.add(top);
  const frame = [
    block(width - 0.24, 0.07, 0.024).translate(0, -0.077, middle + depth / 2 - 0.09),
    block(width - 0.24, 0.07, 0.024).translate(0, -0.077, back + 0.09),
  ];
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) {
      frame.push(block(0.052, 0.7, 0.052, 0.006).translate(x * (width / 2 - 0.12), -0.39, middle + z * (depth / 2 - 0.09)));
    }
    frame.push(block(0.03, 0.05, depth - 0.24).translate(x * (width / 2 - 0.12), -0.5, middle));
  }
  group.add(mesh(mergeGeometries(frame), s.oak));
  return { group, top };
}

function windowWall(s: Surfaces) {
  const group = new THREE.Group();
  const [z0, z1, y0, y1] = [-0.2, 1.62, -0.12, 1.86];
  const wall = [
    block(0.16, 4, 0.8).translate(0, 1.26, z0 - 0.4),
    block(0.16, 4, 2).translate(0, 1.26, z1 + 1),
    block(0.16, 0.62, z1 - z0).translate(0, FLOOR + 0.31, (z0 + z1) / 2),
    block(0.16, 1.5, z1 - z0).translate(0, y1 + 0.75, (z0 + z1) / 2),
  ];
  group.add(mesh(mergeGeometries(wall), s.plaster));
  const bars = [
    block(0.24, 0.03, z1 - z0 + 0.06).translate(0.04, y0 + 0.012, (z0 + z1) / 2),
    block(0.06, 0.04, z1 - z0).translate(0, y1 - 0.02, (z0 + z1) / 2),
  ];
  for (let i = 0; i <= 4; i++) {
    bars.push(block(0.05, y1 - y0, i % 4 ? 0.022 : 0.045).translate(0, (y0 + y1) / 2, z0 + ((z1 - z0) * i) / 4));
  }
  for (let i = 1; i < 4; i++) {
    bars.push(block(0.04, 0.02, z1 - z0).translate(0, y0 + ((y1 - y0) * i) / 4, (z0 + z1) / 2));
  }
  group.add(mesh(mergeGeometries(bars), s.walnut));

  // Leaves outside. They are never framed, but they break up the light on the wall.
  const random = sequence(11);
  const blade = new THREE.Shape();
  blade.moveTo(-0.056, 0);
  blade.quadraticCurveTo(-0.006, 0.04, 0.056, 0);
  blade.quadraticCurveTo(-0.006, -0.04, -0.056, 0);
  const leaf = new THREE.ShapeGeometry(blade, 8);
  const foliage = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  const leaves = new THREE.InstancedMesh(leaf, foliage, 170);
  const pose = new THREE.Object3D();
  for (let i = 0; i < leaves.count; i++) {
    const along = random();
    pose.position.set(-0.5 - random() * 0.5, 1.8 - along * 0.9 + (random() - 0.5) * 0.5, 0.1 + along * 1.3 + (random() - 0.5) * 0.5);
    pose.rotation.set(random() * 6, random() * 6, random() * 6);
    pose.scale.setScalar(0.6 + random() * 0.8);
    pose.updateMatrix();
    leaves.setMatrixAt(i, pose.matrix);
  }
  leaves.castShadow = true;
  group.add(leaves);
  const sky = new THREE.MeshBasicMaterial({ fog: false });
  const view = new THREE.Mesh(new THREE.PlaneGeometry(9, 6), sky);
  view.rotation.y = Math.PI / 2;
  view.position.set(-1.6, 1, 0.8);
  group.add(view);
  group.position.x = SIDE - 0.08;
  return { group, foliage, sky };
}

/** The linen lamp from the photographs: a tall drum on a turned base. */
function lamp(s: Surfaces) {
  const group = new THREE.Group();
  const shade = s.linen.clone();
  shade.emissive.set("#ff9d4a");
  shade.emissiveMap = shade.map;
  shade.side = THREE.DoubleSide;
  const drum = metricUV(new THREE.CylinderGeometry(0.066, 0.07, 0.29, 64, 1, true));
  // Wrap the weave round the drum. Box projection would smear it at the sides.
  const uv = drum.getAttribute("uv");
  const position = drum.getAttribute("position");
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, (i % 65) / 64 * 0.455, position.getY(i));
  }
  group.add(mesh(drum, shade, 0, 0.185, 0));
  group.add(mesh(metricUV(new THREE.CylinderGeometry(0.058, 0.064, 0.034, 64)), s.walnut, 0, 0.017, 0));
  const rims = mergeGeometries(
    [0.04, 0.33].map((y) => new THREE.TorusGeometry(y < 0.1 ? 0.07 : 0.066, 0.0016, 8, 64).rotateX(Math.PI / 2).translate(0, y, 0)),
  );
  group.add(mesh(rims, s.brass));
  const glow = new THREE.PointLight("#ff9b4d", 0, 1.7, 2);
  glow.position.y = 0.2;
  // Light leaves through the linen, so the shadow starts below the drum and its base.
  glow.castShadow = true;
  Object.assign(glow.shadow.camera, { near: 0.19, far: 1.7 });
  glow.shadow.bias = -0.003;
  glow.shadow.radius = 2.5;
  group.add(glow);
  return { group, shade, glow };
}

/** A plum branch in a stoneware bottle. */
function branch(s: Surfaces) {
  const group = new THREE.Group();
  const profile = [
    [0, 0], [0.036, 0], [0.047, 0.012], [0.053, 0.045], [0.045, 0.085], [0.022, 0.112], [0.015, 0.14], [0.02, 0.152], [0.014, 0.151], [0.011, 0.12],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const curve = new THREE.SplineCurve(profile);
  group.add(mesh(metricUV(new THREE.LatheGeometry(curve.getPoints(48), 56)), s.ceramic));
  const random = sequence(29);
  const buds: THREE.Vector3[] = [];
  const twigs: THREE.BufferGeometry[] = [];
  function grow(from: THREE.Vector3, heading: THREE.Vector3, length: number, radius: number, depth: number) {
    const points = [from.clone()];
    const step = heading.clone();
    for (let i = 0; i < 5; i++) {
      step.x += (random() - 0.5) * 0.7;
      step.z += (random() - 0.5) * 0.5;
      step.y += (random() - 0.42) * 0.5;
      points.push(points[i].clone().addScaledVector(step.normalize(), length / 5));
    }
    const path = new THREE.CatmullRomCurve3(points);
    twigs.push(new THREE.TubeGeometry(path, 18, radius, 7));
    for (let i = 0; i < 4 + depth; i++) {
      if (depth > 0) buds.push(path.getPoint(0.25 + random() * 0.75));
    }
    if (depth === 2) return;
    for (let i = 0; i < 3; i++) {
      const at = path.getPoint(0.35 + 0.28 * i);
      const side = new THREE.Vector3(i % 2 ? 1 : -1, 0.5 + random() * 0.6, (random() - 0.5) * 0.8);
      grow(at, side, length * 0.52, radius * 0.55, depth + 1);
    }
  }
  grow(new THREE.Vector3(0, 0.1, 0), new THREE.Vector3(0.12, 1, 0.05), 0.42, 0.0042, 0);
  group.add(mesh(mergeGeometries(twigs), new THREE.MeshStandardMaterial({ color: "#3a2920", roughness: 0.9 })));
  const petal = new THREE.SphereGeometry(0.007, 14, 8).scale(1, 0.3, 0.86).translate(0.0074, 0, 0);
  const flower = mergeGeometries(Array.from({ length: 5 }, (_, i) => petal.clone().rotateZ(0.5).rotateY((i * Math.PI * 2) / 5)));
  const flowers = new THREE.InstancedMesh(flower, new THREE.MeshStandardMaterial({ roughness: 0.8 }), buds.length);
  const pose = new THREE.Object3D();
  const color = new THREE.Color();
  buds.forEach((bud, i) => {
    pose.position.copy(bud);
    pose.rotation.set(random() * 2 - 1, random() * 6, random() * 2 - 1);
    pose.scale.setScalar(0.55 + random() * 0.75);
    pose.updateMatrix();
    flowers.setMatrixAt(i, pose.matrix);
    flowers.setColorAt(i, color.set(random() > 0.3 ? "#b8453c" : "#e3a48f"));
  });
  flowers.castShadow = flowers.receiveShadow = true;
  group.add(flowers);
  return group;
}

/** Dust in the beam between the window and the desk. */
function motes() {
  const random = sequence(5);
  const count = 150;
  const position = new Float32Array(count * 3);
  const phase = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const along = random() * 2.3;
    position.set([SIDE + 0.15 + along, 1.3 - along * 0.44 + (random() - 0.5) * 1.1, 0.05 + random() * 0.8], i * 3);
    phase[i] = random();
  }
  const time = { value: 0 };
  const tint = { value: new THREE.Color() };
  const points = new THREE.Points(
    new THREE.BufferGeometry()
      .setAttribute("position", new THREE.BufferAttribute(position, 3))
      .setAttribute("phase", new THREE.BufferAttribute(phase, 1)),
    new THREE.ShaderMaterial({
      uniforms: { time, tint, height: { value: 1 } },
      vertexShader: /* glsl */ `
        attribute float phase;
        uniform float time, height;
        varying float glow;
        void main() {
          float t = time*.05 + phase*6.2832;
          vec4 eye = modelViewMatrix * vec4(position + .09*vec3(sin(t*1.3), sin(t + phase*9.), cos(t*.8)), 1.);
          gl_Position = projectionMatrix * eye;
          gl_PointSize = clamp((.0014 + .0016*phase) * height / -eye.z, 1., 9.);
          glow = (.15 + .22*sin(t*3. + phase*20.)*phase) * smoothstep(.35, .9, -eye.z);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 tint;
        varying float glow;
        void main() {
          float r = length(gl_PointCoord - .5);
          gl_FragColor = vec4(tint * glow * smoothstep(.5, .1, r), 1.);
        }`,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      transparent: true,
    }),
  );
  points.onBeforeRender = (renderer) => {
    points.material.uniforms.height.value = renderer.domElement.height * 2.2;
  };
  return { points, tint: tint.value, tick: (seconds: number) => (time.value = seconds) };
}

/** What metal and glass reflect: a warm room with one tall window and a soft ceiling bounce. */
function reflections(renderer: THREE.WebGLRenderer) {
  const scene = new THREE.Scene();
  const panel = (color: string, strength: number, size: [number, number], at: [number, number, number]) => {
    const material = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(strength), side: THREE.DoubleSide });
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(...size), material);
    plane.position.set(...at);
    plane.lookAt(0, 0, 0);
    scene.add(plane);
  };
  const shell = new THREE.Mesh(
    new THREE.BoxGeometry(8, 5, 8),
    ["#8d7a63", "#7e6c57", "#c9b593", "#4a3423", "#6d5d4b", "#a48f72"].map(
      (color) => new THREE.MeshBasicMaterial({ color, side: THREE.BackSide }),
    ),
  );
  scene.add(shell);
  panel("#fff0d2", 9, [1.5, 2.6], [-3.6, 1.1, 1.2]);
  panel("#fff0d2", 9, [1.1, 2.6], [-3.6, 1.1, 3]);
  panel("#ffe6c4", 2.4, [4.5, 0.7], [0.6, 2.4, 0.8]);
  panel("#dfe6ea", 1.6, [0.5, 3], [3.7, 0.8, 1.6]);
  const generator = new THREE.PMREMGenerator(renderer);
  const target = generator.fromScene(scene, 0.012);
  generator.dispose();
  scene.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    object.geometry.dispose();
    [object.material].flat().forEach((material: THREE.Material) => material.dispose());
  });
  return target;
}

export function buildRoom(renderer: THREE.WebGLRenderer, scene: THREE.Scene, s: Surfaces, compact: boolean) {
  const environment = reflections(renderer);
  scene.environment = environment.texture;
  const air = new THREE.Color();
  scene.background = air;
  const fog = new THREE.Fog(air);
  scene.fog = fog;

  const table = desk(s);
  const wall = mesh(metricUV(new THREE.PlaneGeometry(8, 4.4)), s.plaster.clone(), 0.9, FLOOR + 2.2, WALL);
  const ground = mesh(planks(18, 8, 0.02, 4.4, 0.0016), s.floor.clone(), 0.9, FLOOR - 0.01, WALL + 2.2);
  const skirting = mesh(block(8, 0.11, 0.018), s.oak, 0.9, FLOOR + 0.055, WALL + 0.009);
  const outside = windowWall(s);
  scene.add(table.group, wall, ground, skirting, outside.group);
  const linen = lamp(s);
  linen.group.position.set(-0.36, 0, -0.27);
  const bough = branch(s);
  bough.position.set(0.94, 0, -0.27);
  scene.add(linen.group, bough);

  const dust = motes();
  const sun = new THREE.DirectionalLight();
  sun.castShadow = true;
  // Redrawn only while something moves, so it can be large.
  const shadowSize = compact ? 3072 : 4096;
  Object.assign(sun.shadow.camera, { left: -1.75, right: 1.75, top: 1.4, bottom: -1.05, near: 0.5, far: 7 });
  sun.shadow.bias = -0.0002;
  const fill = new THREE.HemisphereLight();
  scene.add(sun, fill, dust.points);

  const plane = (part: THREE.Mesh, size: number, origin: number[], u: number[], v: number[]): Receiver => {
    const receiver = {
      material: part.material as THREE.MeshStandardMaterial,
      origin: new THREE.Vector3(...origin),
      u: new THREE.Vector3(...u),
      v: new THREE.Vector3(...v),
      size,
    };
    occlusionUV(part, receiver);
    return receiver;
  };
  const receivers = [
    plane(table.top, 1536, [-DESK.width / 2, 0, DESK.back + DESK.depth], [DESK.width, 0, 0], [0, 0, -DESK.depth]),
    plane(wall, 1024, [-1.8, -0.8, WALL], [3.8, 0, 0], [0, 2.3, 0]),
    plane(ground, 512, [-2, FLOOR, 1.6], [4.4, 0, 0], [0, 0, -2.1]),
  ];
  let freeOcclusion = () => {};
  return {
    tick: dust.tick,
    /** Set every light to `hour` on the evening. */
    light(hour: number) {
      const { a, b, t } = between(hour);
      const { lerp } = THREE.MathUtils;
      sun.position.lerpVectors(a.toSun, b.toSun, t).setLength(4);
      sun.color.lerpColors(a.sun, b.sun, t);
      sun.intensity = lerp(a.sunPower, b.sunPower, t);
      outside.sky.color.lerpColors(a.sky, b.sky, t);
      outside.foliage.color.lerpColors(a.leaves, b.leaves, t);
      air.lerpColors(a.air, b.air, t);
      fog.color.lerpColors(a.haze, b.haze, t);
      fill.color.lerpColors(a.above, b.above, t);
      fill.groundColor.lerpColors(a.below, b.below, t);
      fill.intensity = lerp(a.fill, b.fill, t);
      scene.environmentIntensity = lerp(a.reflections, b.reflections, t);
      linen.glow.intensity = lerp(a.lamp, b.lamp, t);
      // By day the lamp is too faint to cast any, so nothing that moves has to redraw them.
      linen.glow.shadow.intensity = Math.min(1, hour);
      linen.glow.shadow.autoUpdate = hour > 0;
      linen.shade.emissiveIntensity = lerp(a.shade, b.shade, t);
      dust.tint.lerpColors(a.dust, b.dust, t);
    },
    /** Draw the next shadows at this share of their full size. */
    shadowDetail(share: number) {
      const size = shadowSize * share;
      if (sun.shadow.mapSize.x === size) return;
      // A coarser texel shades itself further out, so the offset that hides it grows as well.
      sun.shadow.normalBias = 0.0016 / share;
      sun.shadow.mapSize.setScalar(size);
      // The lamp draws six of these, one for each side of a cube.
      linen.glow.shadow.mapSize.setScalar(size / 4);
      for (const { shadow } of [sun, linen.glow]) {
        shadow.map?.dispose();
        shadow.map = null;
      }
    },
    /** The air thickens behind whatever the camera is on, however far back it stands. */
    haze(distance: number) {
      fog.near = distance + 0.7;
      fog.far = distance + 8;
    },
    /** Call once every artifact is in place. */
    settle() {
      freeOcclusion();
      freeOcclusion = bakeOcclusion(renderer, scene, receivers);
    },
    dispose() {
      freeOcclusion();
      environment.dispose();
      sun.dispose();
      linen.glow.dispose();
    },
  };
}
