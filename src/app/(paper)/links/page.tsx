import { Arrow } from "@/components/Arrow";
import { PasskeyLockGate } from "@/components/auth/PasskeyLockGate";
import type { Metadata } from "next";
import { PaperFrame } from "@/components/paper/PaperPage";
import { GITHUB_PATH, LINKEDIN_PATH, STEAM_PATH } from "@/components/room/glyphs";
import { profiles } from "@/content/person";
import { publicPage } from "@/lib/site-auth";
import "./links.css";

export const metadata: Metadata = {
  title: "Links · Kaush Rajesh",
  description: "Career and public links for Kaush Rajesh.",
  alternates: { canonical: publicPage("links") },
};

/** Each link's mark, on a 24px square. */
const marks = {
  LinkedIn: LINKEDIN_PATH,
  Resume: "M5 0h9v6.5A1.5 1.5 0 0 0 15.5 8H21v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V2a2 2 0 0 1 2-2ZM16 .4 20.6 6H16ZM7 12.2h10V14H7ZM7 16.8h10v1.8H7Z",
  GitHub: GITHUB_PATH,
  X: "M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932ZM17.61 20.644h2.039L6.486 3.24H4.298Z",
  Instagram: "M7.0301.084c-1.2768.0602-2.1487.264-2.911.5634-.7888.3075-1.4575.72-2.1228 1.3877-.6652.6677-1.075 1.3368-1.3802 2.127-.2954.7638-.4956 1.6365-.552 2.914-.0564 1.2775-.0689 1.6882-.0626 4.947.0062 3.2586.0206 3.6671.0825 4.9473.061 1.2765.264 2.1482.5635 2.9107.308.7889.72 1.4573 1.388 2.1228.6679.6655 1.3365 1.0743 2.1285 1.38.7632.295 1.6361.4961 2.9134.552 1.2773.056 1.6884.069 4.9462.0627 3.2578-.0062 3.668-.0207 4.9478-.0814 1.28-.0607 2.147-.2652 2.9098-.5633.7889-.3086 1.4578-.72 2.1228-1.3881.665-.6682 1.0745-1.3378 1.3795-2.1284.2957-.7632.4966-1.636.552-2.9124.056-1.2809.0692-1.6898.063-4.948-.0063-3.2583-.021-3.6668-.0817-4.9465-.0607-1.2797-.264-2.1487-.5633-2.9117-.3084-.7889-.72-1.4568-1.3876-2.1228C21.2982 1.33 20.628.9208 19.8378.6165 19.074.321 18.2017.1197 16.9244.0645 15.6471.0093 15.236-.005 11.977.0014 8.718.0076 8.31.0215 7.0301.0839m.1402 21.6932c-1.17-.0509-1.8053-.2453-2.2287-.408-.5606-.216-.96-.4771-1.3819-.895-.422-.4178-.6811-.8186-.9-1.378-.1644-.4234-.3624-1.058-.4171-2.228-.0595-1.2645-.072-1.6442-.079-4.848-.007-3.2037.0053-3.583.0607-4.848.05-1.169.2456-1.805.408-2.2282.216-.5613.4762-.96.895-1.3816.4188-.4217.8184-.6814 1.3783-.9003.423-.1651 1.0575-.3614 2.227-.4171 1.2655-.06 1.6447-.072 4.848-.079 3.2033-.007 3.5835.005 4.8495.0608 1.169.0508 1.8053.2445 2.228.408.5608.216.96.4754 1.3816.895.4217.4194.6816.8176.9005 1.3787.1653.4217.3617 1.056.4169 2.2263.0602 1.2655.0739 1.645.0796 4.848.0058 3.203-.0055 3.5834-.061 4.848-.051 1.17-.245 1.8055-.408 2.2294-.216.5604-.4763.96-.8954 1.3814-.419.4215-.8181.6811-1.3783.9-.4224.1649-1.0577.3617-2.2262.4174-1.2656.0595-1.6448.072-4.8493.079-3.2045.007-3.5825-.006-4.848-.0608M16.953 5.5864A1.44 1.44 0 1 0 18.39 4.144a1.44 1.44 0 0 0-1.437 1.4424M5.8385 12.012c.0067 3.4032 2.7706 6.1557 6.173 6.1493 3.4026-.0065 6.157-2.7701 6.1506-6.1733-.0065-3.4032-2.771-6.1565-6.174-6.1498-3.403.0067-6.156 2.771-6.1496 6.1738M8 12.0077a4 4 0 1 1 4.008 3.9921A3.9996 3.9996 0 0 1 8 12.0077",
  Steam: STEAM_PATH,
};

const sections: { title: string; links: { label: keyof typeof marks; /** Left out, the row is there and leads nowhere. */ href?: string; note: string }[] }[] = [
  {
    title: "Career",
    links: [
      { label: "LinkedIn", href: profiles.LinkedIn, note: "work history" },
      { label: "Resume", href: "/Kaushal_Rajesh_Resume.pdf", note: "PDF" },
    ],
  },
  {
    title: "Public",
    links: [
      { label: "GitHub", href: profiles.GitHub, note: "code" },
      { label: "X", href: profiles.X, note: "@kaushreverse" },
      { label: "Instagram", href: profiles.Instagram, note: "@kaushrajesh" },
      { label: "Steam", note: "backlog" },
    ],
  },
];
const rows = sections.flatMap(({ links }) => links);

const heading = "mb-2.5 font-serif text-[27px] leading-none tracking-tight lg:mb-4 lg:text-[35px]";
const sectionNumber = "mr-3.5 font-mono text-xs tracking-normal text-[#555550]";
const row = "paper-rule flex items-center gap-3 font-medium tracking-[-0.015em] lg:text-lg";
const detail = "text-right text-[13px] font-normal tracking-normal text-[#555550] lg:text-sm";
const primary = "flex flex-1 items-center justify-between py-3 focus-visible:outline-2 focus-visible:outline-offset-2 lg:py-4";

export default function Links() {
  return <PasskeyLockGate route="links"><LinksContent /></PasskeyLockGate>;
}

function LinksContent() {
  return (
    <PaperFrame>
      <main className="pt-9 pb-4 lg:pt-[9vh] lg:pb-16">
        <h1 className="paper-title font-serif text-[clamp(3.625rem,7vw,5.5rem)] leading-none tracking-tight">
          <span>Links</span>
        </h1>
        <div className="mt-9 grid max-w-3xl gap-10 lg:mt-[6vh] lg:gap-14">
          {sections.map(({ title, links }, index) => (
            <section key={title}>
              <h2 className={heading}><span className={sectionNumber}>0{index + 1}</span>{title}</h2>
              <ul className="paper-links">
                {links.map((link) => {
                  const { href, label, note } = link;
                  const external = href?.startsWith("https://");
                  const content = (
                    <>
                      <span className="paper-arrow inline-flex items-center gap-3">
                        <svg aria-hidden viewBox="0 0 24 24" fill="currentColor" fillRule="evenodd" className="size-[18px] shrink-0 lg:size-5">
                          <path d={marks[label]} />
                        </svg>
                        {label}
                      </span>
                      <span className={detail}>{note}{href && <> <span><Arrow direction={external ? "out" : "right"} /></span></>}</span>
                    </>
                  );
                  return (
                    <li key={label} className={row} style={{ animationDelay: `${rows.indexOf(link) * 40}ms` }}>
                      {href ? (
                        <a href={href} target={external ? "_blank" : undefined} rel={external ? "noreferrer" : undefined} className={primary}>
                          {content}
                        </a>
                      ) : (
                        <div className={primary}>{content}</div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      </main>
    </PaperFrame>
  );
}
