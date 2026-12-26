import { PasskeyLockGate } from "@/components/auth/PasskeyLockGate";
import type { Metadata } from "next";
import { PaperFrame } from "@/components/paper/PaperPage";
import { ProjectIndex } from "@/components/paper/ProjectIndex";
import { listProjects } from "@/content/projects";

export const metadata: Metadata = {
  title: "Projects · Kaush Rajesh",
  description: "Products designed and built by Kaush Rajesh.",
};

export default function Projects() {
  return <PasskeyLockGate route="projects"><ProjectsContent /></PasskeyLockGate>;
}

function ProjectsContent() {
  const entries = listProjects().map(({ slug, title, summary, category, year, draft, stageTone }) => ({
    slug, title, summary, category, year, draft, stageTone,
  }));

  return (
    <PaperFrame current="/projects/">
      <main className="projects">
        <ProjectIndex entries={entries} />
      </main>
    </PaperFrame>
  );
}
