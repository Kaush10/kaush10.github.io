import { World } from "@/components/world/World";
import { listProjects } from "@/content/projects";

export const metadata = { title: "Courtyard · Kaush Rajesh" };

export default function WorldPage() {
  return <World projects={listProjects().map(({ slug, title, year }) => ({ slug, title, year }))} />;
}
