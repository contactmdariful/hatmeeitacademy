import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { CheckCircle2, Clock, Download, RotateCcw, Search, Undo2, Wallet, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { decideRefund, payq, recheckOrder } from "@/lib/payments.functions";
import { myAccessQuery } from "@/lib/access.functions";
import { formatBdt } from "@/lib/format";
import { UnfinishedOrders } from "@/components/admin/UnfinishedOrders";

export const Route = createFileRoute("/_authenticated/admin/payments")({
  head: () => ({ meta: [{ title: "Orders & payments — Hatmee Admin" }, { name: "robots", content: "noindex" }] }),
  loader: ({ context }) => Promise.all([context.queryClient.ensureQueryData(payq.adminOrders()), context.queryClient.ensureQueryData(payq.gateways()), context.queryClient.ensureQueryData(payq.orderSummary())]),
  component: PaymentsPage,
});

const TABS: Array<[string, string]> = [["all", "All"], ["pending", "Pending"], ["paid", "Paid"], ["failed", "Failed"], ["cancelled", "Cancelled"], ["refunded", "Refunded"], ["refund", "Refund requests"], ["unfinished", "Unfinished"]];
const PAGE = 25;
const tone = (s: string) => s === "paid" ? "v5-up" : s === "pending" ? "k-am v5-soft" : s === "refunded" ? "k-pu v5-soft" : "v5-down";
const when = (s: string) => new Date(String(s).includes("T") ? s : String(s).replace(" ", "T") + "Z").toLocaleString();

function PaymentsPage() {
  const [tab, setTab] = useState("all");
  const [search, setSearch] = useState("");
  const [gateway, setGateway] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<any>(null);
  const [refund, setRefund] = useState<any>(null);
  const { data: me } = useSuspenseQuery(myAccessQuery());
  const { data: gw } = useSuspenseQuery(payq.gateways());
  const { data: sum } = useSuspenseQuery(payq.orderSummary());
  const canRefund = me.permissions.includes("payments.refund");
  const filters = { status: tab === "unfinished" ? undefined : tab === "all" ? undefined : tab, search: search.trim() || undefined, gateway: gateway === "all" ? undefined : gateway, from: from || undefined, to: to || undefined };
  const list = useQuery({ ...payq.adminOrders(filters), enabled: tab !== "unfinished", placeholderData: (p) => p });
  const qc = useQueryClient();
  const refresh = () => { qc.invalidateQueries({ queryKey: ["admin"] }); qc.invalidateQueries({ queryKey: ["me"] }); };
  const recheck = useServerFn(recheckOrder);
  const rc = useMutation({ mutationFn: (n: string) => recheck({ data: { orderNumber: n } }), onSuccess: (r) => { toast.success(`Status: ${r.status}`); refresh(); }, onError: (e: Error) => toast.error(e.message) });
  const rows = (list.data ?? []) as any[];
  const pages = Math.max(1, Math.ceil(rows.length / PAGE));
  const shown = useMemo(() => rows.slice((page - 1) * PAGE, page * PAGE), [rows, page]);
  const change = (fn: () => void) => { fn(); setPage(1); };
  const csv = () => {
    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const lines = [["Order", "Date", "Student", "Contact", "Item", "Amount", "Gateway", "Status", "TrxID"].join(","), ...rows.map((o) => [o.order_number, o.created_at, o.student?.full_name, o.student?.email ?? o.student?.phone, o.item_title, o.amount, o.gateway, o.status, (o.payment_attempts ?? []).find((a: any) => a.status === "success")?.trx_id].map(esc).join(","))];
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["\ufeff" + lines.join("\n")], { type: "text/csv" }));
    a.download = `orders-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
  };
  const kpis = [
    { k: "k-gr", icon: Wallet, label: "Revenue · last 30 days", v: formatBdt(sum.revenue30), sub: `${sum.paid30} paid orders` },
    { k: "k-am", icon: Clock, label: "Pending now", v: String(sum.pendingNow), sub: "waiting for payment" },
    { k: "k-rd", icon: XCircle, label: "Failed / cancelled · 30 days", v: String(sum.failed30), sub: `${sum.orders30} orders in total` },
    { k: "k-pu", icon: Undo2, label: "Refund requests", v: String(sum.refundRequests), sub: `${sum.refunded30} refunded · ${formatBdt(sum.refundedAmount30)}` },
  ];
  return (
    <div className="max-w-[1440px] space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Orders & payments</h1>
          <p className="text-sm text-muted-foreground">bKash: {gw.bkash ? "connected" : "not connected"} · PayStation: {gw.paystation ? "connected" : "not connected"}. An order is marked paid only after the gateway confirms.</p>
        </div>
        {tab !== "unfinished" && <Button variant="outline" onClick={csv} disabled={!rows.length}><Download />Export CSV</Button>}
      </div>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {kpis.map((c) => <div key={c.label} className={`v5-kpi ${c.k} p-4`}><span className="v5-chip h-10 w-10"><c.icon className="h-5 w-5" /></span><p className="mt-3 text-xs font-bold text-muted-foreground">{c.label}</p><p className="mt-0.5 text-2xl font-extrabold">{c.v}</p><p className="text-xs font-semibold text-muted-foreground">{c.sub}</p></div>)}
      </div>
      <div role="tablist" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [&>button]:shrink-0 [&>button]:whitespace-nowrap">
        {TABS.map(([id, label]) => <button key={id} role="tab" aria-selected={tab === id} onClick={() => change(() => setTab(id))} className={`rounded-full px-4 py-2 text-sm font-bold transition ${tab === id ? "bg-gradient-to-br from-[#FF8A2A] to-[#FF5B14] text-white shadow" : "border border-border bg-card text-muted-foreground hover:text-[#E24E0B]"}`}>{label}{id === "refund" && sum.refundRequests ? <span className="ml-1.5 rounded-full bg-white/30 px-1.5 text-[11px]">{sum.refundRequests}</span> : null}</button>)}
      </div>
      {tab === "unfinished" ? <UnfinishedOrders /> : <>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-[1fr_160px_160px_170px]">
          <div className="relative"><Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground" /><Input aria-label="Search orders" className="pl-9" placeholder="Search order no., student, phone, email, TrxID…" value={search} onChange={(e) => change(() => setSearch(e.target.value))} /></div>
          <Input type="date" aria-label="From date" value={from} onChange={(e) => change(() => setFrom(e.target.value))} />
          <Input type="date" aria-label="To date" value={to} onChange={(e) => change(() => setTo(e.target.value))} />
          <Select value={gateway} onValueChange={(v) => change(() => setGateway(v))}><SelectTrigger aria-label="Gateway"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All gateways</SelectItem><SelectItem value="bkash">bKash</SelectItem><SelectItem value="paystation">PayStation</SelectItem><SelectItem value="manual">Manual</SelectItem></SelectContent></Select>
        </div>
        <div className="v5-card overflow-x-auto"><table className="v5-table w-full min-w-[900px] text-left"><thead><tr>{["Order", "Student", "Item", "Amount", "Gateway", "Status", "Date", ""].map((h) => <th key={h}>{h}</th>)}</tr></thead><tbody>
          {!shown.length && <tr><td colSpan={8} className="!py-12 text-center text-muted-foreground">{list.isLoading ? "Loading…" : "No orders match these filters."}</td></tr>}
          {shown.map((o) => {
            const req = (o.refund_requests ?? []).find((r: any) => r.status === "pending");
            return <tr key={o.id} className="cursor-pointer" onClick={() => setOpen(o)}>
              <td className="font-extrabold">{o.order_number}</td>
              <td><p className="font-bold">{o.student?.full_name ?? "—"}</p><p className="text-xs font-semibold text-muted-foreground">{o.student?.phone || o.student?.email}</p></td>
              <td className="max-w-[260px] truncate">{o.item_title}</td>
              <td className="font-extrabold">{formatBdt(o.amount)}</td>
              <td className="capitalize">{o.gateway}</td>
              <td><span className={`v5-pill capitalize ${tone(o.status)}`}>{o.status}</span>{req && <span className="v5-pill k-pu v5-soft ml-1">refund asked</span>}</td>
              <td className="whitespace-nowrap text-xs">{when(o.created_at)}</td>
              <td onClick={(e) => e.stopPropagation()}><div className="flex gap-1">{o.status === "pending" && <Button size="sm" variant="outline" disabled={rc.isPending} onClick={() => rc.mutate(o.order_number)}><RotateCcw />Re-check</Button>}{req && canRefund && <Button size="sm" onClick={() => setRefund({ order: o, req })}>Review refund</Button>}</div></td>
            </tr>;
          })}
        </tbody></table></div>
        <div className="flex items-center justify-between gap-3 text-sm"><p>{rows.length} orders · page {page} of {pages}{rows.length >= 500 ? " (showing the newest 500 — narrow the dates)" : ""}</p><div className="flex gap-2"><Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button><Button variant="outline" size="sm" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</Button></div></div>
      </>}
      {open && <OrderDialog o={open} canRefund={canRefund} onClose={() => setOpen(null)} onRecheck={() => rc.mutate(open.order_number)} onRefund={(req: any) => { setRefund({ order: open, req }); setOpen(null); }} />}
      {refund && <RefundDialog data={refund} onClose={() => setRefund(null)} onDone={refresh} />}
    </div>
  );
}

function OrderDialog({ o, canRefund, onClose, onRecheck, onRefund }: { o: any; canRefund: boolean; onClose: () => void; onRecheck: () => void; onRefund: (req: any) => void }) {
  const attempts = [...(o.payment_attempts ?? [])].sort((a: any, b: any) => String(a.created_at).localeCompare(String(b.created_at)));
  const req = (o.refund_requests ?? []).find((r: any) => r.status === "pending");
  const events = [
    { t: o.created_at, text: "Order created" },
    ...attempts.map((a: any) => ({ t: a.verified_at || a.created_at, text: `Payment attempt via ${a.gateway} — ${a.status}${a.trx_id ? ` · TrxID ${a.trx_id}` : ""}` })),
    ...(o.paid_at ? [{ t: o.paid_at, text: "Marked paid — course access granted" }] : []),
    ...(o.refund_requests ?? []).map((r: any) => ({ t: r.created_at, text: `Refund request (${r.status}): ${r.reason}` })),
    ...(o.refunded_at ? [{ t: o.refunded_at, text: "Refunded — access removed" }] : []),
  ].sort((a, b) => String(a.t).localeCompare(String(b.t)));
  const row = (k: string, v: any) => v ? <div className="flex justify-between gap-4 border-b border-border py-2 text-sm"><span className="text-muted-foreground">{k}</span><span className="text-right font-semibold">{v}</span></div> : null;
  return <Dialog open onOpenChange={(x) => !x && onClose()}><DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
    <DialogHeader><DialogTitle>{o.order_number} <span className={`v5-pill ml-2 capitalize ${tone(o.status)}`}>{o.status}</span></DialogTitle></DialogHeader>
    <div>
      {row("Item", o.item_title)}{row("Student", o.student?.full_name)}{row("Phone", o.student?.phone)}{row("Email", o.student?.email)}
      {row("Amount", formatBdt(o.amount))}{o.original_amount && o.original_amount !== o.amount ? row("List price", formatBdt(o.original_amount)) : null}{o.discount_amount ? row("Discount", `${formatBdt(o.discount_amount)}${o.coupon_code ? ` (${o.coupon_code})` : ""}`) : null}
      {row("Gateway", <span className="capitalize">{o.gateway}</span>)}
    </div>
    <div><p className="mb-2 text-sm font-bold">Timeline</p><ol className="space-y-2 border-l-2 border-[#FFD9BF] pl-4">{events.map((e, i) => <li key={i} className="text-sm"><p className="font-semibold">{e.text}</p><p className="text-xs text-muted-foreground">{when(e.t)}</p></li>)}</ol></div>
    <div className="flex flex-wrap justify-end gap-2">
      {o.status === "pending" && <Button variant="outline" onClick={onRecheck}><RotateCcw />Re-check with gateway</Button>}
      {req && canRefund && <Button onClick={() => onRefund(req)}><CheckCircle2 />Review refund</Button>}
      {o.student?.full_name && o.user_id && <Button variant="ghost" asChild><a href={`/admin/students/${o.user_id}`}>Open student</a></Button>}
    </div>
  </DialogContent></Dialog>;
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
