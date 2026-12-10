import type { Metadata } from "next";
import { PaperPage } from "@/components/paper/PaperPage";

export const metadata: Metadata = {
  title: "Notes · Kaush Rajesh",
  description: "Field notes from Kaush Rajesh on design, systems and tools.",
};

export default function Notes() {
  return (
    <PaperPage current="/notes/" title="Field notes" subtitle="design, systems & tools">
      <p className="border-t border-rule pt-5 text-[15px] leading-relaxed text-ink-soft">
        Nothing published yet. The first notes will land here as they&rsquo;re
        written.
      </p>
    </PaperPage>
  );
}
