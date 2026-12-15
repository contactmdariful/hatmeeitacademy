import { createFileRoute } from "@tanstack/react-router";
import { CourseBuilderPage } from "@/components/admin/CourseBuilderPage";
import { seoHead } from "@/lib/seo";

export const Route = createFileRoute("/_authenticated/admin/content/courses/new")({
  head: () => seoHead({ title: "Create course", description: "Create and manage a Hatmee IT Academy course in the full-page Course Builder.", path: "/admin/content/courses/new", noindex: true }),
  component: () => <CourseBuilderPage row={null} />,
});