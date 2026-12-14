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
    </PaperPage>
  );
}
