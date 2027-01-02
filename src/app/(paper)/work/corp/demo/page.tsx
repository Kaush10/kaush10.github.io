import { CorpStage } from "@/components/paper/CorpStage";
import "../../article.css";

export const metadata = { title: "Corp demo · Kaush Rajesh", robots: { index: false } };

export default function Demo() {
  return (
    <main>
      <h1 className="sr-only">Corp demo</h1>
      <CorpStage expanded />
    </main>
  );
}
