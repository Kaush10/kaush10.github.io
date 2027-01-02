import type { Metadata, Viewport } from "next";
import { JsonLd } from "@/components/JsonLd";
import { ThemeScript, ThemeToggle } from "@/components/room/ThemeToggle";
import { person } from "@/content/person";
import "./room.css";

// /about/ shares its document with the horizon. Its sheet, its lamp and the
// page-wide invert filter all hang off this `.room`, so they leave with it.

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
  themeColor: "#141416",
  colorScheme: "dark",
};

export default function RoomLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="room">
      <JsonLd data={{ "@type": "ProfilePage", url: ABOUT_URL, mainEntity: person }} />
      <ThemeScript />
      {children}
      <ThemeToggle />
    </div>
  );
}
