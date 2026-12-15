import { createFileRoute } from "@tanstack/react-router";
import { finq } from "@/lib/finance.functions";
import { seoHead } from "@/lib/seo";
import { OperationsDashboard } from "@/components/admin/OperationsDashboard";
import { dashboardDetailsQuery } from "@/lib/admin-dashboard.functions";
import { presetRange } from "@/lib/date-range";

export const Route = createFileRoute("/_authenticated/admin/")({
  head: () => seoHead({ title: "Academy operations", description: "Review Hatmee IT Academy operations, learning and support.", path: "/admin", noindex: true }),
  loader: async ({ context }) => {
    const { from, to } = presetRange("7d");
    await Promise.all([context.queryClient.ensureQueryData(finq.ops()), context.queryClient.ensureQueryData(dashboardDetailsQuery(from, to))]);
    return { from, to };
  },
  component: Overview,
});
function Overview() {
  const { from, to } = Route.useLoaderData();
  return <OperationsDashboard from={from} to={to} />;
}
