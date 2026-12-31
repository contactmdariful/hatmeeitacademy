import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { addAdjustment, exportFinanceCsv, finq } from "@/lib/finance.functions";
import { formatBdt } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/admin/finance")({
  head: () => ({ meta: [{ title: "Finance & reports — Hatmee Admin" }, { name: "robots", content: "noindex" }, { name: "description", content: "Manage finance at Hatmee IT Academy." }, { property: "og:title", content: "Finance & reports — Hatmee Admin" }, { property: "og:description", content: "Manage finance at Hatmee IT Academy." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: FinancePage,
});

const dhakaToday = () => new Date(Date.now() + 6 * 3600_000).toISOString().slice(0, 10);
const daysAgo = (n: number) => new Date(Date.now() + 6 * 3600_000 - n * 86400_000).toISOString().slice(0, 10);

function FinancePage() {
  const [from, setFrom] = useState(daysAgo(29));
  const [to, setTo] = useState(dhakaToday());
  const q = useQuery(finq.report(from, to));
  const exp = useServerFn(exportFinanceCsv);
  const download = useMutation({
    mutationFn: (kind: "orders" | "adjustments" | "payouts") => exp({ data: { from, to, kind } }),
    onSuccess: (r) => {
      if (!r.csv) { toast.info("Nothing to export for these dates."); return; }
      const url = URL.createObjectURL(new Blob(["\uFEFF" + r.csv], { type: "text/csv;charset=utf-8" }));
      const a = document.createElement("a"); a.href = url; a.download = r.filename; a.click(); URL.revokeObjectURL(url);
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const d = q.data;
  const max = Math.max(1, ...(d?.daily ?? []).map((x) => x.amount));

  return (
    <div className="max-w-[1440px] space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Finance & reports</h1>
        <p className="text-sm text-muted-foreground">Figures come only from gateway-verified orders, recorded adjustments and mentor payouts. Dates use Dhaka time.</p>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <div><Label>From</Label><Input type="date" value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} /></div>
        <div><Label>To</Label><Input type="date" value={to} min={from} onChange={(e) => e.target.value && setTo(e.target.value)} /></div>
        {[7, 30, 90].map((n) => <Button key={n} variant="outline" size="sm" onClick={() => { setFrom(daysAgo(n - 1)); setTo(dhakaToday()); }}>Last {n} days</Button>)}
        {d?.canExport && (
          <div className="ml-auto flex flex-wrap gap-2">
            {(["orders", "adjustments", "payouts"] as const).map((k) => (
              <Button key={k} size="sm" variant="secondary" disabled={download.isPending} onClick={() => download.mutate(k)}><Download className="mr-1 h-4 w-4" />{k} CSV</Button>
            ))}
          </div>
        )}
      </div>
      {q.isError && <p className="text-sm text-destructive">{(q.error as Error).message}</p>}
      {!d ? <p className="text-sm text-muted-foreground">Loading…</p> : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="Gross sales" value={formatBdt(d.summary.gross)} sub={`${d.summary.paidCount + d.summary.refundCount} paid orders`} />
            <Stat label="Refunded" value={formatBdt(d.summary.refunded)} sub={`${d.summary.refundCount} refunds`} />
            <Stat label="Adjustments" value={formatBdt(d.summary.adjustmentsNet)} sub="income − expenses ± corrections" />
            <Stat label="Mentor payouts paid" value={formatBdt(d.summary.payoutsPaid)} sub={`${formatBdt(d.summary.payoutsPending)} still pending`} />
          </div>
          <Card><CardContent className="flex flex-wrap items-baseline justify-between gap-2 pt-6">
            <span className="text-sm text-muted-foreground">Net result for the period</span>
            <span className="text-3xl font-bold">{formatBdt(d.summary.bottomLine)}</span>
          </CardContent></Card>

          <Card>
            <CardHeader><CardTitle className="text-base">Daily revenue</CardTitle></CardHeader>
            <CardContent>
              {d.daily.length === 0 ? <p className="text-sm text-muted-foreground">No paid orders in this period.</p> : (
                <div className="flex h-40 items-end gap-1 overflow-x-auto">
                  {d.daily.map((x) => (
                    <div key={x.day} className="flex min-w-6 flex-1 flex-col items-center justify-end gap-1" title={`${x.day}: ${formatBdt(x.amount)}`}>
                      <div className="w-full rounded-t bg-primary" style={{ height: `${Math.max(4, (x.amount / max) * 100)}%` }} />
                      <span className="text-[10px] text-muted-foreground">{x.day.slice(5)}</span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader><CardTitle className="text-base">Top sellers</CardTitle></CardHeader>
              <CardContent className="space-y-2 text-sm">
                {d.byItem.length === 0 && <p className="text-muted-foreground">No sales yet.</p>}
                {d.byItem.slice(0, 10).map((i) => (
                  <div key={i.title} className="flex justify-between gap-3"><span className="truncate">{i.title} <span className="text-muted-foreground">× {i.count}</span></span><span className="font-medium">{formatBdt(i.amount)}</span></div>
                ))}
                <div className="border-t border-border pt-2 text-xs text-muted-foreground">
                  {d.byGateway.map((g) => <p key={g.gateway} className="capitalize">{g.gateway}: {formatBdt(g.netSales)} net</p>)}
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle className="text-base">Reconciliation</CardTitle></CardHeader>
              <CardContent className="space-y-2 text-sm">
                {d.issues.length === 0
                  ? <p className="text-muted-foreground">All orders match their verified gateway payments.</p>
                  : d.issues.map((i, k) => <div key={k} className="flex flex-wrap gap-2"><Badge variant="destructive">{i.order_number}</Badge><span>{i.problem}</span></div>)}
              </CardContent>
            </Card>
          </div>

          <Adjustments rows={d.adjustments} canAdjust={d.canAdjust} />
        </>
      )}
    </div>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub: string }) {
  return <Card><CardContent className="pt-6"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-1 text-2xl font-bold">{value}</p><p className="text-xs text-muted-foreground">{sub}</p></CardContent></Card>;
}

function Adjustments({ rows, canAdjust }: { rows: any[]; canAdjust: boolean }) {
  const qc = useQueryClient();
  const add = useServerFn(addAdjustment);
  const [f, setF] = useState({ kind: "expense", amount: "", reason: "", orderNumber: "", occurredOn: dhakaToday() });
  const m = useMutation({
    mutationFn: () => add({ data: { kind: f.kind as any, amount: Number(f.amount), reason: f.reason, orderNumber: f.orderNumber || undefined, occurredOn: f.occurredOn } }),
    onSuccess: () => { toast.success("Adjustment recorded"); setF({ ...f, amount: "", reason: "", orderNumber: "" }); qc.invalidateQueries({ queryKey: ["admin"] }); },
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">Adjustments</CardTitle><p className="text-xs text-muted-foreground">Manual income, expenses and corrections. Entries are permanent and logged — fix mistakes with a new correction.</p></CardHeader>
      <CardContent className="space-y-4">
        {canAdjust && (
          <form className="grid gap-3 sm:grid-cols-6" onSubmit={(e) => { e.preventDefault(); m.mutate(); }}>
            <Select value={f.kind} onValueChange={(v) => setF({ ...f, kind: v })}>
              <SelectTrigger className="sm:col-span-1"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="expense">Expense</SelectItem><SelectItem value="income">Income</SelectItem><SelectItem value="correction">Correction</SelectItem></SelectContent>
            </Select>
            <Input className="sm:col-span-1" type="number" step="0.01" placeholder="Amount ৳" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} required />
            <Input className="sm:col-span-1" type="date" value={f.occurredOn} onChange={(e) => setF({ ...f, occurredOn: e.target.value })} required />
            <Input className="sm:col-span-1" placeholder="Order no. (optional)" value={f.orderNumber} onChange={(e) => setF({ ...f, orderNumber: e.target.value })} />
            <Textarea className="sm:col-span-2 min-h-10" placeholder="Reason (required)" value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} required minLength={5} />
            <Button type="submit" className="sm:col-span-6 sm:w-fit" disabled={m.isPending}>Record adjustment</Button>
          </form>
        )}
        <div className="divide-y divide-border rounded-md border border-border text-sm">
          {rows.length === 0 && <p className="p-4 text-center text-muted-foreground">No adjustments in this period.</p>}
          {rows.map((a) => (
            <div key={a.id} className="flex flex-wrap items-center gap-3 p-3">
              <Badge variant="outline" className="capitalize">{a.kind}</Badge>
              <span className="text-muted-foreground">{a.occurred_on}</span>
              <span className="flex-1">{a.reason}{a.order?.order_number ? ` · ${a.order.order_number}` : ""}</span>
              <span className="font-medium">{a.kind === "expense" ? "−" : ""}{formatBdt(Math.abs(Number(a.amount)) * (a.kind === "correction" && Number(a.amount) < 0 ? -1 : 1))}</span>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
