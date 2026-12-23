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
  const entries = listProjects().map(({ slug, title, summary, category, year, hero, draft }) => ({
    slug, title, summary, category, year, hero, draft,
  }));

  return (
    <PaperFrame current="/projects/">
      <main className="pt-[clamp(60px,6vh,120px)] pb-16">
        <h1 className="paper-title font-serif text-[clamp(4rem,8vw,9rem)] leading-[0.95] tracking-[-0.045em] max-md:text-[min(23vw,7rem)]">
          <span>Projects</span>
        </h1>
        <ProjectIndex entries={entries} />
      </main>
    </PaperFrame>
  );
}
