import { createFileRoute, notFound } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { CourseBuilderPage } from "@/components/admin/CourseBuilderPage";
import { resourceQuery } from "@/components/admin/ResourceManager";
import { seoHead } from "@/lib/seo";

export const Route = createFileRoute("/_authenticated/admin/content/courses/$id/edit")({
  validateSearch: (s: Record<string, unknown>) => ({ tab: ["curriculum","design","students","batches"].includes(String(s["tab"])) ? (s["tab"] as "curriculum" | "design" | "students" | "batches") : undefined }),
  head: ({ params }) => seoHead({ title: "Edit course", description: "Manage course information, curriculum, mentors and publication at Hatmee IT Academy.", path: `/admin/content/courses/${params.id}/edit`, noindex: true }),
  loader: async ({ context, params }) => {
    const rows = await context.queryClient.ensureQueryData(resourceQuery("courses"));
    if (!rows.some((row) => row.id === params.id)) throw notFound();
  },
  notFoundComponent: () => <p className="text-sm text-muted-foreground">Course not found.</p>,
  component: EditCourse,
});

function EditCourse() {
  const { id } = Route.useParams();
  const { tab } = Route.useSearch();
  const { data } = useSuspenseQuery(resourceQuery("courses"));
  const row = data.find((item) => item.id === id);
  if (!row) throw notFound();
  return <CourseBuilderPage row={row} initialTab={tab ?? "info"} />;
}