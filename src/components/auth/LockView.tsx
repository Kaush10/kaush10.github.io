"use client";

import type { ArticleLink } from "@/components/admin/github-publish";
import { Icon } from "@/components/console/icons";
import { useWorldContent } from "@/components/useWorldContent";
import { lockPath } from "@/lib/site-auth";
import { AuthCard, type AuthState } from "./AuthCard";
import styles from "./gate.module.css";

export type LockViewProps = {
  route: string;
  title?: string;
  /** An article's own links, which stay open while it is locked. */
  links?: ArticleLink[];
  auth: AuthState;
  note?: string;
  adminOrigin?: string;
  signIn(secret?: string): Promise<void>;
  retry(): void;
};

const outside = { target: "_blank", rel: "noreferrer" };

/** The repository's links until the Console's have loaded. */
function ArticleLinks({ slug, links }: { slug: string; links: ArticleLink[] }) {
  const shown = useWorldContent()?.articles[slug]?.links ?? links;
  return shown.map(({ label, href }, i) => {
    const here = href.startsWith("/");
    return <a key={i} className={styles.quiet} href={href} {...(here ? {} : outside)}>{label}<Icon name={here ? "forward" : "out"} /></a>;
  });
}

/** What a visitor meets on a locked page. The owner's way in is one quiet word in its foot. */
export default function LockView({ route, title, links = [], auth, note, adminOrigin, signIn, retry }: LockViewProps) {
  const slug = route.startsWith("project:") && route.slice("project:".length);
  return (
    <AuthCard
      path={lockPath(route).slice(0, -1)}
      title={title ?? route[0].toUpperCase() + route.slice(1)}
      note={note}
      tucked
      state={auth}
      verb="Unlock"
      signIn={signIn}
      retry={retry}
      setup={<a href="/admin/">Open Site Console</a>}
      remote={!!adminOrigin}
      links={slug ? <ArticleLinks slug={slug} links={links} />
        : adminOrigin && <a className={styles.quiet} href={adminOrigin + "/admin/"} {...outside}>Site Console<Icon name="out" /></a>}
    />
  );
}
