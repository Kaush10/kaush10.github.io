import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { sleeve } from "../music";
import { block, drawn, mesh, metricUV } from "../surfaces";
import { ease, type Artifact, type Kit } from "./kit";

export type Deck = Artifact & {
  /** Put this image on the sleeve and the record label. */
  artwork(url: string): void;
  /** Lower the arm and run the platter, or lift it and let the platter coast. */
  spin(on: boolean): void;
};

const TAU = Math.PI * 2;

// Heights, from the desk up. Nothing in the stack shares a plane with its neighbour.
const PLATE = 0.065;
const MAT = 0.0872;
const RECORD = 0.0878;
const GROOVES = RECORD + 0.0016;
const AXIS = GROOVES + 0.019;

const SPINDLE = { x: -0.055, z: 0 };
const PIVOT = { x: 0.135, z: -0.1 };
/** Pivot to stylus. It overshoots the spindle by 15 mm, so the cartridge stays within 2 degrees of the groove. */
const ARM = 0.23;
const OFFSET = 0.375;
const REACH = Math.hypot(SPINDLE.x - PIVOT.x, SPINDLE.z - PIVOT.z);
/** Arm yaw that puts the stylus this far from the spindle. */
const yawAt = (radius: number) =>
  Math.atan2(SPINDLE.x - PIVOT.x, SPINDLE.z - PIVOT.z) +
  Math.acos((REACH ** 2 + ARM ** 2 - radius ** 2) / (2 * REACH * ARM));
const LEAD_IN = yawAt(0.1455);
const INNER = yawAt(0.0605);
const REST = -0.07;
const LIFT = 0.01;
/** A side lasts about twenty minutes. */
const CREEP = (LEAD_IN - INNER) / 1200;
const FULL_SPEED = (100 / 3 / 60) * TAU;
/** Tilt of the warped record: under half a millimetre at the edge. */
const WARP = 0.0028;

const JACKET = 0.315;
const ART = 0.313;

const smooth = (t: number) => t * t * (3 - 2 * t);
const solid = (geometry: THREE.BufferGeometry) => metricUV(geometry.toNonIndexed());

/** A turned part. Every corner of the profile stays crisp. */
function turned(profile: [radius: number, y: number][], segments = 96) {
  const points = profile.flatMap(([x, y], i) => {
    const point = new THREE.Vector2(x, y);
    return i > 0 && i < profile.length - 1 ? [point, point] : [point];
  });
  return solid(new THREE.LatheGeometry(points, segments));
}

const rod = (radius: number, length: number, segments = 24) =>
  solid(new THREE.CylinderGeometry(radius, radius, length, segments));

function tube(points: [number, number, number][], radius: number, segments: number) {
  const path = new THREE.CatmullRomCurve3(points.map((point) => new THREE.Vector3(...point)));
  return solid(new THREE.TubeGeometry(path, segments, radius, 14));
}

/** The arm in its own frame: pivot at the origin, stylus at z = ARM. */
function tonearm() {
  const shell = (geometry: THREE.BufferGeometry) => geometry.rotateY(-OFFSET).translate(0, 0, ARM);
  const steel = mergeGeometries([
    tube(
      [
        [0, 0, 0.004],
        [0, 0, 0.03],
        [0.0005, 0, 0.056],
        [0.0095, 0, 0.094],
        [0.0235, 0, 0.13],
        [0.0286, 0, 0.158],
        [0.0183, 0, 0.1835],
      ],
      0.0048,
      64,
    ),
    rod(0.0085, 0.032, 32).rotateX(Math.PI / 2),
    rod(0.0042, 0.0284).rotateZ(Math.PI / 2),
    rod(0.0036, 0.046).rotateX(Math.PI / 2).translate(0, 0, -0.035),
    // Dial ring on the counterweight
    rod(0.0142, 0.0035, 48).rotateX(Math.PI / 2).translate(0, 0, -0.0295),
    // Bayonet collar, headshell and finger lift
    shell(rod(0.0058, 0.012, 32).rotateX(Math.PI / 2).translate(0, 0, -0.05)),
    shell(block(0.0165, 0.003, 0.05, 0.0012, 2).translate(0, 0, -0.019)),
    shell(tube([[0.007, 0, -0.004], [0.013, 0.0005, -0.002], [0.019, 0.003, 0.002], [0.023, 0.0075, 0.004]], 0.0011, 12)),
    // Cantilever, ending on the groove
    shell(solid(new THREE.CylinderGeometry(0.0007, 0.0003, 0.0068, 8)).rotateX(-0.72).translate(0, -0.0163, -0.0023)),
  ]);
  const graphite = mergeGeometries([
    turned([[0, -0.0145], [0.0155, -0.0145], [0.0168, -0.0132], [0.0168, 0.0112], [0.0155, 0.0125], [0, 0.0125]], 64)
      .rotateX(Math.PI / 2)
      .translate(0, 0, -0.044),
    shell(block(0.0145, 0.0125, 0.018, 0.0012, 2).translate(0, -0.0077, -0.012)),
  ]);
  return { steel, graphite };
}

