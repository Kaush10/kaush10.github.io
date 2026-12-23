import { PasskeyLockGate } from "@/components/auth/PasskeyLockGate";
import type { Metadata } from "next";
import { World } from "@/components/world/World";
import type { Entry } from "@/components/world/catalog";
import { artifacts, page } from "@/components/world/plaques";
import { listProjects } from "@/content/projects";

export const metadata: Metadata = {
  title: `${page.title} · Kaush Rajesh`,
  description: page.metaDescription,
};

/** The order on the monitor. A project that is not named here comes after these. */
const ORDER = ["ridu-station", "thock-co", "thorddd", "vinskal", "corp", "rr-custom-homes", "wirt-dash"];
const place = (slug: string) => (ORDER.includes(slug) ? ORDER.indexOf(slug) : ORDER.length);

const entries: Entry[] = [
  ...listProjects()
    .sort((a, b) => place(a.slug) - place(b.slug))
    .map(({ slug, title, summary, category, year, links, hero }) => ({
      slug,
      title,
      summary,
      kind: category,
      meta: year,
      href: `/projects/${slug}/`,
      cta: artifacts.projects.cta,
      link: links[0],
      hero: hero?.image.src,
    })),
  artifacts.projects.about,
];

export default function WorldPage() {
  return <PasskeyLockGate route="world" defaultLocked><World entries={entries} /></PasskeyLockGate>;
}
