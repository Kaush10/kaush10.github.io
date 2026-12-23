import * as THREE from "three";
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js";

const DIRECTIONS = 96;
const DEPTH = 1024;

export type Receiver = {
  material: THREE.MeshStandardMaterial;
  /** Corner of the plane, and its two edges, in world space. */
  origin: THREE.Vector3;
  u: THREE.Vector3;
  v: THREE.Vector3;
  size: number;
};

/** Give a mesh the second UV set that `bakeOcclusion` writes to. */
export function occlusionUV(mesh: THREE.Mesh, { origin, u, v }: Receiver) {
  mesh.updateMatrixWorld();
  const position = mesh.geometry.getAttribute("position");
  const uv = new Float32Array(position.count * 2);
  const point = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld).sub(origin);
    uv[i * 2] = point.dot(u) / u.lengthSq();
    uv[i * 2 + 1] = point.dot(v) / v.lengthSq();
  }
  mesh.geometry.setAttribute("uv1", new THREE.BufferAttribute(uv, 2));
}

/**
 * Soft contact shadows for the room's planes. Look at the room from many directions across the sky,
 * and average how often each texel of a plane is hidden. It runs once, so it costs nothing per frame.
 */
export function bakeOcclusion(renderer: THREE.WebGLRenderer, scene: THREE.Scene, receivers: Receiver[]) {
  const depth = new THREE.WebGLRenderTarget(DEPTH, DEPTH, {
    depthTexture: new THREE.DepthTexture(DEPTH, DEPTH, THREE.UnsignedIntType),
  });
  const targets = receivers.map(({ size, u, v }) => {
    const target = new THREE.WebGLRenderTarget(size, Math.round((size * v.length()) / u.length()), {
      type: THREE.HalfFloatType,
      depthBuffer: false,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
      anisotropy: 4,
    });
    target.texture.channel = 1;
    return target;
  });
  const reach = 2.4;
  const eye = new THREE.OrthographicCamera(-reach, reach, reach, -reach, 0.1, 10);
  const silhouette = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, colorWrite: false });
  const gather = new THREE.ShaderMaterial({
    uniforms: {
      depthMap: { value: depth.depthTexture },
      toEye: { value: new THREE.Matrix4() },
      origin: { value: new THREE.Vector3() },
      u: { value: new THREE.Vector3() },
      v: { value: new THREE.Vector3() },
      normal: { value: new THREE.Vector3() },
      weight: { value: 0 },
    },
    vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }",
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform sampler2D depthMap;
      uniform mat4 toEye;
      uniform vec3 origin, u, v, normal;
      uniform float weight;
      void main() {
        vec4 p = toEye * vec4(origin + u*vUv.x + v*vUv.y + normal*.006, 1.);
        vec3 s = p.xyz*.5 + .5;
        float open = 0.;
        for (int x = 0; x < 2; x++) for (int y = 0; y < 2; y++)
          open += step(s.z, texture2D(depthMap, s.xy + (vec2(x, y) - .5)/${DEPTH}.).r);
        gl_FragColor = vec4(vec3(open*.25*weight), 1.);
      }`,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
    depthTest: false,
    toneMapped: false,
  });
  const quad = new FullScreenQuad(gather);
  const uniforms = gather.uniforms;
  const normals = receivers.map(({ u, v }) => u.clone().cross(v).normalize());
  const direction = new THREE.Vector3();
  const directions = Array.from({ length: DIRECTIONS }, (_, i) => {
    // Fibonacci points on the half of the sphere that is open: above the floor, in front of the wall.
    const y = 1 - (i + 0.5) / DIRECTIONS;
    const angle = i * 2.399963;
    const ring = Math.sqrt(1 - y * y);
    return new THREE.Vector3(Math.cos(angle) * ring, y, Math.abs(Math.sin(angle)) * ring);
  });
  const totals = normals.map((n) => directions.reduce((sum, d) => sum + Math.max(0, d.dot(n)), 0));

  // Glass, light and dust do not block the sky. Anything that moves would leave its shade behind.
  const hidden: THREE.Object3D[] = [];
  scene.traverse((object) => {
    if (object.visible && (object.userData.moves || (object instanceof THREE.Mesh && !object.castShadow))) {
      object.visible = false;
      hidden.push(object);
    }
  });
  const autoClear = renderer.autoClear;
  const background = scene.background;
  scene.background = null;
  targets.forEach((target) => {
    renderer.setRenderTarget(target);
    renderer.clear();
  });
  const shadows = renderer.shadowMap.enabled;
  renderer.shadowMap.enabled = false;
  for (const sky of directions) {
    direction.copy(sky);
    eye.position.copy(direction).multiplyScalar(5);
    eye.lookAt(0, 0, 0);
    eye.updateMatrixWorld();
    scene.overrideMaterial = silhouette;
    renderer.autoClear = true;
    renderer.setRenderTarget(depth);
    renderer.render(scene, eye);
    scene.overrideMaterial = null;
    renderer.autoClear = false;
    uniforms.toEye.value.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse);
    receivers.forEach((receiver, i) => {
      const facing = Math.max(0, normals[i].dot(sky));
      if (!facing) return;
      uniforms.weight.value = facing / totals[i];
      uniforms.normal.value = normals[i];
      uniforms.origin.value = receiver.origin;
      uniforms.u.value = receiver.u;
      uniforms.v.value = receiver.v;
      renderer.setRenderTarget(targets[i]);
      quad.render(renderer);
    });
  }
  renderer.setRenderTarget(null);
  renderer.autoClear = autoClear;
  renderer.shadowMap.enabled = shadows;
  scene.background = background;
  hidden.forEach((object) => (object.visible = true));
  receivers.forEach(({ material }, i) => {
    material.aoMap = targets[i].texture;
    material.needsUpdate = true;
  });
  depth.depthTexture?.dispose();
  depth.dispose();
  silhouette.dispose();
  gather.dispose();
  quad.dispose();
  return () => targets.forEach((target) => target.dispose());
}
