"use client";

import { motion, useScroll, useTransform } from "motion/react";

/** Dims the hero as you scroll away from it. */
export function HeroOverlay() {
  const { scrollY } = useScroll();
  const opacity = useTransform(scrollY, [0, 480], [0, 0.75]);

  return <motion.div aria-hidden style={{ opacity }} className="pointer-events-none absolute inset-0 bg-background" />;
}
