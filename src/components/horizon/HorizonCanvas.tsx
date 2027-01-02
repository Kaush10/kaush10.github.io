"use client";

import { type MotionValue, useTransform } from "motion/react";
import * as m from "motion/react-m";
import { useEffect, useRef, useState } from "react";
import { observeCanvasSize } from "@/components/observeCanvasSize";
import { LUT_ROWS, LUT_WIDTH, bakeLut, cssHorizon } from "./horizon-optics";
import { ECLIPSE, NARROWEST, frameWidth, limbSign, poseAt } from "./horizon-pose";
import { FRAGMENT_SHADER, VERTEX_SHADER } from "./horizon-shader";

const MAX_DPR = 2;

function buildProgram(gl: WebGLRenderingContext) {
  const program = gl.createProgram();
  if (!program) return null;
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX_SHADER], [gl.FRAGMENT_SHADER, FRAGMENT_SHADER]] as const) {
    const shader = gl.createShader(type);
    if (!shader) {
      gl.deleteProgram(program);
      return null;
    }
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    // Freed along with the program.
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (gl.getProgramParameter(program, gl.LINK_STATUS)) return program;
  gl.deleteProgram(program);
  return null;
}

/**
 * The horizon, drawn by one full-screen shader triangle. It reads the scroll
 * progress each frame rather than through React, so scrolling never
 * re-renders. The same light in CSS shows until the shader's first frame, and
 * while WebGL is unavailable or its context is lost.
 */
