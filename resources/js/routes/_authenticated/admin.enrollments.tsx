import { createFileRoute } from "@tanstack/react-router";
import { EnrollmentsPanel } from "@/components/admin/EnrollmentsPanel";

export const Route = createFileRoute("/_authenticated/admin/enrollments")({
  head: () => ({ meta: [{ title: "Enrollments — Hatmee Admin" }, { name: "robots", content: "noindex" }, { name: "description", content: "Manage enrollments at Hatmee IT Academy." }, { property: "og:title", content: "Enrollments — Hatmee Admin" }, { property: "og:description", content: "Manage enrollments at Hatmee IT Academy." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: EnrollmentsPanel,
});
