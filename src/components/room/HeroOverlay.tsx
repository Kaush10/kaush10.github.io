"use client";

import { useScroll, useTransform } from "motion/react";
import * as m from "motion/react-m";

/** Dims the hero as you scroll away from it. */
export function HeroOverlay() {
  const { scrollY } = useScroll();
  const opacity = useTransform(scrollY, [0, 480], [0, 0.75]);

  return <m.div aria-hidden style={{ opacity }} className="pointer-events-none absolute inset-0 bg-background" />;
}
