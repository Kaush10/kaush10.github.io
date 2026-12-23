import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // Each room (/, /room/, /notes/ and /links/) has its own root layout, so
    // moving between them is always a full page load. Plain <a> says so, and
    // avoids <Link> prefetching segment files that the static export writes
    // somewhere other than where the client asks (404s on GitHub Pages).
    rules: { "@next/next/no-html-link-for-pages": "off" },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "workers/*/.wrangler/**",
    ".verify-shots/**",
    "public/company-demo/vendor/**",
    "public/world/draco/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
