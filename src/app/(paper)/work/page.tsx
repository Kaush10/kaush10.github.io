import { PasskeyLockGate } from "@/components/auth/PasskeyLockGate";
import type { Metadata } from "next";
import { PaperFrame } from "@/components/paper/PaperPage";
import { ProjectIndex } from "@/components/paper/ProjectIndex";
import { listProjects } from "@/content/projects";
import { publicPage } from "@/lib/site-auth";
import "./work.css";

export const metadata: Metadata = {
  title: "Work · Kaush Rajesh",
  description: "Products designed and built by Kaush Rajesh.",
  alternates: { canonical: publicPage("projects") },
};

export default function Work() {
  return <PasskeyLockGate route="projects" title="Work"><WorkContent /></PasskeyLockGate>;
}

function WorkContent() {
  const entries = listProjects().map(({ slug, title, summary, category, year, role, specs, draft, stageTone }) => ({
    slug, title, summary, category, year, role, scope: specs.scope, draft, stageTone,
  }));

  return (
    <PaperFrame>
      <main className="projects">
        <ProjectIndex entries={entries} />
      </main>
    </PaperFrame>
  );
}
