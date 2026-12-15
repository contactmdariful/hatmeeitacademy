import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { PublicLayout } from "@/components/site/PublicLayout";
import { PaymentResult } from "@/components/site/PaymentResult";

export const Route = createFileRoute("/_authenticated/payment/failed")({
  validateSearch: z.object({ order: z.string().max(40).optional(), reason: z.string().max(30).optional() }),
  head: () => ({ meta: [{ title: "Payment unsuccessful | Hatmee IT Academy" }, { name: "description", content: "Your payment was not completed." }, { property: "og:title", content: "Payment unsuccessful | Hatmee IT Academy" }, { property: "og:description", content: "Your payment was not completed." }, { name: "robots", content: "noindex" }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Page,
});

function Page() {
  const { order } = Route.useSearch();
  return <PublicLayout><PaymentResult order={order} expected="failed" /></PublicLayout>;
}
