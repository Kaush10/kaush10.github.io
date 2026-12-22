import * as THREE from "three";
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js";

// Every material map is drawn on the GPU once at load, so the room ships no texture files.
// Each sheet tiles: noise wraps on its period, and geometry UVs are in metres.

const noise = /* glsl */ `
  varying vec2 vUv;
  float hash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * .1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
  float grid(vec2 uv, vec2 period) {
    vec2 p = uv * period, i = floor(p), f = fract(p);
    f = f*f*f*(f*(f*6.-15.)+10.);
    vec2 a = mod(i, period), b = mod(i + 1., period);
    return mix(mix(hash(a), hash(vec2(b.x,a.y)), f.x), mix(hash(vec2(a.x,b.y)), hash(b), f.x), f.y);
  }
  float fbm(vec2 uv, vec2 period) {
    float sum = 0., gain = .5;
    for (int i = 0; i < 5; i++) { sum += gain * grid(uv, period); period *= 2.; gain *= .5; }
    return sum / .96875;
  }
`;

// xyz: linear albedo. w: height, copied into the relief sheet.
const sheets = {
  timber: /* glsl */ `
    vec4 surface(vec2 uv) {
      float drift = fbm(uv, vec2(2., 3.)) - .5;
      float across = uv.y + drift * .16;
      float rings = .5 + .5*sin(6.2832 * (across*9. + 1.6*fbm(uv + 7.3, vec2(1., 4.))));
      rings = pow(rings, 2.2);
      float fibre = grid(uv, vec2(14., 520.)) * .6 + grid(uv + 3.1, vec2(30., 1100.)) * .4;
      float pore = smoothstep(.72, .9, grid(uv + 1.7, vec2(48., 620.))) * (.35 + .65*rings);
      vec3 pale = vec3(.62, .45, .29), dark = vec3(.40, .25, .135);
      vec3 c = mix(pale, dark, rings*.58 + (fibre-.5)*.34);
      c *= 1. + .16*drift;
      c *= 1. - .46*pore;
      return vec4(c, .62 + .22*(fibre-.5) - .55*pore - .08*rings);
    }`,
  plaster: /* glsl */ `
    vec4 surface(vec2 uv) {
      float cloud = fbm(uv, vec2(3.));
      float trowel = fbm(uv + .4*vec2(cloud, -cloud), vec2(7., 19.));
      float sand = grid(uv, vec2(700.));
      vec3 c = vec3(.735, .665, .565) * (.86 + .2*cloud + .1*trowel);
      c *= .985 + .03*sand;
      return vec4(c, .55*trowel + .3*cloud + .12*sand);
    }`,
  blast: /* glsl */ `
    vec4 surface(vec2 uv) {
      float grit = grid(uv, vec2(230.))*.6 + grid(uv + .37, vec2(480.))*.4;
      return vec4(vec3(.93 + .07*grit), grit);
    }`,
  paper: /* glsl */ `
    vec4 surface(vec2 uv) {
      float pulp = fbm(uv, vec2(18.));
      float fibre = smoothstep(.66, .92, grid(uv + .15*pulp, vec2(26., 210.)))
        + smoothstep(.7, .94, grid(uv.yx + .15*pulp, vec2(22., 180.)));
      float tooth = grid(uv, vec2(420.));
      return vec4(vec3(.9 + .07*pulp + .03*tooth) - fibre*vec3(.035,.045,.06), .5*pulp + .3*tooth + .2*fibre);
    }`,
  linen: /* glsl */ `
    vec4 surface(vec2 uv) {
      float n = 120.;
      vec2 warp = uv + .0016*vec2(grid(uv, vec2(9., 60.)), grid(uv + .5, vec2(60., 9.)));
      float weft = pow(abs(sin(warp.y*n*3.14159)), .7) * (.72 + .4*grid(uv, vec2(12., n)));
      float warpy = pow(abs(sin(warp.x*n*3.14159)), .7) * (.72 + .4*grid(uv, vec2(n, 12.)));
      float weave = mix(weft, warpy, step(.5, fract(floor(uv.x*n)*.5 + floor(uv.y*n)*.5)));
      return vec4(vec3(.62 + .38*weave), weave);
    }`,
};

export type Surfaces = ReturnType<typeof createSurfaces>;

