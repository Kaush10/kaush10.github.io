import type { ComponentType } from "react";
import { vinskal } from "./vinskal";

export type Project = {
  title: string;
  role: string;
  year: string;
  summary: string;
  links: { label: string; href: `https://${string}` }[];
  Story: ComponentType;
};

export const projects: Record<string, Project> = { vinskal };
