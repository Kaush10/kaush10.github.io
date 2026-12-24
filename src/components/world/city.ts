import * as THREE from "three";
import { draft, type Pen } from "./artifacts/print";
import type { Light } from "./lighting";

const [WIDTH, HEIGHT] = [2048, 768];

/** Small and repeatable, so the skyline is the same on every visit. */
function dice(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

type Row = {
  /** Metres of city in one width of the picture, and the height of its foot over the desk. */
  span: number;
  foot: number;
  count: number;
  /** Lowest and highest roof, as a share of the picture. */
  low: number;
  high: number;
  /** Size of a window in pixels, and how many are lit. */
  cell: number;
  lit: number;
  blur: number;
  seed: number;
};
/** Far to near. The model has one sheet of glass for each, at growing distance, so they slide past each other. */
const ROWS: Row[] = [
  { span: 7, foot: -0.5, count: 40, low: 0.42, high: 0.72, cell: 8, lit: 0.34, blur: 1.2, seed: 77 },
  { span: 6, foot: -0.4, count: 21, low: 0.36, high: 0.78, cell: 12, lit: 0.27, blur: 1.6, seed: 1234 },
  { span: 5, foot: -0.2, count: 9, low: 0.3, high: 0.5, cell: 24, lit: 0.2, blur: 3, seed: 98 },
];

/** One roof: a water tank, a mast or a plant room. */
function roof(pen: Pen, random: () => number, x: number, top: number, width: number, cell: number) {
  const pick = random();
  if (pick < 0.25) pen.fillRect(x + width * 0.3, top - cell * 2, width * 0.38, cell * 2.4);
  else if (pick < 0.42) {
    const mast = x + width * 0.5;
    pen.fillRect(mast, top - cell * 7, Math.max(2, cell * 0.22), cell * 7);
    pen.fillStyle = "rgb(255 255 0)";
    pen.fillRect(mast - cell * 0.2, top - cell * 7.4, Math.max(4, cell * 0.6), Math.max(4, cell * 0.6));
  }
  else if (pick < 0.62) {
    const [tank, wide] = [x + width * 0.22, cell * 2];
    pen.fillRect(tank, top - cell * 3.2, wide, cell * 2);
    pen.beginPath();
    pen.moveTo(tank - cell * 0.15, top - cell * 3.2);
    pen.lineTo(tank + wide / 2, top - cell * 4.1);
    pen.lineTo(tank + wide + cell * 0.15, top - cell * 3.2);
    pen.fill();
    for (const leg of [0.12, 0.84]) pen.fillRect(tank + wide * leg, top - cell * 1.3, cell * 0.16, cell * 1.4);
  } else if (pick < 0.75) pen.fillRect(x + width * 0.12, top - cell * 0.8, width * 0.76, cell);
}

/**
 * A row of buildings as data: red holds how bright a window is and green how solid a building is.
 * Blue is a share of red that names the kind of light: none for a beacon, half for a lamp, all for a cold tube.
 */
function skyline({ count, low, high, cell, lit, blur, seed }: Row) {
  const { canvas, pen } = draft(WIDTH, HEIGHT);
  const random = dice(seed);
  pen.fillRect(0, 0, WIDTH, HEIGHT);
  for (let i = 0; i < count; i++) {
    const width = (WIDTH / count) * (0.7 + random() * 0.9);
    const x = Math.min((i / count) * WIDTH + random() * 24, WIDTH - width);
    const tall = HEIGHT * (low + (high - low) * random() ** 1.7);
    const top = HEIGHT - tall;
    pen.fillStyle = "rgb(0 255 0)";
    pen.fillRect(x, top, width, tall);
    roof(pen, random, x, top, width, cell);
    // Offices light whole floors. Homes light one window here and there.
    const office = random() > 0.6;
    const cold = office && random() > 0.45;
    for (let y = top + cell; y < HEIGHT; y += cell * (office ? 1.35 : 1.75)) {
      const floor = office ? (random() < lit ? 0.85 : 0.04) : lit * random() * 1.8;
      for (let at = x + cell * 0.6; at < x + width - cell; at += cell * (office ? 1.05 : 1.5)) {
        if (random() > floor) continue;
        const bright = 110 + random() * 145;
        pen.fillStyle = `rgb(${bright} 255 ${bright * (cold || random() > 0.9 ? 1 : 0.5)})`;
        pen.fillRect(at, y, cell * (office ? 0.9 : 0.6), cell * 0.75);
      }
    }
  }
  // Out of focus. One blur over the finished picture: a filter that is on while drawing runs once for every window.
  const far = draft(WIDTH, HEIGHT);
  far.pen.filter = `blur(${blur}px)`;
  far.pen.drawImage(canvas, 0, 0);
  const texture = new THREE.CanvasTexture(far.canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

/** The city outside the window: the sky, and three rows of buildings in front of it. */
export function createCity(faces: THREE.Mesh<THREE.BufferGeometry, THREE.Material>[], light: Light) {
  const time = { value: 0 };
  const { skyTop, skyLow, far, near, windows } = Object.fromEntries(
    (["skyTop", "skyLow", "far", "near", "windows"] as const).map((name) => [name, { value: light[name] }]),
  );
  const materials = ROWS.map((row, i) => new THREE.ShaderMaterial({
    uniforms: {
      city: { value: skyline(row) }, place: { value: new THREE.Vector3(row.span, row.foot, (row.span * HEIGHT) / WIDTH) },
      closeness: { value: i / (ROWS.length - 1) }, skyTop, skyLow, far, near, windows, time,
    },
    defines: i ? {} : { SKY: true },
    transparent: i > 0,
    depthWrite: i === 0,
    vertexShader: "varying vec3 vAt;\nvoid main() {\n  vec4 at = modelMatrix * vec4(position, 1.0);\n  vAt = at.xyz;\n  gl_Position = projectionMatrix * viewMatrix * at;\n}",
    fragmentShader: /* glsl */ `
      varying vec3 vAt;
      uniform sampler2D city;
      uniform vec3 place, skyTop, skyLow, far, near, windows;
      uniform float closeness, time;
      void main() {
        vec2 at = vec2(vAt.x / place.x + 0.5, (vAt.y - place.y) / place.z);
        vec3 data = texture2D(city, vec2(at.x, min(at.y, 0.995))).rgb;
        // Haze gathers at street level and takes the far rows first.
        vec3 body = mix(mix(far, skyLow, 0.5 * (1.0 - smoothstep(0.0, 0.8, at.y))), near, 0.3 + 0.7 * closeness);
        // A share survives the blur, so a window has one colour right up to its soft edge.
        float kind = data.b / max(data.r, 0.02);
        vec3 tone = mix(windows, vec3(0.55, 0.75, 1.0) * dot(windows, vec3(0.4)), smoothstep(0.65, 0.85, kind));
        float beat = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(time * 1.6 + at.x * 40.0), 4.0);
        tone = mix(vec3(1.6, 0.16, 0.08) * beat, tone, smoothstep(0.15, 0.35, kind));
        vec3 color = body + tone * data.r * data.r * mix(0.62, 1.0, closeness);
        float solid = smoothstep(0.25, 0.75, data.g);
        #ifdef SKY
          vec3 sky = mix(skyLow, skyTop, smoothstep(0.3, 2.6, vAt.y));
          gl_FragColor = vec4(mix(sky, color, solid), 1.0);
        #else
          gl_FragColor = vec4(color, solid);
        #endif
      }`,
  }));
  faces.forEach((face, i) => (face.material = materials[i]));
  return {
    tick(now: number) {
      time.value = now;
    },
    dispose() {
      materials.forEach((material) => {
        material.uniforms.city.value.dispose();
        material.dispose();
      });
    },
  };
}
