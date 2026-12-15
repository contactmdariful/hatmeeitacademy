import { createFileRoute, notFound } from "@tanstack/react-router";
import { ResourceManager, resourceQuery } from "@/components/admin/ResourceManager";
import { getResource } from "@/lib/cms-config";
import { seoHead } from "@/lib/seo";
import { CourseManager } from "@/components/admin/CourseManager";
import { builderCourseQuery } from "@/lib/course-builder.functions";
import { z } from "zod";

export const Route = createFileRoute("/_authenticated/admin/content/$resource")({
  validateSearch: z.object({ search: z.string().catch("").default(""), status: z.string().catch("all").default("all"), delivery: z.string().catch("all").default("all"), category: z.string().catch("all").default("all"), page: z.coerce.number().int().min(1).catch(1).default(1) }),
  loaderDeps: ({ search }) => search,
  head: ({ params }) => seoHead({ title: `${getResource(params.resource)?.label ?? "Content"} management`, description: "Manage Hatmee IT Academy website content and publication.", path: `/admin/content/${params.resource}`, noindex: true }),
  loader: ({ context, params, deps }) => {
    if (!getResource(params.resource)) throw notFound();
    if (params.resource === "courses") return context.queryClient.ensureQueryData(builderCourseQuery(deps));
    return context.queryClient.ensureQueryData(resourceQuery(params.resource));
  },
  errorComponent: ({ error }) => <p className="text-sm text-destructive">{error instanceof Error ? error.message : "Could not load"}</p>,
  notFoundComponent: () => <p className="text-sm text-muted-foreground">Section not found.</p>,
  component: Page,
});

function Page() {
  const { resource } = Route.useParams();
  const filters = Route.useSearch();
  if (resource === "courses") return <CourseManager filters={filters} />;
  return <ResourceManager key={resource} resource={resource} />;
}
