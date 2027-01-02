import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Static files in out/, served by GitHub Pages (see .github/workflows/deploy.yml).
  // Each route exports as <route>/index.html, so /room/, /notes/ and /links/
  // resolve on Pages without rewrites.
  output: "export",
  trailingSlash: true,
  experimental: {
    cssChunking: "graph",
    optimizePackageImports: ["motion/react", "motion/react-m"],
  },
};

export default nextConfig;
