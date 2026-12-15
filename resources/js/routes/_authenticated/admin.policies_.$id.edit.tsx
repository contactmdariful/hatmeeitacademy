import { createFileRoute, notFound } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ResourceEditorPage } from "@/components/admin/ResourceEditorPage";
import { resourceQuery } from "@/components/admin/ResourceManager";
import { isPolicySlug } from "@/lib/policy-rules";
import { seoHead } from "@/lib/seo";

export const Route = createFileRoute("/_authenticated/admin/policies_/$id/edit")({
  head: ({ params }) => seoHead({ title: "Edit policy", description: "Edit Hatmee IT Academy policy content, publication and effective date.", path: `/admin/policies/${params.id}/edit`, noindex: true }),
  loader: async ({ context, params }) => {
    const rows = await context.queryClient.ensureQueryData(resourceQuery("pages"));
    if (!rows.some(row => row.id === params.id && isPolicySlug(row["slug"]))) throw notFound();
  },
  notFoundComponent: () => <p className="text-muted-foreground">Policy not found.</p>,
  component: EditPolicy,
});
function EditPolicy() {
  const { id } = Route.useParams();
  const { data } = useSuspenseQuery(resourceQuery("pages"));
  const row = data.find(item => item.id === id && isPolicySlug(item["slug"]));
  if (!row) throw notFound();
  return <ResourceEditorPage resource="pages" row={row} policiesOnly />;
}