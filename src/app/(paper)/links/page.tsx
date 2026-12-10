import type { Metadata } from "next";
import { PaperPage } from "@/components/paper/PaperPage";

export const metadata: Metadata = {
  title: "Links · Kaush Rajesh",
  description: "Where to find Kaush Rajesh, and the references he keeps.",
};

const LINKS = [
  { label: "LinkedIn", href: "https://www.linkedin.com/in/kaushrajesh", note: "work history" },
  { label: "GitHub", href: "https://github.com/Kaush10", note: "code" },
  { label: "Résumé", href: "/Kaushal_Rajesh_Resume.pdf", note: "PDF" },
];

export default function Links() {
  return (
    <PaperPage current="/links/" title="Collected links" subtitle="tools & visual references">
      <ul className="border-t border-rule">
        {LINKS.map((link) => (
          <li key={link.href} className="border-b border-rule">
            <a
              href={link.href}
              target={link.href.startsWith("http") ? "_blank" : undefined}
              rel={link.href.startsWith("http") ? "noreferrer" : undefined}
              className="group flex items-baseline justify-between gap-6 py-4 text-[15px]"
            >
              <span className="transition-transform duration-300 group-hover:translate-x-1">
                {link.label}
              </span>
              <span className="text-[13px] text-ink-soft">{link.note} ↗</span>
            </a>
          </li>
        ))}
      </ul>
      <p className="mt-6 text-[13px] leading-relaxed text-ink-soft">
        A shelf of tools and visual references is being collected. It fills in
        here over time.
      </p>
    </PaperPage>
  );
}
