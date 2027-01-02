import type { Metadata } from "next";
import { HorizonShell } from "@/components/horizon/HorizonShell";
import { JsonLd } from "@/components/JsonLd";
import { person } from "@/content/person";
import { listPreviews } from "@/content/previews";
import "./horizon.css";

export const metadata: Metadata = {
  title: person.name,
  description: "Kaush Rajesh, design and systems at UIUC. Work, background, and links.",
  alternates: { canonical: person.url },
};

export default function Horizon() {
  return (
    <main>
      <JsonLd data={person} />
      <HorizonShell previews={listPreviews()} fullName={person.name} />
    </main>
  );
}
