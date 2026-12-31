import type { Metadata, Viewport } from "next";
import { fontVariables } from "@/app/fonts";
import { Crossing } from "@/components/Crossing";
import { CrossFade } from "@/app/CrossFade";
import { SecretAdminEntrance } from "@/components/auth/SecretAdminEntrance";
import { HorizonBar } from "@/components/horizon/HorizonBar";
import "../fade.css";
import "./shared.css";
import "./horizon.css";
import "./about/room.css";

export const metadata: Metadata = {
  title: "Kaush Rajesh",
  description: "Kaush Rajesh, design and systems at UIUC. Work, background, and links.",
};

export const viewport: Viewport = {
  themeColor: "#eeeeea",
  colorScheme: "light",
  // The scene runs under a phone's notch and corners. What must stay clear of them says so with env().
  viewportFit: "cover",
};

/** One document for `/` and `/about/`, so crossing between them never loads a page. */
export default function HorizonLayout({ children }: { children: React.ReactNode }) {
  return (
    // /about/ sets data-theme before hydration, and scrolls smoothly within itself but not on the way in.
    <html lang="en" data-scroll-behavior="smooth" suppressHydrationWarning className={`${fontVariables} antialiased`}>
      <CrossFade />
      <body>
        <Crossing><HorizonBar>{children}</HorizonBar></Crossing>
        <SecretAdminEntrance />
      </body>
    </html>
  );
}
