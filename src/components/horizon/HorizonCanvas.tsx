"use client";

import type { MotionValue } from "motion/react";
import { type RefObject, useEffect, useRef } from "react";
import {
  ClampToEdgeWrapping,
  DataTexture,
  LinearFilter,
  Mesh,
  OrthographicCamera,
  PlaneGeometry,
  RGBAFormat,
  Scene,
  ShaderMaterial,
  UnsignedByteType,
  Vector2,
  WebGLRenderer,
} from "three";
import { LUT_ROWS, LUT_WIDTH, bakeLut } from "./horizon-optics";
import { bellScale, frameWidth, limbSign, poseAt } from "./horizon-pose";
import { FRAGMENT_SHADER, type ShaderTuning, VERTEX_SHADER } from "./horizon-shader";

const MAX_DPR = 2;

/**
 * The horizon, drawn by one full-screen shader quad. It reads the scroll
 * progress and the tuning each frame rather than through React, so scrolling
 * never re-renders. If WebGL is unavailable or the context is lost, the canvas
 * hides and the CSS fallback behind it shows through.
 */
export function HorizonCanvas({
  progress,
  tuning,
  reduceMotion,
}: {
  progress: MotionValue<number>;
  tuning: RefObject<ShaderTuning>;
  reduceMotion: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let renderer: WebGLRenderer;
    try {
      renderer = new WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: "high-performance" });
    } catch {
      canvas.style.visibility = "hidden";
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, MAX_DPR));

    const lut = new DataTexture(bakeLut(), LUT_WIDTH, LUT_ROWS, RGBAFormat, UnsignedByteType);
    lut.magFilter = LinearFilter;
    lut.minFilter = LinearFilter;
    lut.wrapS = ClampToEdgeWrapping;
    lut.wrapT = ClampToEdgeWrapping;
    lut.generateMipmaps = false;
    lut.needsUpdate = true;

    const uniforms = {
      uResolution: { value: new Vector2(1, 1) },
      uTime: { value: 0 },
      uPointer: { value: new Vector2(0, 0) },
      uLimb: { value: 1 },
      uRimY: { value: 0 },
      uCurvature: { value: 0 },
      uPlumeCenter: { value: 0 },
      uPlumeEdge: { value: 0 },
      uCoreLoss: { value: 0 },
      uPalette: { value: 0 },
      uFrameWidth: { value: 1 },
      uBellScale: { value: 1 },
      uCrown: { value: 2 },
      uPlume: { value: 1 },
      uPinch: { value: 1 },
      uRim: { value: 1 },
      uWarmth: { value: 0 },
      uRose: { value: 1 },
      uBreath: { value: 1 },
      uGrain: { value: 0 },
      uLut: { value: lut },
    };

    const scene = new Scene();
    const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const geometry = new PlaneGeometry(2, 2);
    const material = new ShaderMaterial({
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      uniforms,
      depthTest: false,
      depthWrite: false,
    });
    scene.add(new Mesh(geometry, material));

    const resize = () => {
      const { clientWidth: w, clientHeight: h } = canvas;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      renderer.getDrawingBufferSize(uniforms.uResolution.value);
      uniforms.uFrameWidth.value = frameWidth(w / h);
    };

    const pointerTarget = new Vector2(0, 0);
    const onPointer = (e: PointerEvent) => {
      pointerTarget.set((e.clientX / window.innerWidth) * 2 - 1, (e.clientY / window.innerHeight) * 2 - 1);
    };

    const draw = (time: number) => {
      const pose = poseAt(progress.get());
      const tune = tuning.current;
      uniforms.uLimb.value = limbSign(pose.limb);
      uniforms.uRimY.value = pose.rimY;
      uniforms.uCurvature.value = pose.curvature;
      uniforms.uPlumeCenter.value = pose.plumeCenter;
      uniforms.uPlumeEdge.value = pose.plumeEdge;
      uniforms.uCoreLoss.value = pose.coreLoss;
      uniforms.uPalette.value = pose.palette;
      uniforms.uPlume.value = tune.plume;
      uniforms.uPinch.value = tune.pinch;
      uniforms.uCrown.value = tune.crown;
      uniforms.uBellScale.value = bellScale(tune.crown);
      uniforms.uRim.value = tune.rim;
      uniforms.uWarmth.value = tune.warmth;
      uniforms.uRose.value = tune.rose;
      uniforms.uBreath.value = reduceMotion ? 0 : tune.breath;
      uniforms.uGrain.value = tune.grain;
      uniforms.uTime.value = time;
      renderer.render(scene, camera);
    };

    let frame = 0;
    const loop = (now: number) => {
      uniforms.uPointer.value.lerp(pointerTarget, 0.04);
      draw(now / 1000);
      frame = requestAnimationFrame(loop);
    };

    const observer = new ResizeObserver(() => {
      resize();
      if (reduceMotion) draw(0);
    });
    observer.observe(canvas);
    resize();

    // Reduced motion: no breathing, no parallax, and a frame only when the
    // scroll or size changes.
    let unsubscribe = () => {};
    if (reduceMotion) {
      draw(0);
      unsubscribe = progress.on("change", () => draw(0));
    } else {
      window.addEventListener("pointermove", onPointer, { passive: true });
      frame = requestAnimationFrame(loop);
    }

    const onLost = (e: Event) => {
      e.preventDefault();
      cancelAnimationFrame(frame);
      canvas.style.visibility = "hidden";
    };
    canvas.addEventListener("webglcontextlost", onLost);

    return () => {
      cancelAnimationFrame(frame);
      unsubscribe();
      observer.disconnect();
      window.removeEventListener("pointermove", onPointer);
      canvas.removeEventListener("webglcontextlost", onLost);
      geometry.dispose();
      material.dispose();
      lut.dispose();
      // No forceContextLoss: a remount (StrictMode, fast refresh) reuses this
      // canvas, and getContext would hand back the lost context.
      renderer.dispose();
    };
  }, [progress, tuning, reduceMotion]);

  return <canvas ref={canvasRef} aria-hidden className="absolute inset-0 block h-full w-full" />;
}
