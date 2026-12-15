import { humanizeKey } from "@/lib/search-params";
import { createFileRoute, notFound } from "@tanstack/react-router";
import { ResourceEditorPage } from "@/components/admin/ResourceEditorPage";
import { resourceQuery } from "@/components/admin/ResourceManager";
import { getResource } from "@/lib/cms-config";
import { seoHead } from "@/lib/seo";

export const Route = createFileRoute("/_authenticated/admin/content/$resource_/new")({
  head: ({ params }) => seoHead({ title: `New ${humanizeKey(params.resource).toLowerCase()}`, description: "Create Hatmee IT Academy content in the admin workspace.", path: `/admin/content/${params.resource}/new`, noindex: true }),
  loader: ({ context, params }) => {
    const def = getResource(params.resource);
    if (!def || def.readOnlyCreate || params.resource === "courses") throw notFound();
    return context.queryClient.ensureQueryData(resourceQuery(params.resource));
  },
  notFoundComponent: () => <p className="text-muted-foreground">Content section not found.</p>,
  component: NewResource,
});
function NewResource() {
  const { resource } = Route.useParams();
  return <ResourceEditorPage resource={resource} row={null} />;
}