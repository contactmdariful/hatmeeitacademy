import { createFileRoute } from "@tanstack/react-router";
import { seoHead } from "@/lib/seo";
import { ReviewsPanel } from "@/components/admin/ReviewsPanel";

export const Route = createFileRoute("/_authenticated/admin/reviews")({
  head: () => seoHead({ title: "Course reviews", description: "Approve, hide and reply to student reviews.", path: "/admin/reviews", noindex: true }),
  component: ReviewsPanel,
});
