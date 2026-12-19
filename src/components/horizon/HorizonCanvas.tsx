"use client";

import type { MotionValue } from "motion/react";
import { type RefObject, useEffect, useRef } from "react";
import { LUT_ROWS, LUT_WIDTH, bakeLut } from "./horizon-optics";
import { bellScale, frameWidth, limbSign, poseAt } from "./horizon-pose";
import { FRAGMENT_SHADER, type ShaderTuning, VERTEX_SHADER } from "./horizon-shader";

const MAX_DPR = 2;

function compileShader(gl: WebGLRenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
  gl.deleteShader(shader);
  return null;
}

/**
 * The horizon, drawn by one full-screen shader triangle. It reads the scroll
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

    const attrs: WebGLContextAttributes = {
      antialias: false,
      alpha: false,
      depth: false,
      stencil: false,
      powerPreference: "high-performance",
    };
    const gl = canvas.getContext("webgl2", attrs) ?? canvas.getContext("webgl", attrs);
    if (!gl) {
      canvas.style.visibility = "hidden";
      return;
    }

    const vertexShader = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
    const fragmentShader = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
    const program = vertexShader && fragmentShader ? gl.createProgram() : null;
    if (!vertexShader || !fragmentShader || !program) {
      if (vertexShader) gl.deleteShader(vertexShader);
      if (fragmentShader) gl.deleteShader(fragmentShader);
      canvas.style.visibility = "hidden";
      return;
    }
    gl.attachShader(program, vertexShader);
    gl.attachShader(program, fragmentShader);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program);
      gl.deleteShader(vertexShader);
      gl.deleteShader(fragmentShader);
      canvas.style.visibility = "hidden";
      return;
    }
    gl.useProgram(program);

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const position = gl.getAttribLocation(program, "position");
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

    const lut = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, lut);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, LUT_WIDTH, LUT_ROWS, 0, gl.RGBA, gl.UNSIGNED_BYTE, bakeLut());

    const loc = (name: string) => gl.getUniformLocation(program, name);
    const u = {
      uResolution: loc("uResolution"),
      uTime: loc("uTime"),
      uPointer: loc("uPointer"),
      uLimb: loc("uLimb"),
      uRimY: loc("uRimY"),
      uCurvature: loc("uCurvature"),
      uPlumeCenter: loc("uPlumeCenter"),
      uPlumeEdge: loc("uPlumeEdge"),
      uCoreLoss: loc("uCoreLoss"),
      uPalette: loc("uPalette"),
      uFrameWidth: loc("uFrameWidth"),
      uBellScale: loc("uBellScale"),
      uCrown: loc("uCrown"),
      uPlume: loc("uPlume"),
      uPinch: loc("uPinch"),
      uRim: loc("uRim"),
      uWarmth: loc("uWarmth"),
      uRose: loc("uRose"),
      uBreath: loc("uBreath"),
      uGrain: loc("uGrain"),
    };
    gl.uniform1i(loc("uLut"), 0);
    gl.uniform2f(u.uPointer, 0, 0);

    const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    const resize = () => {
      const { clientWidth: w, clientHeight: h } = canvas;
      if (!w || !h) return;
      const bw = Math.floor(w * dpr);
      const bh = Math.floor(h * dpr);
      if (canvas.width !== bw || canvas.height !== bh) {
        canvas.width = bw;
        canvas.height = bh;
      }
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
      gl.uniform2f(u.uResolution, gl.drawingBufferWidth, gl.drawingBufferHeight);
      gl.uniform1f(u.uFrameWidth, frameWidth(w / h));
    };

    let pointerX = 0;
    let pointerY = 0;
    let targetX = 0;
    let targetY = 0;
    const onPointer = (e: PointerEvent) => {
      targetX = (e.clientX / window.innerWidth) * 2 - 1;
      targetY = (e.clientY / window.innerHeight) * 2 - 1;
    };

    const draw = (time: number) => {
      const pose = poseAt(progress.get());
      const tune = tuning.current;
      gl.uniform1f(u.uLimb, limbSign(pose.limb));
      gl.uniform1f(u.uRimY, pose.rimY);
      gl.uniform1f(u.uCurvature, pose.curvature);
      gl.uniform1f(u.uPlumeCenter, pose.plumeCenter);
      gl.uniform1f(u.uPlumeEdge, pose.plumeEdge);
      gl.uniform1f(u.uCoreLoss, pose.coreLoss);
      gl.uniform1f(u.uPalette, pose.palette);
      gl.uniform1f(u.uPlume, tune.plume);
      gl.uniform1f(u.uPinch, tune.pinch);
      gl.uniform1f(u.uCrown, tune.crown);
      gl.uniform1f(u.uBellScale, bellScale(tune.crown));
      gl.uniform1f(u.uRim, tune.rim);
      gl.uniform1f(u.uWarmth, tune.warmth);
      gl.uniform1f(u.uRose, tune.rose);
      gl.uniform1f(u.uBreath, reduceMotion ? 0 : tune.breath);
      gl.uniform1f(u.uGrain, tune.grain);
      gl.uniform1f(u.uTime, time);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    let frame = 0;
    const loop = (now: number) => {
      pointerX += (targetX - pointerX) * 0.04;
      pointerY += (targetY - pointerY) * 0.04;
      gl.uniform2f(u.uPointer, pointerX, pointerY);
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
      gl.deleteBuffer(buffer);
      gl.deleteTexture(lut);
      gl.deleteProgram(program);
      gl.deleteShader(vertexShader);
      gl.deleteShader(fragmentShader);
    };
  }, [progress, tuning, reduceMotion]);

  return <canvas ref={canvasRef} aria-hidden className="absolute inset-0 block h-full w-full" />;
}
