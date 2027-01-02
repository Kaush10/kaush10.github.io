import { EB_Garamond, Geist, Geist_Mono } from "next/font/google";

// Each room has its own root layout and stylesheet, but they share one type
// family. Defining the fonts once keeps every room on the same files.

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const ebGaramond = EB_Garamond({
  variable: "--font-eb-garamond",
  subsets: ["latin"],
  weight: "400",
});

/** Put on `<html>`: exposes `--font-geist-sans`, `--font-geist-mono` and `--font-eb-garamond`. */
export const fontVariables = `${geistSans.variable} ${geistMono.variable} ${ebGaramond.variable}`;
