import type { Metadata, Viewport } from "next";
import { fontVariables } from "@/app/fonts";
import "./horizon.css";

export const metadata: Metadata = {
  title: "Kaush Rajesh",
  description: "Kaush Rajesh: design & systems. About, Vinskal and links past the horizon.",
};

export const viewport: Viewport = {
  themeColor: "#eeeeea",
  colorScheme: "light",
};

export default function HorizonLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${fontVariables} antialiased`}>
      <body>{children}</body>
    </html>
  );
}
