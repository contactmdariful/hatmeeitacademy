import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { decideRefund, payq, recheckOrder } from "@/lib/payments.functions";
import { myAccessQuery } from "@/lib/access.functions";
import { formatBdt } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/admin/payments")({
  head: () => ({ meta: [{ title: "Payments — Hatmee Admin" }, { name: "robots", content: "noindex" }, { name: "description", content: "Manage payments at Hatmee IT Academy." }, { property: "og:title", content: "Payments — Hatmee Admin" }, { property: "og:description", content: "Manage payments at Hatmee IT Academy." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  loader: ({ context }) => Promise.all([context.queryClient.ensureQueryData(payq.adminOrders()), context.queryClient.ensureQueryData(payq.gateways())]),
  component: PaymentsPage,
});

const STATUSES = ["all", "paid", "pending", "failed", "cancelled", "refunded"];

function PaymentsPage() {
  const [status, setStatus] = useState("all");
  const { data: me } = useSuspenseQuery(myAccessQuery());
  const { data: gw } = useSuspenseQuery(payq.gateways());
  const canRefund = me.permissions.includes("payments.refund");
  const list = useQuery(payq.adminOrders(status === "all" ? undefined : status));
  const qc = useQueryClient();
  const refresh = () => { qc.invalidateQueries({ queryKey: ["admin"] }); qc.invalidateQueries({ queryKey: ["me"] }); };
  const recheck = useServerFn(recheckOrder);
  const rc = useMutation({
    mutationFn: (n: string) => recheck({ data: { orderNumber: n } }),
    onSuccess: (r) => { toast.success(`Status: ${r.status}`); refresh(); },
    onError: (e: Error) => toast.error(e.message),
  });
  const [refund, setRefund] = useState<any>(null);
  const rows = list.data ?? [];
  const pendingRefunds = rows.filter((o) => (o.refund_requests ?? []).some((r: any) => r.status === "pending"));

  return (
    <div className="max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Payments</h1>
        <p className="text-sm text-muted-foreground">
          bKash: {gw.bkash ? "connected" : "not connected"} · PayStation: {gw.paystation ? "connected" : "not connected"}. Orders are marked paid only after the gateway confirms.
        </p>
      </div>
      {pendingRefunds.length > 0 && (
        <div className="rounded-lg border border-primary/40 bg-primary-soft p-4 text-sm">{pendingRefunds.length} refund request(s) waiting for review.</div>
      )}
      <Select value={status} onValueChange={setStatus}>
        <SelectTrigger className="max-w-xs capitalize"><SelectValue /></SelectTrigger>
        <SelectContent>{STATUSES.map((s) => <SelectItem key={s} value={s} className="capitalize">{s}</SelectItem>)}</SelectContent>
      </Select>
      <div className="divide-y divide-border rounded-lg border border-border">
        {rows.length === 0 && <p className="p-6 text-center text-sm text-muted-foreground">No orders.</p>}
        {rows.map((o) => {
          const req = (o.refund_requests ?? []).find((r: any) => r.status === "pending");
          const paid = (o.payment_attempts ?? []).find((a: any) => a.status === "success");
          return (
            <div key={o.id} className="flex flex-wrap items-center gap-3 p-4 text-sm">
              <div className="min-w-48 flex-1">
                <p className="font-medium">{o.item_title}</p>
                <p className="text-xs text-muted-foreground">{o.order_number} · {o.student?.full_name} · {o.student?.email ?? o.student?.phone}</p>
                <p className="text-xs text-muted-foreground">{new Date(o.created_at).toLocaleString()} · {o.gateway}{paid?.trx_id ? ` · TrxID ${paid.trx_id}` : ""}</p>
              </div>
              <span className="font-semibold">{formatBdt(o.amount)}</span>
              <Badge variant={o.status === "paid" ? "default" : o.status === "pending" ? "secondary" : "outline"} className="capitalize">{o.status}</Badge>
              {o.status === "pending" && <Button size="sm" variant="outline" disabled={rc.isPending} onClick={() => rc.mutate(o.order_number)}>Re-check</Button>}
              {req && canRefund && <Button size="sm" onClick={() => setRefund({ order: o, req })}>Review refund</Button>}
            </div>
          );
        })}
      </div>
      {refund && <RefundDialog data={refund} onClose={() => setRefund(null)} onDone={refresh} />}
    </div>
  );
}

function RefundDialog({ data, onClose, onDone }: { data: any; onClose: () => void; onDone: () => void }) {
  const [note, setNote] = useState("");
  const [ref, setRef] = useState("");
  const decide = useServerFn(decideRefund);
  const isBkash = data.order.gateway === "bkash";
  const m = useMutation({
    mutationFn: (approve: boolean) => decide({ data: { requestId: data.req.id, approve, note, manualRefundRef: ref || undefined } }),
    onSuccess: (r) => { toast.success(r.status === "refunded" ? "Refunded and course access removed" : "Request declined"); onDone(); onClose(); },
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>Refund {formatBdt(data.order.amount)} — {data.order.order_number}</DialogTitle></DialogHeader>
        <p className="text-sm"><span className="text-muted-foreground">Reason:</span> {data.req.reason}</p>
        <p className="text-xs text-muted-foreground">
          {isBkash ? "Approving sends the refund to the student's bKash account immediately." : "PayStation has no refund API: refund in the PayStation merchant panel first, then enter its reference here."}
        </p>
        {!isBkash && <Input placeholder="PayStation refund reference" value={ref} onChange={(e) => setRef(e.target.value)} />}
        <Textarea placeholder="Note to student (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
        <div className="flex justify-end gap-2">
          <Button variant="ghost" disabled={m.isPending} onClick={() => m.mutate(false)}>Decline</Button>
          <Button disabled={m.isPending || (!isBkash && !ref.trim())} onClick={() => confirm("Refund this payment and remove course access?") && m.mutate(true)}>{m.isPending ? "Working…" : "Approve refund"}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
