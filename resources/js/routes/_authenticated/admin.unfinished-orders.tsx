import { createFileRoute } from "@tanstack/react-router";
import { seoHead } from "@/lib/seo";
import { UnfinishedOrders } from "@/components/admin/UnfinishedOrders";
import { cq2 } from "@/lib/commerce.functions";

export const Route = createFileRoute("/_authenticated/admin/unfinished-orders")({
  head: () => seoHead({ title: "Unfinished orders", description: "Students who started checkout but didn't pay, and automatic reminders.", path: "/admin/unfinished-orders", noindex: true }),
  loader: ({ context }) => context.queryClient.ensureQueryData(cq2.abandoned()),
  component: UnfinishedOrders,
});