export function createSurfaces(renderer: THREE.WebGLRenderer) {
  const targets: THREE.WebGLRenderTarget[] = [];
  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  /** `metres` is how much of the world one tile covers. */
  function sheet(name: keyof typeof sheets, size: number, [u, v]: [number, number]) {
    const draw = (output: string, colorSpace: THREE.ColorSpace) => {
      const target = new THREE.WebGLRenderTarget(size, size, {
        colorSpace,
        depthBuffer: false,
        generateMipmaps: true,
        minFilter: THREE.LinearMipmapLinearFilter,
        wrapS: THREE.RepeatWrapping,
        wrapT: THREE.RepeatWrapping,
        anisotropy,
      });
      target.texture.repeat.set(1 / u, 1 / v);
      const material = new THREE.ShaderMaterial({
        vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }",
        fragmentShader: `${noise}${sheets[name]}
          void main() { vec4 s = surface(vUv); gl_FragColor = ${output}; }`,
        toneMapped: false,
      });
      const quad = new FullScreenQuad(material);
      renderer.setRenderTarget(target);
      quad.render(renderer);
      renderer.setRenderTarget(null);
      quad.dispose();
      material.dispose();
      targets.push(target);
      return target.texture;
    };
    // Relief packs what MeshStandardMaterial samples: bump reads red, roughness reads green.
    return {
      map: draw("vec4(s.rgb, 1.)", THREE.SRGBColorSpace),
      relief: draw("vec4(s.w, clamp(1.12 - .34*s.w, 0., 1.), 0., 1.)", THREE.NoColorSpace),
    };
  }

  const timber = sheet("timber", 2048, [0.9, 0.42]);
  const plaster = sheet("plaster", 1024, [1.9, 1.9]);
  const blast = sheet("blast", 512, [0.05, 0.05]);
  const paper = sheet("paper", 1024, [0.16, 0.16]);
  const linen = sheet("linen", 1024, [0.13, 0.13]);

  function finish(
    { map, relief }: ReturnType<typeof sheet>,
    bumpScale: number,
    options: THREE.MeshPhysicalMaterialParameters,
  ) {
    return new THREE.MeshPhysicalMaterial({ map, bumpMap: relief, roughnessMap: relief, bumpScale, ...options });
  }

  return {
    // Architecture and furniture
    oak: finish(timber, 0.9, { color: "#fff1dc", roughness: 0.72 }),
    walnut: finish(timber, 0.8, { color: "#7d5238", roughness: 0.62 }),
    floor: finish(timber, 0.7, { color: "#a98563", roughness: 0.66 }),
    plaster: finish(plaster, 2.2, { roughness: 1 }),
    // Metals: bead-blasted, then anodised
    aluminium: finish(blast, 0.12, { color: "#d9d4cb", metalness: 0.92, roughness: 0.46 }),
    graphite: finish(blast, 0.12, { color: "#3b3a3a", metalness: 0.82, roughness: 0.5 }),
    brass: finish(blast, 0.08, { color: "#c69a55", metalness: 1, roughness: 0.34 }),
    steel: new THREE.MeshPhysicalMaterial({ color: "#d8d8d6", metalness: 1, roughness: 0.18 }),
    // Moulded parts. PBT caps are matte with a fine tooth.
    ivory: finish(blast, 0.16, { color: "#ece5d6", roughness: 0.74 }),
    charcoal: finish(blast, 0.16, { color: "#2b2a2b", roughness: 0.7 }),
    orange: finish(blast, 0.1, { color: "#e8702a", roughness: 0.52, clearcoat: 0.25, clearcoatRoughness: 0.4 }),
    rubber: finish(blast, 0.2, { color: "#171716", roughness: 0.92 }),
    paper: finish(paper, 0.35, { color: "#f6efe0", roughness: 0.95 }),
    linen: finish(linen, 0.6, { color: "#f1e4cb", roughness: 1 }),
    ceramic: finish(blast, 0.05, { color: "#55665e", roughness: 0.5, clearcoat: 0.6, clearcoatRoughness: 0.25 }),
    /** Front glass. Reflections only, so whatever is behind it stays crisp. */
    glass: new THREE.MeshPhysicalMaterial({
      color: "#000000",
      roughness: 0.06,
      transparent: true,
      opacity: 0.14,
      specularIntensity: 1,
      envMapIntensity: 1.5,
      depthWrite: false,
    }),
    sheets: { timber, plaster, blast, paper, linen },
    finish,
    dispose() {
      targets.forEach((target) => target.dispose());
    },
  };
}

let shift = 0;

/** Box-project UVs in metres with the grain along the longest side. Each part starts on fresh timber. */
export function metricUV(geometry: THREE.BufferGeometry) {
  geometry.computeBoundingBox();
  const size = geometry.boundingBox!.getSize(new THREE.Vector3()).toArray();
  const position = geometry.getAttribute("position");
  const normal = geometry.getAttribute("normal");
  const uv = new Float32Array(position.count * 2);
  shift = (shift + 0.3819) % 1;
  for (let i = 0; i < position.count; i++) {
    const n = [Math.abs(normal.getX(i)), Math.abs(normal.getY(i)), Math.abs(normal.getZ(i))];
    const p = [position.getX(i), position.getY(i), position.getZ(i)];
    const facing = n.indexOf(Math.max(...n));
    const [a, b] = [0, 1, 2].filter((axis) => axis !== facing).sort((x, y) => size[y] - size[x]);
    uv[i * 2] = p[a] + shift * 0.9;
    uv[i * 2 + 1] = p[b] + shift * 1.7;
  }
  geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  return geometry;
}

/**
 * A box with eased edges. The highlight along the edge is what makes a part read as machined.
 * three's RoundedBoxGeometry only rounds a unit cube correctly: smaller parts shrink and turn inside out.
 */
export function block(width: number, height: number, depth: number, radius = 0.003, segments = 3) {
  const edge = Math.min(radius, Math.min(width, height, depth) / 2 - 1e-5);
  const steps = segments * 2 + 1;
  const geometry = new THREE.BoxGeometry(1, 1, 1, steps, steps, steps).toNonIndexed();
  const core = new THREE.Vector3(width, height, depth).divideScalar(2).subScalar(edge);
  const position = geometry.getAttribute("position");
  const normal = geometry.getAttribute("normal");
  const corner = new THREE.Vector3();
  const facing = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    facing.fromBufferAttribute(position, i);
    corner.set(Math.sign(facing.x), Math.sign(facing.y), Math.sign(facing.z));
    facing.addScaledVector(corner, -0.5 / steps).normalize();
    corner.multiply(core).addScaledVector(facing, edge);
    position.setXYZ(i, corner.x, corner.y, corner.z);
    normal.setXYZ(i, facing.x, facing.y, facing.z);
  }
  return metricUV(geometry);
}

/** A canvas drawing as a texture, for legends, labels and printed sheets. */
export function drawn(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext("2d")!);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

export function mesh(geometry: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0) {
  const part = new THREE.Mesh(geometry, material);
  part.position.set(x, y, z);
  part.castShadow = part.receiveShadow = true;
  return part;
}
