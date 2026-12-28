import type { StaticImageData } from "next/image";
import { vinskal } from "./vinskal";
import { corp } from "./corp";
import { riduStation } from "./ridu-station";
import { thorDDD } from "./thorddd";
import { rrCustomHomes } from "./rr-custom-homes";
import { thockCo } from "./thock-co";
import { seoulwalk } from "./seoulwalk";
import { cyberworlds } from "./cyberworlds";
import { nightline90 } from "./nightline-90";
import { wirtDash } from "./wirt-dash";
import { kslop } from "./kslop";
import { fuhdev } from "./fuhdev";

export type Category = "Products" | "Apps & Tools" | "Web & Client" | "Experiments";

export type ProductScreen = {
  image: StaticImageData;
  /** The same picture set for a phone, where the wide one would be too small to read. */
  narrow?: StaticImageData;
  video?: string;
  alt: string;
};

/** What is behind the rooms' links on the project's stage at /work/: they are written in dark ink on `light`, and in white on `dark`. */
export type StageTone = "light" | "dark";

type ProjectDetails = {
  category: Category;
  stageTone: StageTone;
  title: string;
  lead?: string;
  demo?: "corp" | "wirt-dash" | "ridu-station";
  closing?: { heading: string; paragraphs: string[] };
  role: string;
  year: string;
  summary: string;
  links: { label: string; href: `https://${string}` | `/${string}` }[];
  specs: { scope: string };
  frames: (ProductScreen & { caption: string; heading: string; paragraphs: string[] })[];
  /** Pictures after the last words, with a caption and nothing else to say. The Console leaves them alone. */
  plates?: (ProductScreen & { caption: string })[];
};

export type PublishedProject = ProjectDetails & { draft?: false; hero: ProductScreen };
export type DraftProject = ProjectDetails & { draft: true; hero?: ProductScreen };
export type Project = PublishedProject | DraftProject;

const projects: Record<string, Project> = {
  vinskal,
  corp,
  "ridu-station": riduStation,
  thorddd: thorDDD,
  "rr-custom-homes": rrCustomHomes,
  "thock-co": thockCo,
  seoulwalk,
  cyberworlds,
  "nightline-90": nightline90,
  "wirt-dash": wirtDash,
  kslop,
  fuhdev,
};

export function includeProjectDrafts() {
  return process.env.NODE_ENV === "development" || process.env.SHOW_PROJECT_DRAFTS === "1";
}

export function listProjects() {
  return Object.entries(projects)
    .filter(([, project]) => !project.draft || includeProjectDrafts())
    .map(([slug, project]) => ({ slug, ...project }));
}

export function getProjectBySlug(slug: string) {
  return listProjects().find((project) => project.slug === slug);
}
