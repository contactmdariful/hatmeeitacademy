import { createFileRoute } from "@tanstack/react-router";
import { ResourceManager, resourceQuery } from "@/components/admin/ResourceManager";
import { seoHead } from "@/lib/seo";

export const Route = createFileRoute("/_authenticated/admin/policies")({
  head: () => seoHead({ title: "Policy management", description: "Edit and publish Hatmee IT Academy policies, effective dates and version history.", path: "/admin/policies", noindex: true }),
  loader: ({ context }) => context.queryClient.ensureQueryData(resourceQuery("pages")),
  component: Policies,
});
function Policies() { return <ResourceManager resource="pages" policiesOnly />; }