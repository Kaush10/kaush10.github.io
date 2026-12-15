import type { Metadata } from "next";
import { PaperPage } from "@/components/paper/PaperPage";

export const metadata: Metadata = {
  title: "Links · Kaush Rajesh",
  description: "Where to find Kaush Rajesh: Vinskal, profiles and résumé.",
};

const LINKS = [
  { label: "Vinskal", href: "https://vinskal.com", note: "vinskal.com" },
  { label: "Vinskal Demo", href: "https://vinskal.com/#/demo", note: "interactive workspace" },
  { label: "LinkedIn", href: "https://www.linkedin.com/in/kaushrajesh", note: "work history" },
  { label: "GitHub", href: "https://github.com/Kaush10", note: "code" },
  { label: "Steam", href: "https://steamcommunity.com/id/kaushreverse/", note: "backlog" },
  { label: "Résumé", href: "/Kaushal_Rajesh_Resume.pdf", note: "PDF" },
];

export default function Links() {
  return (
    <PaperPage current="/links/" title="Links" subtitle="products, profiles & résumé">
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
    </PaperPage>
  );
}