export function HorizonCanvas({ progress, reduceMotion }: { progress: MotionValue<number>; reduceMotion: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [live, setLive] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current!;
    let dispose: (() => void) | undefined;
    // Let CssLight and the heading paint first before synchronous WebGL context/shader compilation.
    const start = () => {
      const attrs: WebGLContextAttributes = {
        antialias: false,
        alpha: false,
        depth: false,
        stencil: false,
        powerPreference: "high-performance",
      };
      const gl = canvas.getContext("webgl2", attrs) ?? canvas.getContext("webgl", attrs);
      if (!gl || gl.isContextLost()) return setLive(false);
      const program = buildProgram(gl);
      if (!program) return setLive(false);
      const buffer = gl.createBuffer();
      const lut = gl.createTexture();
      const release = () => {
        gl.useProgram(null);
        gl.deleteBuffer(buffer);
        gl.deleteTexture(lut);
        gl.deleteProgram(program);
      };
      if (!buffer || !lut) {
        release();
        return setLive(false);
      }
      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const position = gl.getAttribLocation(program, "position");
      gl.enableVertexAttribArray(position);
      gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, lut);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, LUT_WIDTH, LUT_ROWS, 0, gl.RGBA, gl.UNSIGNED_BYTE, bakeLut());

      const loc = (name: string) => gl.getUniformLocation(program, name);
      const u = {
        resolution: loc("uResolution"),
        frameWidth: loc("uFrameWidth"),
        time: loc("uTime"),
        pointer: loc("uPointer"),
        limb: loc("uLimb"),
        rimY: loc("uRimY"),
        curvature: loc("uCurvature"),
        plumeCenter: loc("uPlumeCenter"),
        plumeEdge: loc("uPlumeEdge"),
        coreLoss: loc("uCoreLoss"),
        palette: loc("uPalette"),
      };
      gl.uniform1i(loc("uLut"), 0);
      gl.uniform1f(loc("uAlive"), reduceMotion ? 0 : 1);

      /** Seconds the light has been moving. It stops with the loop, so a hidden tab comes back to the frame it left. */
      let clock = 0;
      const draw = () => {
        const pose = poseAt(progress.get());
        gl.uniform1f(u.limb, limbSign(pose.limb));
        gl.uniform1f(u.rimY, pose.rimY);
        gl.uniform1f(u.curvature, pose.curvature);
        gl.uniform1f(u.plumeCenter, pose.plumeCenter);
        gl.uniform1f(u.plumeEdge, pose.plumeEdge);
        gl.uniform1f(u.coreLoss, pose.coreLoss);
        gl.uniform1f(u.palette, pose.palette);
        gl.uniform1f(u.time, clock);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      };

      // Resizing clears the canvas, so repaint in the same frame.
      const controller = new AbortController();
      const { signal } = controller;
      let ultrawide = false;
      observeCanvasSize(canvas, () => {
        const { clientWidth: w, clientHeight: h } = canvas;
        if (!w || !h || gl.isContextLost()) return;
        ultrawide = w / h > 21 / 9;
        const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.uniform2f(u.resolution, canvas.width, canvas.height);
        gl.uniform1f(u.frameWidth, frameWidth(w / h));
        draw();
        setLive(true);
      }, signal);

      let frame = 0;
      if (reduceMotion) {
        // No motion of its own: a frame only when the scroll moves.
        const unsubscribe = progress.on("change", draw);
        signal.addEventListener("abort", unsubscribe);
      } else {
        const pointer = { x: 0, y: 0, toX: 0, toY: 0 };
        let last = 0;
        let eclipsed = false;
        const loop = (now: number) => {
          clock += (now - last) / 1000;
          last = now;
          pointer.x += (pointer.toX - pointer.x) * 0.04;
          pointer.y += (pointer.toY - pointer.y) * 0.04;
          gl.uniform2f(u.pointer, pointer.x, pointer.y);
          // Nothing is lit during the eclipse, so one dark frame is enough and the loop sleeps until leaving eclipse.
          const p = progress.get();
          const wasEclipsed = eclipsed;
          eclipsed = p > ECLIPSE.start && p < ECLIPSE.end;
          if (!eclipsed || !wasEclipsed) draw();
          frame = eclipsed ? 0 : requestAnimationFrame(loop);
        };
        const run = () => {
          cancelAnimationFrame(frame);
          frame = 0;
          if (document.hidden) return;
          const p = progress.get();
          if (eclipsed && p > ECLIPSE.start && p < ECLIPSE.end) return;
          last = performance.now();
          frame = requestAnimationFrame(loop);
        };
        const unsubscribe = progress.on("change", (p) => {
          if (frame || document.hidden) return;
          if (p <= ECLIPSE.start || p >= ECLIPSE.end) run();
          // ECLIPSE guarantees full coverage only up to 21:9. Follow the last sliver into the corners.
          else if (ultrawide) draw();
        });
        signal.addEventListener("abort", unsubscribe);
        document.addEventListener("visibilitychange", run, { signal });
        window.addEventListener("pointermove", (e) => {
          pointer.toX = (e.clientX / window.innerWidth) * 2 - 1;
          pointer.toY = (e.clientY / window.innerHeight) * 2 - 1;
        }, { signal, passive: true });
        run();
      }
      dispose = () => {
        controller.abort();
        cancelAnimationFrame(frame);
        release();
      };
    };

    const boot = requestAnimationFrame(start);
    const stop = () => {
      cancelAnimationFrame(boot);
      dispose?.();
      dispose = undefined;
    };
    const lost = (event: Event) => {
      event.preventDefault();
      stop();
      setLive(false);
    };
    const restored = () => {
      // A motion change during loss may still have the first frame queued.
      cancelAnimationFrame(boot);
      start();
    };
    canvas.addEventListener("webglcontextlost", lost);
    canvas.addEventListener("webglcontextrestored", restored);
    return () => {
      canvas.removeEventListener("webglcontextlost", lost);
      canvas.removeEventListener("webglcontextrestored", restored);
      stop();
    };
  }, [progress, reduceMotion]);

  return (
    <>
      {!live && <CssLight progress={progress} />}
      <canvas ref={canvasRef} aria-hidden data-live={live} className="horizon-light block data-[live=false]:invisible" />
    </>
  );
}

const ONE_HEIGHT_ACROSS = `min(100lvh, ${(100 / NARROWEST).toFixed(3)}dvw)`;

function CssLight({ progress }: { progress: MotionValue<number> }) {
  const background = useTransform(progress, (p) => cssHorizon(poseAt(p), ONE_HEIGHT_ACROSS));
  return <m.div aria-hidden data-css-light style={{ background }} className="horizon-light" />;
}
