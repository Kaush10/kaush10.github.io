import { PasskeyLockGate } from "@/components/auth/PasskeyLockGate";
import type { Metadata } from "next";
import { PaperFrame } from "@/components/paper/PaperPage";

export const metadata: Metadata = {
  title: "Links · Kaush Rajesh",
  description: "Work, profiles, and resume for Kaush Rajesh.",
};

const profiles = [
  { label: "LinkedIn", href: "https://www.linkedin.com/in/kaushrajesh", note: "work history" },
  { label: "GitHub", href: "https://github.com/Kaush10", note: "code" },
  { label: "X", href: "https://x.com/kaushreverse", note: "@kaushreverse" },
  { label: "Resume", href: "/Kaushal_Rajesh_Resume.pdf", note: "PDF" },
  { label: "Steam", href: "https://steamcommunity.com/id/kaushreverse/", note: "backlog" },
];

const heading = "mb-2.5 font-serif text-[27px] leading-none tracking-tight lg:mb-4 lg:text-[35px]";
const sectionNumber = "mr-3.5 font-mono text-xs tracking-normal text-[#555550]";
const row = "paper-rule flex items-center gap-3 font-medium tracking-[-0.015em] lg:text-lg";
const detail = "text-right text-[13px] font-normal tracking-normal text-[#555550] lg:text-sm";
const primary = "flex-1 py-3 focus-visible:outline-2 focus-visible:outline-offset-2 lg:py-4";

export default function Links() {
  return <PasskeyLockGate route="links"><LinksContent /></PasskeyLockGate>;
}

function LinksContent() {
  return (
    <PaperFrame current="/links/">
      <main className="pt-9 pb-4 lg:pt-[9vh] lg:pb-16">
        <h1 className="paper-title font-serif text-[clamp(3.625rem,7vw,5.5rem)] leading-none tracking-tight">
          <span>Links</span>
        </h1>
        <div className="mt-9 grid gap-7 lg:mt-[8vh] lg:grid-cols-[1.4fr_1fr] lg:gap-[9vw]">
          <section>
            <h2 className={heading}><span className={sectionNumber}>01</span>Work</h2>
            <ul className="paper-links">
              <li className={row}>
                <a href="/work/" className={`${primary} flex items-center justify-between`}>
                  <span className="paper-arrow">All projects</span>
                  <span className={detail}>case studies <span aria-hidden>→</span></span>
                </a>
              </li>
            </ul>
          </section>
          <section>
            <h2 className={heading}><span className={sectionNumber}>02</span>Profiles &amp; resume</h2>
            <ul className="paper-links">
              {profiles.map(({ href, label, note }, index) => {
                const external = href.startsWith("https://");
                return (
                  <li key={href} className={row} style={{ animationDelay: `${index * 40}ms` }}>
                    <a
                      href={href}
                      target={external ? "_blank" : undefined}
                      rel={external ? "noreferrer" : undefined}
                      className={`${primary} flex items-center justify-between`}
                    >
                      <span className="paper-arrow">{label}</span>
                      <span className={detail}>{note} <span aria-hidden>{external ? "↗" : "→"}</span></span>
                    </a>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
      </main>
    </PaperFrame>
  );
}
