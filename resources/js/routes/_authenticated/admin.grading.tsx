import { createFileRoute } from "@tanstack/react-router";
import { GradingPanel } from "@/components/admin/GradingPanel";

export const Route = createFileRoute("/_authenticated/admin/grading")({
  head: () => ({ meta: [{ title: "Grading — Hatmee Admin" }, { name: "robots", content: "noindex" }, { name: "description", content: "Manage grading at Hatmee IT Academy." }, { property: "og:title", content: "Grading — Hatmee Admin" }, { property: "og:description", content: "Manage grading at Hatmee IT Academy." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: GradingPanel,
});
