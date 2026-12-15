import { studentRouteGuard } from "@/lib/student-route-guard";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { StudentShell } from "@/components/student/StudentShell";
import { Badge } from "@/components/ui/badge";
import { payq } from "@/lib/payments.functions";
import { formatBdt } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/orders/")({
  beforeLoad: studentRouteGuard,
  head: () => ({ meta: [{ title: "My orders — Hatmee IT Academy" }, { name: "description", content: "Your payments, receipts and refund requests." }, { name: "robots", content: "noindex" }, { property: "og:title", content: "My orders — Hatmee IT Academy" }, { property: "og:description", content: "Your payments, receipts and refund requests." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  loader: ({ context }) => context.queryClient.ensureQueryData(payq.myOrders()),
  component: Orders,
});

export function statusVariant(s: string): "default" | "secondary" | "destructive" | "outline" {
  return s === "paid" ? "default" : s === "pending" ? "secondary" : s === "refunded" ? "outline" : "destructive";
}

function Orders() {
  const { data } = useSuspenseQuery(payq.myOrders());
  return (
    <StudentShell>
      <div className="mx-auto max-w-4xl px-4 py-10">
        <h1 className="text-3xl font-bold">My orders</h1>
        {data.length === 0 ? (
          <p className="mt-4 text-muted-foreground">No orders yet. <Link to="/courses" className="text-primary underline">Browse courses</Link></p>
        ) : (
          <div className="mt-6 divide-y divide-border rounded-lg border border-border">
            {data.map((o) => (
              <Link key={o.id} to="/orders/$orderNumber" params={{ orderNumber: o.order_number }} className="flex flex-wrap items-center gap-3 p-4 hover:bg-muted">
                <div className="flex-1">
                  <p className="font-medium">{o.item_title}</p>
                  <p className="text-xs text-muted-foreground">{o.order_number} · {new Date(o.created_at).toLocaleString()}</p>
                </div>
                <span className="font-semibold">{formatBdt(o.amount)}</span>
                <Badge variant={statusVariant(o.status)} className="capitalize">{o.status}</Badge>
              </Link>
            ))}
          </div>
        )}
      </div>
    </StudentShell>
  );
}
