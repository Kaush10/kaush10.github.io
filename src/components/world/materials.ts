import * as THREE from "three";
import type { Light } from "./lighting";
import { columns } from "./lighting";

/** Written by assets/blender/build.py. */
const PEAK = 4;
const STOPS = 12;
const TINT = 4;
/** Baked sky light on an open, level surface. Less of it means a corner, where reflections fade too. */
const OPEN = 0.1;

/** Seen to shine. Each takes its colour from the light of the moment, or from its own tint. */
const SHINE = { led: null, tape: "tape", bulb: "bulb", shade: "bulb", lightbox: "lightbox", keyglow: "keyglow" } as const;

const unpack = /* glsl */ `
uniform mat3 lightA;
uniform mat3 lightB;
vec3 unpack(vec3 code) {
  return (exp2((code - 1.0) * ${STOPS.toFixed(1)}) - ${(2 ** -STOPS).toFixed(8)}) * ${PEAK.toFixed(1)};
}
`;

export type Baked = "corners" | "sheet";
export type Zone = "desk" | "music" | "games";

/**
 * Every material in the room, by the name the models give it. There are no lamps: a material reads how
 * much of each source reaches it and mixes that with the colours of the moment. Reflections come from a
 * picture of the room taken in each zone, and the desk adds a mirror image of what stands on it.
 */
