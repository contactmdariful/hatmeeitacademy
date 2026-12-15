import { sp, type SearchRaw } from "@/lib/search-params";
import { createFileRoute } from "@tanstack/react-router";
import { PublicLayout } from "@/components/site/PublicLayout";
import { PaymentResult } from "@/components/site/PaymentResult";

export const Route = createFileRoute("/_authenticated/payment/success")({
  validateSearch: (s: SearchRaw) => ({ order: sp.str(s.order, 40), course: sp.str(s.course, 120), reason: sp.str(s.reason, 30) }),
  head: () => ({ meta: [{ title: "Thank you | Hatmee IT Academy" }, { name: "description", content: "Your enrollment is complete." }, { property: "og:title", content: "Thank you | Hatmee IT Academy" }, { property: "og:description", content: "Your enrollment is complete." }, { name: "robots", content: "noindex" }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Page,
});

function Page() {
  const { order, course } = Route.useSearch();
  return <PublicLayout><PaymentResult order={order} course={course} expected="success" /></PublicLayout>;
}
