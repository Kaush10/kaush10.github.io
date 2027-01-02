import { useState } from "react";
import type { StageTone } from "@/content/projects";
import { devices, ProjectStage } from "./ProjectStage";
import "./device-stage.css";

/** The device from the project's stage, across the page with its film running. A game has none: its own pictures fill the page. */
export function DeviceStage({ slug, title, stageTone }: { slug: string; title: string; stageTone: StageTone }) {
  const [playing, setPlaying] = useState(true);
  const device = devices[slug];
  if (!device) return null;
  return (
    <div className="device-stage" data-stage-tone={stageTone}>
      <ProjectStage slug={slug} title={title} active={playing} first sizes="(min-width: 1160px) 1100px, 94vw" />
      {("across" in device || device.film) && (
        <button type="button" aria-label={`${playing ? "Pause" : "Play"} the film on the screen`} onClick={() => setPlaying(!playing)}>
          {playing ? "Pause" : "Play"}
        </button>
      )}
    </div>
  );
}
