import { NO_CROSSFADE } from "@/lib/fade";

/**
 * Lets page loads between the site's documents cross-fade (see fade.css). Every root layout has it, as both
 * ends must ask. It is inline because Chrome gives up on the fade if the page is styled before the rule is in.
 */
export function CrossFade() {
  return <head><style>{`@supports not ${NO_CROSSFADE} { @media (prefers-reduced-motion: no-preference) { @view-transition { navigation: auto; } } }`}</style></head>;
}
