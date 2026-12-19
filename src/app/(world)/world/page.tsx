import type { Metadata } from "next";
import { World } from "@/components/world/World";
import { listProjects } from "@/content/projects";

export const metadata: Metadata = {
  title: "Courtyard · Kaush Rajesh",
  description: "Interactive 3D courtyard studio with Kaush Rajesh's turntable, game shelf and work desk.",
};

export default function WorldPage() {
  return <World projects={listProjects().map(({ slug, title, year }) => ({ slug, title, year }))} />;
}
