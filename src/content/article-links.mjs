/** What the Worker, the public pages and the Site Console all accept as an article's links. */
export const linkLimits = { count: 10, label: 80, href: 500 };

/** An https:// address, or a path on this site. A browser reads `\` as `/`, so neither `//` nor `/\` may lead off it. */
export const validHref = href => /^(https:\/)?\/(?!\/)[^\s\\\p{Cc}]*$/u.test(href) && URL.canParse(href, "https://kaushrajesh.com");

export const validLinks = links => Array.isArray(links) && links.length <= linkLimits.count && links.every(link =>
  link && Object.keys(link).every(key => key === "label" || key === "href")
  && typeof link.label === "string" && link.label.trim() !== "" && link.label.length <= linkLimits.label
  && typeof link.href === "string" && link.href.length <= linkLimits.href && validHref(link.href));
