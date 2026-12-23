import type { Metadata } from "next";
import { World } from "@/components/world/World";
import { page } from "@/components/world/plaques";

export const metadata: Metadata = {
  title: `${page.title} · Kaush Rajesh`,
  description: page.metaDescription,
};

export default function WorldPage() {
  return <World />;
}
