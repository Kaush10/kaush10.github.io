import type { Viewport } from "next";
import { fontVariables } from "@/app/fonts";
import "./world.css";

export const viewport: Viewport = {
  themeColor: "#bcc599",
  colorScheme: "light",
};

export default function WorldLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={fontVariables}>
      <body>{children}</body>
    </html>
  );
}
