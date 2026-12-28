import { Studio } from "@/components/admin/Studio";
import { listProjects } from "@/content/projects";

export default function AdminPage() {
  return <Studio projects={listProjects().map(({ slug }) => slug)} />;
}
