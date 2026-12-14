import type { StaticImageData } from "next/image";
import { vinskal } from "./vinskal";

export type ProductScreen = {
  image: StaticImageData;
  alt: string;
};

export type Project = {
  title: string;
  role: string;
  year: string;
  summary: string;
  links: { label: string; href: `https://${string}` }[];
  specs: { scope: string };
  hero: ProductScreen;
  frames: (ProductScreen & { caption: string })[];
};

export const projects: Record<string, Project> = { vinskal };
