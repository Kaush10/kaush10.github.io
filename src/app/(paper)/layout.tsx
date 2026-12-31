import type { Viewport } from "next";
import { fontVariables } from "@/app/fonts";
import { CrossFade } from "@/app/CrossFade";
import { SecretAdminEntrance } from "@/components/auth/SecretAdminEntrance";
import { SiteHeader } from "@/components/SiteHeader";
import "../fade.css";
import "./paper.css";

export const viewport: Viewport = {
  themeColor: "#eeeeea",
  colorScheme: "light",
};

export default function PaperLayout({ children }: { children: React.ReactNode }) {
  return (
    // Its locked pages are light too (see gate.module.css).
    <html lang="en" data-theme="light" className={`${fontVariables} antialiased`}>
      <CrossFade />
      <body className="min-h-svh">
        <SiteHeader />
        {children}
        <SecretAdminEntrance />
      </body>
    </html>
  );
}
