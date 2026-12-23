import * as THREE from "three";
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js";

const LEVELS = 6;

const vertexShader = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

const pass = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>, blending: THREE.Blending = THREE.NoBlending) =>
  new FullScreenQuad(
    new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms, blending, transparent: blending !== THREE.NoBlending, depthTest: false, depthWrite: false }),
  );

/** Four taps between texels average sixteen. The first level also holds back single hot pixels. */
const shrink = /* glsl */ `
varying vec2 vUv;
uniform sampler2D image;
uniform vec2 texel;
uniform float first;
vec4 tap(vec2 at) {
  vec3 c = min(texture2D(image, at).rgb, 24.0);
  float peak = max(c.r, max(c.g, c.b));
  if (first > 0.5) c *= smoothstep(0.55, 2.2, peak);
  float weight = first > 0.5 ? 1.0 / (1.0 + peak) : 1.0;
  return vec4(c * weight, weight);
}
void main() {
  vec4 sum = tap(vUv) * 2.0;
  sum += tap(vUv + texel * vec2(-1.0, -1.0)) + tap(vUv + texel * vec2(1.0, -1.0));
  sum += tap(vUv + texel * vec2(-1.0, 1.0)) + tap(vUv + texel * vec2(1.0, 1.0));
  gl_FragColor = vec4(sum.rgb / sum.a, 1.0);
}`;

const grow = /* glsl */ `
varying vec2 vUv;
uniform sampler2D image;
uniform vec2 texel;
void main() {
  vec3 sum = texture2D(image, vUv).rgb * 4.0;
  sum += (texture2D(image, vUv + texel * vec2(1.0, 0.0)).rgb + texture2D(image, vUv - texel * vec2(1.0, 0.0)).rgb) * 2.0;
  sum += (texture2D(image, vUv + texel * vec2(0.0, 1.0)).rgb + texture2D(image, vUv - texel * vec2(0.0, 1.0)).rgb) * 2.0;
  sum += texture2D(image, vUv + texel).rgb + texture2D(image, vUv - texel).rgb;
  sum += texture2D(image, vUv + texel * vec2(1.0, -1.0)).rgb + texture2D(image, vUv + texel * vec2(-1.0, 1.0)).rgb;
  gl_FragColor = vec4(sum / 16.0, 0.72);
}`;

/**
 * Neutral tone mapping keeps the colour of neon and of a screen, where filmic curves wash both out.
 * Its toe is left out: that is made for daylight, and here it would sink the shadows.
 */
const develop = /* glsl */ `
varying vec2 vUv;
uniform sampler2D image;
uniform sampler2D bloom;
uniform float glow;
uniform float seed;
vec3 neutral(vec3 color) {
  const float start = 0.72;
  float peak = max(color.r, max(color.g, color.b));
  if (peak < start) return color;
  float d = 1.0 - start;
  float squeezed = 1.0 - d * d / (peak + d - start);
  color *= squeezed / peak;
  return mix(color, vec3(squeezed), 1.0 - 1.0 / (0.12 * (peak - squeezed) + 1.0));
}
float grain(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
void main() {
  vec3 color = texture2D(image, vUv).rgb + texture2D(bloom, vUv).rgb * glow;
  vec2 off = vUv - 0.5;
  color *= 1.0 - 0.42 * dot(off, off);
  color = neutral(max(color * 1.12, 0.0));
  color = mix(color * 12.92, 1.055 * pow(max(color, 0.0), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, color));
  // A dark wall under one lamp shows every step of an 8-bit screen. Noise of one step hides them.
  color += (grain(gl_FragCoord.xy + seed) - 0.5) * 2.4 / 255.0;
  gl_FragColor = vec4(color, 1.0);
}`;

/** Draws the room into a floating-point picture, lets bright parts bleed, and develops it for the screen. */
export function createPost(renderer: THREE.WebGLRenderer, samples: number) {
  const settings = { type: THREE.HalfFloatType, generateMipmaps: false };
  const picture = new THREE.WebGLRenderTarget(1, 1, { ...settings, samples });
  const levels = Array.from({ length: LEVELS }, () => new THREE.WebGLRenderTarget(1, 1, { ...settings, depthBuffer: false }));
  const texel = () => ({ image: { value: null as THREE.Texture | null }, texel: { value: new THREE.Vector2() }, first: { value: 0 } });
  const down = texel();
  const up = texel();
  const final = { image: { value: picture.texture }, bloom: { value: levels[0].texture }, glow: { value: 0.24 }, seed: { value: 0 } };
  const shrinking = pass(shrink, down);
  const growing = pass(grow, up, THREE.AdditiveBlending);
  const developing = pass(develop, final);

  return {
    /** What the room is drawn into. Three builds its shaders for one kind of target. */
    picture,
    size(width: number, height: number) {
      picture.setSize(width, height);
      levels.forEach((level, i) => level.setSize(Math.max(1, width >> (i + 1)), Math.max(1, height >> (i + 1))));
    },
    render(scene: THREE.Scene, camera: THREE.Camera, grainSeed: number) {
      renderer.setRenderTarget(picture);
      renderer.render(scene, camera);
      let source: THREE.WebGLRenderTarget = picture;
      const { autoClear } = renderer;
      renderer.autoClear = false;
      levels.forEach((level, i) => {
        down.image.value = source.texture;
        down.texel.value.set(1 / source.width, 1 / source.height);
        down.first.value = i ? 0 : 1;
        renderer.setRenderTarget(level);
        shrinking.render(renderer);
        source = level;
      });
      for (let i = LEVELS - 1; i > 0; i--) {
        up.image.value = levels[i].texture;
        up.texel.value.set(1 / levels[i].width, 1 / levels[i].height);
        renderer.setRenderTarget(levels[i - 1]);
        growing.render(renderer);
      }
      final.seed.value = grainSeed;
      renderer.setRenderTarget(null);
      developing.render(renderer);
      renderer.autoClear = autoClear;
    },
    dispose() {
      [picture, ...levels].forEach((target) => target.dispose());
      for (const quad of [shrinking, growing, developing]) {
        (quad.material as THREE.Material).dispose();
        quad.dispose();
      }
    },
  };
}
