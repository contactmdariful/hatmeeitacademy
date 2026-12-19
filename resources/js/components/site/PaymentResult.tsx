import { Link } from "@tanstack/react-router";
import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2, Clock, Loader2, RefreshCw, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { payq, recheckOrder } from "@/lib/payments.functions";
import { formatBdt } from "@/lib/format";
import { track, trackCustom } from "@/components/site/Tracking";
import { purchaseEventId } from "@/lib/comms-rules";
import { usePaymentConfirmation } from "@/hooks/use-payment-confirmation";
import { pq } from "@/lib/public.functions";
import { lq } from "@/lib/lms.functions";

/** Order ids whose browser Purchase already fired this session (server dedupes on the same event id). */
const firedPurchases = new Set<string>();

/** Shows the real order status from the server — the URL only says which order to look up. */
export function PaymentResult({ order, course, expected }: { order?: string | undefined; course?: string | undefined; expected: "success" | "failed" }) {
  const q = useQuery({ ...payq.myOrder(order ?? ""), enabled: !!order });
  const freeCourse = useQuery({ ...pq.course(course ?? ""), enabled: !order && !!course && expected === "success" });
  const freeAccess = useQuery({ ...lq.access(freeCourse.data?.id ?? ""), enabled: !order && !!freeCourse.data?.id });
  const qc = useQueryClient();
  const recheck = useServerFn(recheckOrder);
  const m = useMutation({
    mutationFn: () => {
      if (!order) throw new Error("Order reference is missing.");
      return recheck({ data: { orderNumber: order } });
    },
    retry: false,
    onSuccess: (result) => {
      if (!order) return;
      qc.setQueryData(payq.myOrder(order).queryKey, result.order);
      if (result.status !== "pending") {
        qc.invalidateQueries({ queryKey: ["me"] });
        qc.invalidateQueries({ queryKey: ["admin", "orders"] });
      }
    },
    onError: () => { if (order) qc.invalidateQueries({ queryKey: payq.myOrder(order).queryKey }); },
  });
  const o = q.data;
  const paid = o?.status === "paid" || (!order && !!freeAccess.data?.enrolled);
  const pending = o?.status === "pending";
  const slug = o?.course?.slug ?? course;
  const { exhausted } = usePaymentConfirmation(order, pending, m.isPending || q.isFetching, () => m.mutate());

  // Verified paid order → browser Purchase with the same event id the server CAPI send uses (Meta dedupes).
  useEffect(() => {
    if (!o?.id || o.status !== "paid") return;
    const id = purchaseEventId(o.id);
    if (firedPurchases.has(id)) return;
    firedPurchases.add(id);
    track("Purchase", { value: Number(o.amount), currency: o.currency ?? "BDT", transaction_id: o.order_number, content_name: o.item_title }, id);
  }, [o?.id, o?.status]);

  useEffect(() => {
    if (!o?.id || !["failed", "cancelled"].includes(o.status)) return;
    const k = `fail-${o.id}`;
    if (firedPurchases.has(k)) return;
    firedPurchases.add(k);
    trackCustom("PaymentFailed", { content_name: o.item_title, value: Number(o.amount), currency: o.currency ?? "BDT", status: o.status });
  }, [o?.id, o?.status]);

  if (order && q.isLoading) return <Shell><Loader2 className="mx-auto h-10 w-10 animate-spin text-primary" /><p className="mt-4 text-center text-muted-foreground">Checking your payment…</p></Shell>;
  if (!order && course && (freeCourse.isLoading || freeAccess.isLoading)) return <Shell><Loader2 className="mx-auto h-10 w-10 animate-spin text-primary" /><p className="mt-4 text-center text-muted-foreground">Checking your enrollment…</p></Shell>;

  if (paid) return (
    <Shell>
      <Icon tone="ok"><CheckCircle2 className="h-10 w-10" /></Icon>
      <h1 className="mt-6 text-center text-3xl font-bold">Thank you! 🎉</h1>
      <p className="mt-3 text-center text-muted-foreground">Your enrollment is complete. You can start learning now.</p>
      {o && <Summary o={o} />}
      <div className="mt-8 grid gap-3 sm:grid-cols-2">
        {slug ? <Button asChild size="lg"><Link to="/learn/$slug" params={{ slug }}>Start your learning</Link></Button> : null}
        <Button asChild size="lg" variant="outline"><Link to="/dashboard">Go to dashboard</Link></Button>
      </div>
    </Shell>
  );

  if (pending) return (
    <Shell>
      <Icon tone="wait"><Clock className="h-10 w-10" /></Icon>
      <h1 className="mt-6 text-center text-2xl font-bold">{exhausted ? "Payment confirmation is taking longer" : "Payment is being confirmed"}</h1>
      <p className="mt-3 text-center text-muted-foreground">{exhausted ? "Your payment is still unconfirmed. If money was deducted, do not pay again. Check again or contact support with your order number." : "We are checking with your payment provider automatically. Access opens after confirmation. Please do not pay again while we check."}</p>
      {m.isError && <p role="alert" className="mt-3 text-center text-sm text-muted-foreground">We could not complete the latest check. Your payment status has not been changed.</p>}
      {o && <Summary o={o} />}
      <div className="mt-8 grid gap-3 sm:grid-cols-2">
        <Button size="lg" onClick={() => m.mutate()} disabled={m.isPending}><RefreshCw className={`h-4 w-4 ${m.isPending ? "animate-spin" : ""}`} />Check again</Button>
        <Button asChild size="lg" variant="outline"><Link to="/dashboard">Go to dashboard</Link></Button>
      </div>
      {exhausted && <Button asChild variant="link" className="mt-3 w-full"><Link to="/contact">Contact support</Link></Button>}
    </Shell>
  );

  if (q.isError || !o || !["failed", "cancelled", "refunded"].includes(o.status)) return (
    <Shell>
      <Icon tone="wait"><Clock className="h-10 w-10" /></Icon>
      <h1 className="mt-6 text-center text-2xl font-bold">Payment status unavailable</h1>
      <p className="mt-3 text-center text-muted-foreground">We cannot confirm this payment yet. If money was deducted, do not pay again. Contact support with your order number.</p>
      <div className="mt-8 grid gap-3 sm:grid-cols-2">
        {order && <Button size="lg" onClick={() => q.refetch()} disabled={q.isFetching}><RefreshCw className="h-4 w-4" />Check again</Button>}
        <Button asChild size="lg" variant="outline"><Link to="/contact">Contact support</Link></Button>
      </div>
    </Shell>
  );

  return (
    <Shell>
      <Icon tone="bad"><XCircle className="h-10 w-10" /></Icon>
      <h1 className="mt-6 text-center text-2xl font-bold">{o.status === "refunded" ? "Payment refunded" : "Payment unsuccessful"}</h1>
      <p className="mt-3 text-center text-muted-foreground">{o.status === "refunded" ? "This order has been marked as refunded. Contact support if you need help." : "This order was not completed. If your account was charged, contact support before trying again."}</p>
      {o && <Summary o={o} />}
      <div className="mt-8 grid gap-3 sm:grid-cols-2">
        {slug ? <Button asChild size="lg"><Link to="/checkout/$slug" params={{ slug }}>Try again</Link></Button> : <Button asChild size="lg"><Link to="/courses">Browse courses</Link></Button>}
        <Button asChild size="lg" variant="outline"><Link to="/contact">Contact support</Link></Button>
      </div>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="dark relative min-h-[70vh] overflow-hidden bg-background px-4 py-16 text-foreground">
      <div className="pointer-events-none absolute inset-0 bg-glow opacity-70" />
      <div className="glass relative mx-auto max-w-lg rounded-3xl p-8 sm:p-10">{children}</div>
    </div>
  );
}

function Icon({ tone, children }: { tone: "ok" | "bad" | "wait"; children: React.ReactNode }) {
  const c = tone === "bad" ? "bg-destructive/15 text-destructive" : "bg-primary/15 text-primary";
  return <div className={`mx-auto flex h-20 w-20 items-center justify-center rounded-full ${c}`}>{children}</div>;
}

function Summary({ o }: { o: { order_number: string; item_title: string; amount: number } }) {
  return (
    <dl className="mt-6 space-y-2 rounded-2xl border border-border p-4 text-sm">
      <div className="flex justify-between gap-4"><dt className="text-muted-foreground">Order</dt><dd className="font-mono">{o.order_number}</dd></div>
      <div className="flex justify-between gap-4"><dt className="text-muted-foreground">Course</dt><dd className="text-right">{o.item_title}</dd></div>
      <div className="flex justify-between gap-4"><dt className="text-muted-foreground">Amount</dt><dd className="font-semibold">{formatBdt(o.amount)}</dd></div>
    </dl>
  );
}
