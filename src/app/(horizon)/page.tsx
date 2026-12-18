import { HorizonShell } from "@/components/horizon/HorizonShell";
import { listPreviews } from "@/content/previews";

export default function Horizon() {
  return (
    <main>
      <HorizonShell previews={listPreviews()} />
    </main>
  );
}