export function createMaterials(maps: { a: THREE.Texture; b: THREE.Texture }) {
  const shared = {
    lightA: { value: new THREE.Matrix3() },
    lightB: { value: new THREE.Matrix3() },
    sheetA: { value: maps.a },
    sheetB: { value: maps.b },
    mirror: { value: null as THREE.Texture | null },
    mirrorView: { value: new THREE.Matrix4() },
    /** Height of the surface that mirrors, and how strongly. */
    mirrorPlane: { value: new THREE.Vector2() },
    time: { value: 0 },
    /** A pulse that runs through the lights of the case, in seconds since it began. */
    pulse: { value: 10 },
  };
  const sources = new Map<string, THREE.MeshStandardMaterial>();
  const made = new Map<string, THREE.Material>();
  const shine = Object.fromEntries(Object.keys(SHINE).map((name) => [name, new THREE.Color(1, 1, 1)])) as Record<keyof typeof SHINE, THREE.Color>;
  /** Stands in until there is a picture or a reflection, so that no shader has to be built a second time for it. */
  const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  blank.needsUpdate = true;
  const seen: Partial<Record<Zone, THREE.Texture>> = {};
  const reflective: Record<Zone, THREE.MeshStandardMaterial[]> = { desk: [], music: [], games: [] };

  /** The first file that uses a texture carries it. Later files only name the material. */
  function learn(material: THREE.MeshStandardMaterial) {
    const known = sources.get(material.name);
    if (!known || (!known.map && material.map)) sources.set(material.name, material);
  }

  function bake(material: THREE.MeshStandardMaterial, baked: Baked, zone: Zone, mirrors: boolean, print = false) {
    material.envMap = seen[zone] ?? null;
    reflective[zone].push(material);
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, shared);
      const sheet = baked === "sheet";
      const io = `varying vec3 vWhere;\n${sheet ? "varying vec2 vSheet;" : "varying vec4 vBaked;"}\n`;
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", `#include <common>\n${io}${sheet ? "attribute vec2 uv1;" : `attribute vec3 color_1;\nattribute vec3 color_2;\n${unpack}`}`)
        .replace(
          "#include <project_vertex>",
          `#include <project_vertex>
          vec4 where = vec4(transformed, 1.0);
          #ifdef USE_BATCHING
            where = batchingMatrix * where;
          #endif
          vWhere = (modelMatrix * where).xyz;
          ${sheet ? "vSheet = uv1;" : "vec3 codeB = unpack(color_2);\nvBaked = vec4(lightA * unpack(color_1) + lightB * codeB, codeB.z);"}`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          `#include <common>\n${io}${sheet ? `uniform sampler2D sheetA;\nuniform sampler2D sheetB;\n${unpack}` : ""}
          ${mirrors ? "uniform sampler2D mirror;\nuniform mat4 mirrorView;\nuniform vec2 mirrorPlane;" : ""}`,
        )
        .replace(
          "#include <lights_fragment_maps>",
          `${sheet
            ? "vec3 sheetB_ = unpack(texture2D(sheetB, vSheet).rgb);\nvec4 baked = vec4(lightA * unpack(texture2D(sheetA, vSheet).rgb) + lightB * sheetB_, sheetB_.z);"
            : "vec4 baked = vBaked;"}
          // The bake knows the smooth surface only. Bumps catch a little more from above and lose it below.
          vec3 up = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz;
          vec3 bump = geometryNormal - nonPerturbedNormal;
          baked.rgb *= clamp(1.0 + 1.5 * dot(bump, normalize(up + geometryViewDir * 0.4)), 0.3, 2.0);
          ${print
            ? `// Artwork keeps its own colours: the light on it is evened out, and half as warm as in the room.
          float level = dot(baked.rgb, vec3(0.3, 0.5, 0.2));
          baked.rgb = 0.34 + mix(baked.rgb, vec3(level), 0.5) / (1.4 + 1.6 * level);`
            : ""}
          float open = clamp(baked.a / ${OPEN.toFixed(3)}, 0.12, 1.0);
          #if defined(USE_ENVMAP) && defined(ENVMAP_TYPE_CUBE_UV)
            radiance += getIBLRadiance(geometryViewDir, geometryNormal, material.roughness) * open;
          #endif
          iblIrradiance += max(baked.rgb, 0.0) * PI;
          ${mirrors
            ? `if (mirrorPlane.y > 0.0 && abs(vWhere.y - mirrorPlane.x) < 0.02) {
              vec4 seen = mirrorView * vec4(vWhere, 1.0);
              vec2 at = seen.xy / seen.w + (inverseTransformDirection(geometryNormal, viewMatrix).xz) * 0.035;
              vec3 image = textureLod(mirror, at, 2.2).rgb * 0.5 + textureLod(mirror, at, 3.4).rgb * 0.5;
              radiance = mix(radiance, image * 1.6, mirrorPlane.y);
            }`
            : ""}`,
        );
    };
    material.customProgramCacheKey = () => `${baked}${mirrors}${print}`;
  }

  /** The finished material for a surface. Zones differ only in what they reflect. */
  function surface(name: string, baked: Baked, zone: Zone, batched = false) {
    const key = [name, baked, zone, batched].join();
    const known = made.get(key);
    if (known) return known;
    const source = sources.get(name);
    if (!source) throw new Error(`The studio has no material called ${name}`);
    let material: THREE.Material;
    if (name in SHINE) {
      material = glowing(name as keyof typeof SHINE);
    } else if (name === "pump") {
      material = new THREE.MeshBasicMaterial({ map: source.emissiveMap, color: new THREE.Color().setScalar(1.7) });
    } else {
      const { color, map, roughness, roughnessMap, metalness, normalMap, opacity, transparent } = source;
      const clear = transparent || opacity < 1;
      const standard = new THREE.MeshStandardMaterial({
        color: color.clone().multiplyScalar(TINT), map, roughness, roughnessMap, metalness, normalMap,
        vertexColors: true, transparent: clear, opacity, depthWrite: !clear, envMapIntensity: clear ? 2.2 : 1,
      });
      if (normalMap) standard.normalScale.setScalar(name === "desk" ? 0.35 : 0.7);
      for (const texture of [map, roughnessMap, normalMap]) if (texture) texture.anisotropy = 8;
      bake(standard, baked, zone, name === "desk" || name === "satin");
      material = standard;
    }
    material.name = name;
    made.set(key, material);
    return material;
  }

  /** Lights: flat colour, brighter than white, so that the picture blooms round them. */
  function glowing(name: keyof typeof SHINE) {
    const material = new THREE.MeshBasicMaterial({ color: shine[name], vertexColors: true });
    // `color` is copied by the constructor and has to stay linked.
    material.color = shine[name];
    if (name === "led") {
      material.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, { time: shared.time, pulse: shared.pulse });
        shader.vertexShader = shader.vertexShader
          .replace("#include <common>", "#include <common>\nvarying vec3 vWhere;")
          .replace("#include <project_vertex>", "#include <project_vertex>\nvWhere = (modelMatrix * vec4(transformed, 1.0)).xyz;");
        shader.fragmentShader = shader.fragmentShader
          .replace("#include <common>", "#include <common>\nvarying vec3 vWhere;\nuniform float time;\nuniform float pulse;")
          .replace(
            "#include <color_fragment>",
            `#include <color_fragment>
            // Colour drifts along the strips, and a press sends one bright wave up through them.
            float drift = sin(vWhere.y * 26.0 + vWhere.x * 9.0 - time * 0.9);
            diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.grb, 0.16 + 0.16 * drift);
            diffuseColor.rgb *= 1.0 + 3.0 * exp(-pow((vWhere.y - pulse * 0.75 + 0.1) * 14.0, 2.0));`,
          );
      };
    }
    return material;
  }

  return {
    learn,
    surface,
    shared,
    shine,
    /** Lit like the room, but with a picture of its own: a cover, a sleeve, a label. `gain` lifts one that stands in shade. */
    printed(zone: Zone, gain = 1) {
      const material = new THREE.MeshStandardMaterial({ map: blank, roughness: 0.42 });
      bake(material, "corners", zone, false, true);
      material.color.setScalar(0.92 * gain);
      made.set(`printed ${made.size}`, material);
      return material;
    },
    reflect(zone: Zone, texture: THREE.Texture) {
      seen[zone] = texture;
      for (const material of reflective[zone]) material.envMap = texture;
    },
    light(light: Light) {
      columns(shared.lightA.value, light.underglow, light.lamp, light.games);
      columns(shared.lightB.value, light.magenta, light.cyan, light.sky);
      shine.led.setScalar(TINT * 2.6);
      for (const [name, source] of Object.entries(SHINE)) if (source) shine[name as keyof typeof SHINE].copy(light[source]).multiplyScalar(TINT);
    },
    dispose() {
      const textures = new Set<THREE.Texture>([maps.a, maps.b, blank]);
      for (const material of [...sources.values(), ...made.values()]) {
        for (const value of Object.values(material)) if (value instanceof THREE.Texture) textures.add(value);
        material.dispose();
      }
      textures.forEach((texture) => texture.dispose());
    },
  };
}
export type Materials = ReturnType<typeof createMaterials>;
