import * as THREE from "three";
import { draft } from "./artifacts/print";
import type { Light } from "./lighting";

const [WIDTH, HEIGHT] = [2048, 1024];

/** Small and repeatable, so the skyline is the same on every visit. */
function dice(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

/**
 * The skyline as data: red holds lit windows, green how solid a building is (half for the far row),
 * blue a number of its own for each window, which decides its colour and when it goes dark.
 */
function skyline() {
  const { canvas, pen: ctx } = draft(WIDTH, HEIGHT);
  const random = dice(77);
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  for (const { count, low, high, solid, cell, chance } of [
    { count: 42, low: 0.34, high: 0.66, solid: 128, cell: 9, chance: 0.3 },
    { count: 22, low: 0.16, high: 0.5, solid: 255, cell: 15, chance: 0.24 },
  ]) {
    for (let i = 0; i < count; i++) {
      const width = (WIDTH / count) * (0.7 + random() * 1.1);
      const x = (i / count) * WIDTH + random() * 30 - 40;
      const tall = HEIGHT * (low + (high - low) * random() ** 1.6);
      ctx.fillStyle = `rgb(0 ${solid} 0)`;
      ctx.fillRect(x, HEIGHT - tall, width, tall);
      if (random() > 0.6) ctx.fillRect(x + width * 0.3, HEIGHT - tall - 26, width * 0.35, 30);
      if (random() > 0.72) ctx.fillRect(x + width * 0.48, HEIGHT - tall - 90, 4, 90);
      for (let y = HEIGHT - tall + cell; y < HEIGHT; y += cell * 1.5) {
        const floor = random() < 0.16 ? 0.9 : chance * random() * 1.6;
        for (let at = x + cell * 0.6; at < x + width - cell; at += cell) {
          if (random() > floor) continue;
          ctx.fillStyle = `rgb(${120 + random() * 135} ${solid} ${random() * 255})`;
          ctx.fillRect(at, y, cell * 0.58, cell * 0.72);
        }
      }
    }
  }
  // Out of focus. One blur over the finished picture: a filter that is on while drawing runs once for every window.
  const far = draft(WIDTH, HEIGHT);
  far.pen.filter = "blur(1.5px)";
  far.pen.drawImage(canvas, 0, 0);
  const texture = new THREE.CanvasTexture(far.canvas);
  texture.flipY = false;
  texture.anisotropy = 4;
  return texture;
}

/** The city behind the blinds. */
export function createCity(face: THREE.Mesh<THREE.BufferGeometry, THREE.Material>, light: Light) {
  const uniforms = {
    city: { value: skyline() },
    skyTop: { value: light.skyTop },
    skyLow: { value: light.skyLow },
    far: { value: light.far },
    near: { value: light.near },
    windows: { value: light.windows },
    time: { value: 0 },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: "varying vec2 vUv;\nvoid main() {\n  vUv = uv;\n  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);\n}",
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform sampler2D city;
      uniform vec3 skyTop, skyLow, far, near, windows;
      uniform float time;
      void main() {
        vec3 data = texture2D(city, vUv).rgb;
        vec3 sky = mix(skyLow, skyTop, pow(clamp((0.78 - vUv.y) / 0.7, 0.0, 1.0), 0.65));
        vec3 building = mix(mix(far, skyLow, 0.35 * vUv.y), near, smoothstep(0.5, 1.0, data.g));
        vec3 color = mix(sky, building, smoothstep(0.0, 0.5, data.g));
        float on = step(0.06, fract(data.b * 7.0 + floor(time * 0.05 + data.b * 40.0) * 0.37));
        vec3 tone = mix(windows, vec3(0.55, 0.75, 1.0) * dot(windows, vec3(0.4)), step(0.72, data.b));
        gl_FragColor = vec4(color + tone * data.r * data.r * on, 1.0);
      }`,
  });
  face.material = material;
  return {
    tick(time: number) {
      uniforms.time.value = time;
    },
    dispose() {
      uniforms.city.value.dispose();
      material.dispose();
    },
  };
}