/** Radial tangents, so the highlight fans out across the grooves instead of spotting. */
function grooveTangents(geometry: THREE.BufferGeometry) {
  const position = geometry.getAttribute("position");
  const normal = geometry.getAttribute("normal");
  const tangent = new Float32Array(position.count * 4);
  const along = new THREE.Vector3();
  const out = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    const angle = Math.atan2(position.getZ(i), position.getX(i));
    along.set(-Math.sin(angle), 0, Math.cos(angle));
    out.fromBufferAttribute(normal, i).cross(along).normalize();
    tangent.set([out.x, out.y, out.z, 1], i * 4);
  }
  geometry.setAttribute("tangent", new THREE.BufferAttribute(tangent, 4));
  return geometry;
}

function vinyl() {
  const material = new THREE.MeshPhysicalMaterial({ color: "#0a0909", roughness: 0.3, anisotropy: 0.72 });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying float vRadius;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvRadius = length(position.xz) * 1000.;");
    // Radii are in millimetres. Every ripple fades out before it gets finer than two pixels.
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        /* glsl */ `#include <common>
        varying float vRadius;
        float ripple(float mm, float width, float cycles) {
          return sin(mm * cycles * PI2) * (1. - smoothstep(.2, .5, width * cycles));
        }`,
      )
      .replace(
        "#include <roughnessmap_fragment>",
        /* glsl */ `#include <roughnessmap_fragment>
        float px = max(fwidth(vRadius), .001);
        // 1 where music is cut. 0 on the lip, in the dead wax and between tracks.
        float cut = smoothstep(59., 59.4 + px, vRadius) * (1. - smoothstep(145.6 - px, 146., vRadius));
        float gaps[5] = float[5](72.5, 86., 101.5, 113., 130.);
        float tone = 0.;
        for (int i = 0; i < 5; i++) {
          float gap = clamp((.6 + .5*px - abs(vRadius - gaps[i])) / px, 0., 1.) * min(1., 1.2 / px);
          cut *= 1. - gap;
          tone += step(gaps[i], vRadius) * (mod(float(i), 2.) * 2. - 1.);
        }
        float loud = ripple(vRadius, px, .31) * .6 + ripple(vRadius + 5., px, .113) * .5 + ripple(vRadius, px, .47) * .4;
        roughnessFactor = mix(.14, .3 + .035*tone + .045*loud, cut);`,
      )
      .replace(
        "#include <normal_fragment_maps>",
        /* glsl */ `#include <normal_fragment_maps>
        normal = normalize(normal + tbn[0] * cut * (ripple(vRadius, px, .7) * .03 + ripple(vRadius, px, 2.1) * .05 + loud * .012));`,
      )
      .replace(
        "#include <lights_physical_fragment>",
        /* glsl */ `#include <lights_physical_fragment>
        material.anisotropy *= cut;
        material.alphaT = mix(pow2(material.roughness), 1., pow2(material.anisotropy));`,
      );
  };
  return material;
}

