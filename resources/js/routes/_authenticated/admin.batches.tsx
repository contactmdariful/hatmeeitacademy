import { createFileRoute } from "@tanstack/react-router";
import { seoHead } from "@/lib/seo";
import { BatchesPanel } from "@/components/admin/BatchesPanel";

export const Route = createFileRoute("/_authenticated/admin/batches")({
  head: () => seoHead({ title: "Batches", description: "Live course batches, students and attendance.", path: "/admin/batches", noindex: true }),
  component: () => <div className="mx-auto max-w-5xl"><BatchesPanel /></div>,
});
