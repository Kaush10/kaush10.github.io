import type { Viewport } from "next";
import { fontVariables } from "@/app/fonts";
import { CrossFade } from "@/app/CrossFade";
import { SecretAdminEntrance } from "@/components/auth/SecretAdminEntrance";
import "../../fade.css";
import "./world.css";

export const viewport: Viewport = {
  themeColor: "#0a0910",
  colorScheme: "dark",
  viewportFit: "cover",
};

export default function WorldLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={fontVariables}>
      <CrossFade />
      <body>{children}<SecretAdminEntrance /></body>
    </html>
  );
}