/** Printed card: rubbed through to the board at the edges and corners, with a faint ring from the record inside. */
function wear(material: THREE.MeshPhysicalMaterial) {
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        /* glsl */ `#include <common>
        float fleck(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f*f*(3. - 2.*f);
          return mix(mix(rand(i), rand(i + vec2(1., 0.)), f.x), mix(rand(i + vec2(0., 1.)), rand(i + 1.), f.x), f.y);
        }`,
      )
      .replace(
        "#include <map_fragment>",
        /* glsl */ `#include <map_fragment>
        vec2 mm = vMapUv * ${(ART * 1000).toFixed(1)};
        vec2 inset = min(vMapUv, 1. - vMapUv) * ${(ART * 1000).toFixed(1)};
        float grain = fleck(mm * .35) * .6 + fleck(mm * 1.7) * .4;
        float rub = 1. - smoothstep(0., .25 + 2.4*grain*grain, min(inset.x, inset.y));
        rub = max(rub, 1. - smoothstep(2., 3. + 7.*grain, length(inset)));
        float ring = length(mm - ${(ART * 500).toFixed(1)}) - 150.;
        float press = exp(-ring*ring * .3) * .1 * grain;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.72, .66, .55), max(rub * .8, press));`,
      );
  };
  return material;
}

/** Stretch 0..1 UVs to metres of sleeve, so one texture serves the art, the label and the paper tooth. */
function artUV(geometry: THREE.BufferGeometry) {
  const uv = geometry.getAttribute("uv");
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * ART, uv.getY(i) * ART);
  return geometry;
}

function dress(texture: THREE.Texture) {
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.repeat.setScalar(1 / ART);
  return texture;
}

const speeds = () =>
  drawn(320, 192, (ctx) => {
    ctx.fillStyle = ctx.strokeStyle = "#e9e1d0";
    ctx.lineWidth = 3;
    ctx.font = "500 44px Helvetica, Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("33", 76, 62);
    ctx.fillText("45", 244, 62);
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(160 + side * 62, 76);
      ctx.lineTo(160 + side * 47, 95);
      ctx.stroke();
    }
  });

