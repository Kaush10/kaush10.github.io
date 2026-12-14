"use client";

import { type RefObject, useState } from "react";
import { DEFAULT_TUNING, type ShaderTuning } from "./horizon-shader";

const CONTROLS: { key: keyof ShaderTuning; label: string; min: number; max: number; step: number }[] = [
  { key: "plume", label: "plume thickness", min: 0.5, max: 1.6, step: 0.01 },
  { key: "pinch", label: "edge pinch", min: 0, max: 2, step: 0.01 },
  { key: "crown", label: "bell crown", min: 2, max: 4, step: 0.01 },
  { key: "rim", label: "rim cyan", min: 0, max: 2, step: 0.01 },
  { key: "warmth", label: "warmth", min: -1, max: 1, step: 0.01 },
  { key: "rose", label: "rose haze", min: 0, max: 2, step: 0.01 },
  { key: "breath", label: "breath", min: 0, max: 3, step: 0.01 },
  { key: "grain", label: "grain", min: 0, max: 2, step: 0.01 },
];

/** Dev-only sliders for the shader, shown with `?tune=1`. Writes straight into the canvas's tuning ref. */
export function ShaderTuner({ targetRef }: { targetRef: RefObject<ShaderTuning> }) {
  const [values, setValues] = useState<ShaderTuning>(DEFAULT_TUNING);
  const [copied, setCopied] = useState(false);

  const set = (key: keyof ShaderTuning, value: number) => {
    const next = { ...values, [key]: value };
    targetRef.current = next;
    setValues(next);
    setCopied(false);
  };

  const copy = async () => {
    await navigator.clipboard.writeText(JSON.stringify(values, null, 2));
    setCopied(true);
  };

  return (
    <div data-tuner className="fixed right-3 bottom-3 z-50 w-60 rounded-lg border border-white/10 bg-[#141413]/90 p-3 font-mono text-[10px] text-[#f0efe9] shadow-xl backdrop-blur">
      <p className="mb-2 tracking-[0.2em] uppercase opacity-60">shader tuner</p>
      {CONTROLS.map(({ key, label, min, max, step }) => (
        <label key={key} className="mb-1.5 block">
          <span className="flex justify-between opacity-80">
            <span>{label}</span>
            <span>{values[key].toFixed(2)}</span>
          </span>
          <input
            type="range"
            min={min}
            max={max}
            step={step}
            value={values[key]}
            onChange={(e) => set(key, Number(e.target.value))}
            className="w-full accent-[#f7b675]"
          />
        </label>
      ))}
      <div className="mt-2 flex gap-2">
        <button type="button" onClick={copy} className="flex-1 rounded bg-white/10 py-1.5 hover:bg-white/20">
          {copied ? "copied" : "copy preset"}
        </button>
        <button
          type="button"
          onClick={() => {
            targetRef.current = DEFAULT_TUNING;
            setValues(DEFAULT_TUNING);
          }}
          className="rounded bg-white/10 px-2 py-1.5 hover:bg-white/20"
        >
          reset
        </button>
      </div>
    </div>
  );
}
