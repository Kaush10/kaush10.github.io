import type { Metadata, Viewport } from "next";
import { fontVariables } from "@/app/fonts";
import { ThemeToggle } from "@/components/room/ThemeToggle";
import "./room.css";

// /about/ is the original "hey, its kaush" site. It has its own root layout,
// so its lamp toggle and page-wide invert filter never reach the other
// rooms: moving between root layouts is a full page load.

const ABOUT_TITLE = "Kaush Rajesh · about";
const ABOUT_DESCRIPTION =
  "Kaush Rajesh studies brain & cognitive science at UIUC and leads product design at Vinskal.";
const ABOUT_URL = "https://kaushrajesh.com/about/";

export const metadata: Metadata = {
  title: ABOUT_TITLE,
  description: ABOUT_DESCRIPTION,
  alternates: {
    canonical: ABOUT_URL,
  },
  openGraph: {
    title: ABOUT_TITLE,
    description: ABOUT_DESCRIPTION,
    url: ABOUT_URL,
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#000000",
  colorScheme: "dark",
};

// Sets the theme before the first paint: a choice saved with the toggle,
// otherwise dark.
const THEME_SCRIPT = `(function(){try{if(localStorage.getItem("theme")==="light")document.documentElement.setAttribute("data-theme","light")}catch(e){}})()`;

export default function RoomLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      data-theme="dark"
      suppressHydrationWarning
      className={`${fontVariables} h-full bg-background antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="flex min-h-full flex-col">
        {children}
        <ThemeToggle />
        {/* The chrome waits for the scene (see .room-chrome); without script there is no scene to wait for. */}
        <noscript>
          <style>{".room-chrome{opacity:1;translate:none}"}</style>
        </noscript>
      </body>
    </html>
  );
}
