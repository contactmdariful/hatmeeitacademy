import { sp, type SearchRaw } from "@/lib/search-params";
import { createFileRoute } from "@tanstack/react-router";
import { PublicLayout } from "@/components/site/PublicLayout";
import { PaymentResult } from "@/components/site/PaymentResult";

export const Route = createFileRoute("/_authenticated/payment/failed")({
  validateSearch: (s: SearchRaw) => ({ order: sp.str(s.order, 40), reason: sp.str(s.reason, 30) }),
  head: () => ({ meta: [{ title: "Payment unsuccessful | Hatmee IT Academy" }, { name: "description", content: "Your payment was not completed." }, { property: "og:title", content: "Payment unsuccessful | Hatmee IT Academy" }, { property: "og:description", content: "Your payment was not completed." }, { name: "robots", content: "noindex" }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Page,
});

function Page() {
  const { order } = Route.useSearch();
  return <PublicLayout><PaymentResult order={order} expected="failed" /></PublicLayout>;
}
