import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { PublicLayout } from "@/components/site/PublicLayout";
import { PaymentResult } from "@/components/site/PaymentResult";

export const Route = createFileRoute("/_authenticated/payment/success")({
  validateSearch: z.object({ order: z.string().max(40).optional(), course: z.string().max(120).optional(), reason: z.string().max(30).optional() }),
  head: () => ({ meta: [{ title: "Thank you | Hatmee IT Academy" }, { name: "description", content: "Your enrollment is complete." }, { property: "og:title", content: "Thank you | Hatmee IT Academy" }, { property: "og:description", content: "Your enrollment is complete." }, { name: "robots", content: "noindex" }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Page,
});

function Page() {
  const { order, course } = Route.useSearch();
  return <PublicLayout><PaymentResult order={order} course={course} expected="success" /></PublicLayout>;
}
