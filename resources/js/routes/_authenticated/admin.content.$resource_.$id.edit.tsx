import { humanizeKey } from "@/lib/search-params";
import { createFileRoute, notFound } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ResourceEditorPage } from "@/components/admin/ResourceEditorPage";
import { resourceQuery } from "@/components/admin/ResourceManager";
import { getResource } from "@/lib/cms-config";
import { seoHead } from "@/lib/seo";

export const Route = createFileRoute("/_authenticated/admin/content/$resource_/$id/edit")({
  head: ({ params }) => seoHead({ title: `Edit ${humanizeKey(params.resource).toLowerCase()}`, description: "Edit Hatmee IT Academy content and publication in the admin workspace.", path: `/admin/content/${params.resource}/${params.id}/edit`, noindex: true }),
  loader: async ({ context, params }) => {
    if (!getResource(params.resource) || params.resource === "courses") throw notFound();
    const rows = await context.queryClient.ensureQueryData(resourceQuery(params.resource));
    if (!rows.some(row => row.id === params.id)) throw notFound();
  },
  notFoundComponent: () => <p className="text-muted-foreground">Content not found.</p>,
  component: EditResource,
});
function EditResource() {
  const { resource, id } = Route.useParams();
  const { data } = useSuspenseQuery(resourceQuery(resource));
  const row = data.find(item => item.id === id);
  if (!row) throw notFound();
  return <ResourceEditorPage resource={resource} row={row} />;
}