import { studentRouteGuard } from "@/lib/student-route-guard";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { CheckCircle2, Clock, Printer, XCircle } from "lucide-react";
import { StudentShell } from "@/components/student/StudentShell";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { payq, recheckOrder, requestRefund } from "@/lib/payments.functions";
import { refundEligible, REFUND_WINDOW_DAYS } from "@/lib/payment-rules";
import { formatBdt } from "@/lib/format";
import { track } from "@/components/site/Tracking";
import { purchaseEventId } from "@/lib/comms-rules";

export const Route = createFileRoute("/_authenticated/orders/$orderNumber")({
  beforeLoad: studentRouteGuard,
  head: () => ({ meta: [{ title: "Order receipt — Hatmee IT Academy" }, { name: "description", content: "Payment status and receipt." }, { name: "robots", content: "noindex" }, { property: "og:title", content: "Order receipt — Hatmee IT Academy" }, { property: "og:description", content: "Payment status and receipt." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  loader: ({ context, params }) => context.queryClient.ensureQueryData(payq.myOrder(params.orderNumber)),
  component: OrderPage,
});

function OrderPage() {
  const { orderNumber } = Route.useParams();
  const { data: o } = useSuspenseQuery(payq.myOrder(orderNumber));
  const qc = useQueryClient();
  useEffect(() => {
    if (!o || o.status !== "paid") return;
    const id = purchaseEventId(o.id);
    if (sessionStorage.getItem(id)) return;
    const t = setTimeout(() => { // wait for pixels to boot
      track("Purchase", { value: Number(o.amount), currency: o.currency, content_name: o.item_title, transaction_id: o.order_number }, id);
      sessionStorage.setItem(id, "1");
    }, 1500);
    return () => clearTimeout(t);
  }, [o?.id, o?.status]);
  const recheck = useServerFn(recheckOrder);
  const refresh = () => { qc.invalidateQueries({ queryKey: ["me"] }); };
  const r = useMutation({
    mutationFn: () => recheck({ data: { orderNumber } }),
    onSuccess: (x) => { refresh(); if (x.status === "pending") toast.message("Payment is still being confirmed."); },
    onError: (e: Error) => toast.error(e.message),
  });
  // Auto re-check once for pending orders (e.g. delayed gateway confirmation).
  useEffect(() => { if (o?.status === "pending") r.mutate(); }, [o?.status]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!o) return <StudentShell><p className="p-10 text-center">Order not found. <Link to="/orders" className="text-primary underline">My orders</Link></p></StudentShell>;
  const head = o.status === "paid"
    ? { icon: CheckCircle2, cls: "text-primary", title: "Payment successful", text: "Your course access is ready." }
    : o.status === "pending"
      ? { icon: Clock, cls: "text-muted-foreground", title: "Confirming payment…", text: "This usually takes a few seconds." }
      : o.status === "refunded"
        ? { icon: CheckCircle2, cls: "text-muted-foreground", title: "Refunded", text: "This order was refunded." }
        : { icon: XCircle, cls: "text-destructive", title: o.status === "cancelled" ? "Payment cancelled" : "Payment failed", text: "No money was taken for this order. You can try again." };
  const openRefund = (o.refund_requests ?? []).find((x: any) => x.status === "pending");
  const lastRefund = (o.refund_requests ?? [])[0];

  return (
    <StudentShell>
      <div className="mx-auto max-w-2xl space-y-6 px-4 py-10">
        <div className="text-center print:hidden">
          <head.icon className={`mx-auto h-12 w-12 ${head.cls}`} />
          <h1 className="mt-3 text-2xl font-bold">{head.title}</h1>
          <p className="text-muted-foreground">{head.text}</p>
          <div className="mt-4 flex justify-center gap-2">
            {o.status === "paid" && o.course && <Button asChild><Link to="/learn/$slug" params={{ slug: o.course.slug }}>Start learning</Link></Button>}
            {o.status === "paid" && o.plan && <Button asChild><Link to="/support">Go to support</Link></Button>}
            {o.status === "pending" && <Button variant="outline" disabled={r.isPending} onClick={() => r.mutate()}>{r.isPending ? "Checking…" : "Check again"}</Button>}
            {(o.status === "failed" || o.status === "cancelled") && o.course && <Button asChild><Link to="/courses/$slug" params={{ slug: o.course.slug }}>Try again</Link></Button>}
            {(o.status === "failed" || o.status === "cancelled") && o.plan && <Button asChild><Link to="/membership/$slug" params={{ slug: o.plan.slug }}>Try again</Link></Button>}
          </div>
        </div>

        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle>Receipt</CardTitle>
            <Button variant="ghost" size="sm" className="print:hidden" onClick={() => window.print()}><Printer className="mr-1 h-4 w-4" />Print</Button>
          </CardHeader>
          <CardContent>
            <dl className="grid grid-cols-2 gap-y-2 text-sm">
              <dt className="text-muted-foreground">Hatmee IT Academy</dt><dd className="text-right font-medium">{o.order_number}</dd>
              <dt className="text-muted-foreground">Student</dt><dd className="text-right">{o.student?.full_name}</dd>
              <dt className="text-muted-foreground">Course</dt><dd className="text-right">{o.item_title}</dd>
              <dt className="text-muted-foreground">Payment method</dt><dd className="text-right capitalize">{o.gateway === "bkash" ? "bKash" : "PayStation"}</dd>
              <dt className="text-muted-foreground">Date</dt><dd className="text-right">{new Date(o.paid_at ?? o.created_at).toLocaleString()}</dd>
              <dt className="text-muted-foreground">Status</dt><dd className="text-right capitalize">{o.status}</dd>
              <dt className="border-t border-border pt-2 font-semibold">Total</dt><dd className="border-t border-border pt-2 text-right font-semibold">{formatBdt(o.amount)}</dd>
            </dl>
          </CardContent>
        </Card>

        {openRefund ? (
          <p className="text-sm text-muted-foreground print:hidden">Your refund request is being reviewed.</p>
        ) : lastRefund?.status === "rejected" ? (
          <p className="text-sm text-muted-foreground print:hidden">Refund request declined{lastRefund.staff_note ? `: ${lastRefund.staff_note}` : "."}</p>
        ) : refundEligible(o.status, o.paid_at) ? (
          <RefundForm orderId={o.id} onDone={refresh} />
        ) : null}
      </div>
    </StudentShell>
  );
}

function RefundForm({ orderId, onDone }: { orderId: string; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const send = useServerFn(requestRefund);
  const m = useMutation({
    mutationFn: () => send({ data: { orderId, reason } }),
    onSuccess: () => { toast.success("Refund request sent"); setOpen(false); onDone(); },
    onError: (e: Error) => toast.error(e.message),
  });
  if (!open) return <Button variant="link" className="px-0 print:hidden" onClick={() => setOpen(true)}>Request a refund (within {REFUND_WINDOW_DAYS} days)</Button>;
  return (
    <Card className="print:hidden">
      <CardHeader><CardTitle className="text-base">Request a refund</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <Textarea rows={4} placeholder="Tell us why (at least 10 characters)" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={1000} />
        <div className="flex gap-2">
          <Button disabled={reason.trim().length < 10 || m.isPending} onClick={() => m.mutate()}>{m.isPending ? "Sending…" : "Send request"}</Button>
          <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
        </div>
      </CardContent>
    </Card>
  );
}