export function turntable({ surfaces: s, refresh, toggleDeck }: Kit): Deck {
  const object = new THREE.Group();

  // Plinth
  const feet: THREE.BufferGeometry[] = [];
  const collars: THREE.BufferGeometry[] = [];
  for (const x of [-0.185, 0.185]) {
    for (const z of [-0.133, 0.133]) {
      feet.push(turned([[0, 0], [0.021, 0], [0.022, 0.001], [0.022, 0.0075], [0, 0.0075]], 40).translate(x, 0, z));
      collars.push(turned([[0, 0.006], [0.0235, 0.006], [0.0245, 0.007], [0.0245, 0.017], [0, 0.017]], 48).translate(x, 0, z));
    }
  }
  object.add(mesh(block(0.45, 0.046, 0.35, 0.006), s.walnut, 0, 0.039, 0));

  const knob = { x: 0.19, z: 0.14 };
  const button = { x: -0.185, z: 0.137 };
  // The clip holds the resting tube 95 mm from the pivot, square to its bend.
  const clip = new THREE.Vector3(0.0099, 0, 0.095).applyAxisAngle(new THREE.Vector3(0, 1, 0), REST);
  clip.x += PIVOT.x;
  clip.z += PIVOT.z;
  const cradle = 1.9;
  object.add(
    mesh(
      mergeGeometries([
        ...collars,
        block(0.436, 0.004, 0.336, 0.0012).translate(0, PLATE - 0.002, 0),
        rod(0.1545, 0.0094, 128).translate(SPINDLE.x, 0.0777, SPINDLE.z),
        turned([[0, PLATE - 0.001], [0.0262, PLATE - 0.001], [0.0262, 0.0715], [0.025, 0.0727], [0.0125, 0.0727], [0.0125, 0.0928], [0, 0.0928]], 64)
          .translate(PIVOT.x, 0, PIVOT.z),
        rod(0.0032, 0.0365).translate(clip.x, PLATE + 0.0172, clip.z),
        solid(new THREE.TorusGeometry(0.0064, 0.0015, 10, 20, cradle))
          .rotateZ(-Math.PI / 2 - cradle / 2)
          .rotateY(REST + 0.37)
          .translate(clip.x, AXIS, clip.z),
      ]),
      s.graphite,
    ),
    mesh(
      mergeGeometries([
        ...feet,
        turned([[0, 0.084], [0.1535, 0.084], [0.1535, MAT - 0.0006], [0.1529, MAT], [0, MAT]], 128).translate(SPINDLE.x, 0, SPINDLE.z),
      ]),
      s.rubber,
    ),
    mesh(
      mergeGeometries([
        turned(
          [[0, 0.068], [0.1537, 0.068], [0.1555, 0.0698], [0.1555, 0.0735], [0.1537, 0.0735], [0.1537, 0.0819], [0.1555, 0.0819], [0.1555, 0.0835], [0.1545, 0.0845], [0, 0.0845]],
          160,
        ).translate(SPINDLE.x, 0, SPINDLE.z),
        turned([[0, PLATE - 0.001], [0.0155, PLATE - 0.001], [0.0155, 0.0692], [0.0145, 0.0702], [0, 0.0702]], 64).translate(button.x, 0, button.z),
        turned([[0, PLATE - 0.001], [0.0112, PLATE - 0.001], [0.0112, 0.0752], [0.0102, 0.0762], [0, 0.0762]], 48).translate(knob.x, 0, knob.z),
      ]),
      s.aluminium,
    ),
    mesh(
      mergeGeometries([
        turned([[0, MAT - 0.002], [0.0035, MAT - 0.002], [0.0035, 0.0995], [0.0026, 0.1015], [0, 0.1022]], 32).translate(SPINDLE.x, 0, SPINDLE.z),
        turned([[0, PLATE - 0.001], [0.0182, PLATE - 0.001], [0.0182, 0.0662], [0.0174, 0.067], [0, 0.067]], 64).translate(button.x, 0, button.z),
        // Pointer on the speed knob, set to 33
        block(0.0016, 0.0009, 0.0085, 0.0003, 1).translate(0, 0.0764, -0.0055).rotateY(0.72).translate(knob.x, 0, knob.z),
        // Cueing lever
        rod(0.0052, 0.004).translate(0.187, PLATE + 0.0015, -0.055),
        rod(0.0016, 0.026, 12).rotateX(0.9).translate(0.187, PLATE + 0.01, -0.0465),
      ]),
      s.brass,
    ),
  );
  const legend = new THREE.Mesh(
    new THREE.PlaneGeometry(0.05, 0.03).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ map: speeds(), transparent: true, depthWrite: false, roughness: 0.7 }),
  );
  legend.position.set(knob.x, PLATE + 0.0004, knob.z - 0.015);
  object.add(legend);

  // Everything that turns
  const rotor = new THREE.Group();
  rotor.position.set(SPINDLE.x, 0, SPINDLE.z);
  const count = 108;
  // At 33 1/3 rpm the dots move one pitch in a sixtieth of a second, so they stand still at speed.
  const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.0013, 6, 4), s.steel, count * 2);
  const pose = new THREE.Object3D();
  for (let i = 0; i < count * 2; i++) {
    const row = i % 2;
    const angle = (i / (count * 2)) * TAU;
    pose.position.set(Math.sin(angle) * 0.1546, row ? 0.0797 : 0.0757, Math.cos(angle) * 0.1546);
    pose.updateMatrix();
    dots.setMatrixAt(i, pose.matrix);
  }
  const record = new THREE.Group();
  record.position.y = RECORD;
  record.rotation.x = WARP;
  const pressing = new THREE.LatheGeometry(
    [[0, 0], [0.15, 0], [0.1508, 0.0004], [0.151, 0.001], [0.1508, 0.0017], [0.15, 0.002], [0.149, 0.002], [0.1468, 0.0016], [0.0525, 0.0016], [0.0512, 0.0019], [0.0506, 0.0016], [0, 0.0016]]
      .map(([x, y]) => new THREE.Vector2(x, y)),
    160,
  );
  const label = new THREE.Mesh(
    artUV(new THREE.RingGeometry(0.0037, 0.05, 96).rotateX(-Math.PI / 2)),
    new THREE.MeshStandardMaterial({ roughness: 0.82 }),
  );
  label.position.y = 0.002;
  label.receiveShadow = true;
  record.add(mesh(grooveTangents(pressing), vinyl()), label);
  rotor.add(dots, record);
  object.add(rotor);

  // Arm: the yoke turns, the tube tips inside it
  const swing = new THREE.Group();
  swing.position.set(PIVOT.x, AXIS, PIVOT.z);
  const tip = new THREE.Group();
  const { steel, graphite } = tonearm();
  tip.add(mesh(steel, s.steel), mesh(graphite, s.graphite));
  const cheek = (side: number) => block(0.0045, 0.0262, 0.0135, 0.0015, 2).translate(side * 0.0164, -0.0005, 0);
  swing.add(
    mesh(
      mergeGeometries([
        rod(0.0186, 0.003, 48).translate(0, 0.0943 - AXIS, 0),
        cheek(-1),
        cheek(1),
        rod(0.0026, 0.0385).rotateZ(Math.PI / 2),
      ]),
      s.brass,
    ),
    tip,
  );
  object.add(swing);

  // Sleeve, square to the wall and leaning on it. The deck itself stands at an angle, which this undoes.
  const jacket = new THREE.Group();
  jacket.rotation.set(-0.2, -0.1, 0, "YXZ");
  jacket.position.set(-0.069, 0, -0.3738);
  const face = new THREE.Mesh(
    artUV(new THREE.PlaneGeometry(ART, ART)),
    wear(
      new THREE.MeshPhysicalMaterial({
        roughness: 0.62,
        bumpMap: s.sheets.paper.relief,
        bumpScale: 0.25,
      }),
    ),
  );
  face.position.set(0, JACKET / 2, 0.0039);
  face.receiveShadow = true;
  jacket.add(mesh(block(JACKET, JACKET, 0.0035, 0.0012), s.paper, 0, JACKET / 2, 0.00175), face);
  object.add(jacket);

  const loader = new THREE.TextureLoader().setCrossOrigin("anonymous");
  const art = dress(loader.load(sleeve, refresh));
  face.material.map = label.material.map = art;
  let latest = sleeve;
  let disposed = false;
  function show(texture: THREE.Texture) {
    const previous = label.material.map;
    face.material.map = label.material.map = texture;
    if (previous !== art && previous !== texture) previous?.dispose();
  }

  let playing = false;
  let speed = 0;
  let angle = 0;
  let groove = LEAD_IN;
  let yaw = REST;
  let yawSpeed = 0;
  /** 0 is down, on the record or in the clip. */
  let lift = 0;
  const shadow = { yaw, lift };

  return {
    object,
    press: toggleDeck,
    artwork(url) {
      if (disposed || url === latest) return;
      latest = url;
      show(art);
      if (url === sleeve) return;
      loader.load(
        url,
        (texture) => {
          if (disposed || url !== latest) {
            texture.dispose();
            return;
          }
          show(dress(texture));
          refresh();
        },
        undefined,
        () => {
          if (url === latest) latest = sleeve;
        },
      );
    },
    spin(on) {
      if (on && !playing) groove = LEAD_IN;
      playing = on;
    },
    tick({ dt }) {
      const goal = playing ? groove : REST;
      if (dt === Infinity) {
        yaw = goal;
        yawSpeed = speed = lift = 0;
      } else {
        // The motor pulls up to speed. Coasting, drag and bearing friction stop it in two and a half seconds.
        speed = playing ? ease(speed, FULL_SPEED, 3.4, dt) : Math.max(0, speed - (0.6 + 0.6 * speed) * dt);
        angle = (angle + speed * dt) % TAU;
        const home = Math.abs(yaw - goal) < 0.004;
        lift = home ? Math.max(0, lift - dt / 0.8) : Math.min(1, lift + dt / 0.4);
        if (home || lift === 1) {
          const rate = 4.4;
          const decay = Math.exp(-rate * dt);
          const gap = yaw - goal;
          const lean = yawSpeed + rate * gap;
          yaw = goal + (gap + lean * dt) * decay;
          yawSpeed = (yawSpeed - rate * lean * dt) * decay;
        }
        if (playing && home && lift === 0) groove = Math.max(INNER, groove - CREEP * dt);
      }
      rotor.rotation.y = -angle;

      const x = PIVOT.x + Math.sin(yaw) * ARM - SPINDLE.x;
      const z = PIVOT.z + Math.cos(yaw) * ARM - SPINDLE.z;
      const raised = smooth(lift);
      const ride = yaw < LEAD_IN + 0.02 ? WARP * (x * Math.sin(angle) - z * Math.cos(angle)) : 0;
      swing.rotation.y = yaw;
      tip.rotation.x = -(raised * LIFT + (1 - raised) * ride) / ARM;

      if (Math.abs(yaw - shadow.yaw) < 0.002 && Math.abs(lift - shadow.lift) < 0.05) return false;
      Object.assign(shadow, { yaw, lift });
      return true;
    },
    dispose() {
      disposed = true;
      art.dispose();
    },
  };
}
