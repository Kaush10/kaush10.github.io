"use client";

import type { ComponentProps } from "react";

import { crossfades, leave } from "@/lib/fade";

/** A link from this dark room to an article on paper. The browser cross-fades the page load, or a paper veil falls first. */
export function ArticleLink({ href, ...props }: ComponentProps<"a"> & { href: string }) {
  return (
    <a
      {...props}
      href={href}
      onClick={(e) => {
        if (crossfades() || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        leave(href, "paper");
      }}
    />
  );
}
