import type { Metadata } from "next";
import { listProjects } from "@/content/projects";
import { PaperPage } from "@/components/paper/PaperPage";

export const metadata: Metadata = {
  title: "Links · Kaush Rajesh",
  description: "Where to find Kaush Rajesh: projects, demos, profiles and résumé.",
};

const LINKS = [
  { label: "LinkedIn", href: "https://www.linkedin.com/in/kaushrajesh", note: "work history" },
  { label: "GitHub", href: "https://github.com/Kaush10", note: "code" },
  { label: "Steam", href: "https://steamcommunity.com/id/kaushreverse/", note: "backlog" },
  { label: "Résumé", href: "/Kaushal_Rajesh_Resume.pdf", note: "PDF" },
];

export default function Links() {
  return (
    <PaperPage current="/links/" title="Links" subtitle="products, profiles & résumé">
      <div className="grid gap-12 lg:grid-cols-[1.4fr_1fr] lg:gap-24">
        <section>
          <h2 className="mb-4 font-mono text-xs">01 / Projects</h2>
          <ul className="paper-links">
            {listProjects().map(({ title, slug, links, demo }, index) => {
              const action = demo === "corp" ? { href: "/projects/corp/demo/", label: "Live demo" }
                : demo === "thorddd" ? { href: "/projects/thorddd/#demo", label: "Try the dock" }
                : links[0];
              return (
                <li key={slug} className="paper-rule flex items-center justify-between gap-3" style={{ animationDelay: `${index * 45}ms` }}>
                  <a href={`/projects/${slug}/`} className="paper-arrow py-4 text-[15px]">{title}</a>
                  {action && <a href={action.href} className="py-4 text-right text-[13px] text-[#555550]">
                    {action.label} <span aria-hidden>{action.href.startsWith("/") ? "→" : "↗"}</span>
                  </a>}
                </li>
              );
            })}
          </ul>
        </section>
        <section>
          <h2 className="mb-4 font-mono text-xs">02 / Profiles & résumé</h2>
          <ul className="paper-links">
            {LINKS.map((link, index) => (
              <li key={link.href} className="paper-rule" style={{ animationDelay: `${index * 40}ms` }}>
                <a
                  href={link.href}
                  target={link.href.startsWith("http") ? "_blank" : undefined}
                  rel={link.href.startsWith("http") ? "noreferrer" : undefined}
                  className="flex items-baseline justify-between gap-6 py-4 text-[15px]"
                >
                  <span className="paper-arrow">
                    {link.label}
                  </span>
                  <span className="text-[13px] text-[#555550]">{link.note} <span aria-hidden className="inline-block">↗</span></span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </PaperPage>
  );
}
