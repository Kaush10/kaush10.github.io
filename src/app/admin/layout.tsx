import type { Metadata, Viewport } from "next";
import { fontVariables } from "@/app/fonts";
import { CrossFade } from "@/app/CrossFade";
import { scope } from "@/components/console/ui";
import "../fade.css";
import "./studio.css";

export const metadata: Metadata = { title: "Site Console · Kaush Rajesh", robots: { index: false, follow: false } };

export const viewport: Viewport = {
  themeColor: "#000000",
  colorScheme: "dark",
  viewportFit: "cover",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="en" className={fontVariables}><CrossFade /><body className={scope}>{children}</body></html>;
}
