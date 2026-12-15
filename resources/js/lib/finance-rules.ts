// Pure finance/reporting rules (no I/O) — unit tested in finance-rules.test.ts.

export type OrderRow = {
  order_number: string; item_title: string; amount: number | string; status: string; gateway: string;
  created_at: string; paid_at: string | null; refunded_at: string | null;
  attempts?: { status: string; amount: number | string; trx_id: string | null; verified_at?: string | null }[];
};
export type AdjustmentRow = { kind: "income" | "expense" | "correction"; amount: number | string };
export type PayoutRow = { status: "pending" | "approved" | "paid" | "void"; amount: number | string };

const n = (v: number | string) => Math.round(Number(v) * 100) / 100;
const r2 = (v: number) => Math.round(v * 100) / 100;
export const verifiedOrder = (o: OrderRow) => (o.attempts ?? []).some((a) => a.status === "success" && !!a.verified_at && !!a.trx_id && n(a.amount) === n(o.amount));

/** Signed effect of an adjustment on net income: expenses always reduce, income always adds, corrections keep their sign. */
export function adjustmentEffect(a: AdjustmentRow): number {
  const v = n(a.amount);
  if (a.kind === "expense") return -Math.abs(v);
  if (a.kind === "income") return Math.abs(v);
  return v;
}

export function summarize(orders: OrderRow[], adjustments: AdjustmentRow[], payouts: PayoutRow[]) {
  let gross = 0, refunded = 0, paidCount = 0, refundCount = 0;
  for (const o of orders) {
    if (!verifiedOrder(o)) continue;
    if (o.status === "paid") { gross += n(o.amount); paidCount++; }
    if (o.status === "refunded") { gross += n(o.amount); refunded += n(o.amount); refundCount++; }
  }
  const adjustmentsNet = adjustments.reduce((s, a) => s + adjustmentEffect(a), 0);
  const payoutsPaid = payouts.filter((p) => p.status === "paid").reduce((s, p) => s + n(p.amount), 0);
  const payoutsPending = payouts.filter((p) => p.status === "pending" || p.status === "approved").reduce((s, p) => s + n(p.amount), 0);
  const netSales = gross - refunded;
  return {
    gross: r2(gross), refunded: r2(refunded), netSales: r2(netSales), paidCount, refundCount,
    adjustmentsNet: r2(adjustmentsNet), payoutsPaid: r2(payoutsPaid), payoutsPending: r2(payoutsPending),
    bottomLine: r2(netSales + adjustmentsNet - payoutsPaid),
  };
}

export type ReconIssue = { order_number: string; problem: string };

/** Flags orders whose status disagrees with verified gateway attempts. */
export function reconcile(orders: OrderRow[]): ReconIssue[] {
  const out: ReconIssue[] = [];
  for (const o of orders) {
    const ok = (o.attempts ?? []).filter((a) => a.status === "success");
    const settled = o.status === "paid" || o.status === "refunded";
    if (settled && ok.length === 0) out.push({ order_number: o.order_number, problem: "Marked paid but no verified gateway payment" });
    if (!settled && ok.length > 0) out.push({ order_number: o.order_number, problem: `Gateway confirmed payment but order is ${o.status}` });
    if (ok.length > 1) out.push({ order_number: o.order_number, problem: "More than one successful payment" });
    for (const a of ok) if (n(a.amount) !== n(o.amount)) out.push({ order_number: o.order_number, problem: `Paid amount ${n(a.amount)} differs from order ${n(o.amount)}` });
    if (settled && ok.length > 0 && ok.some((a) => !a.trx_id)) out.push({ order_number: o.order_number, problem: "Payment missing transaction ID" });
  }
  return out;
}

/** Revenue per Dhaka calendar day (UTC+6), counting the day the money arrived. */
export function dailyRevenue(orders: OrderRow[]): { day: string; amount: number }[] {
  const m = new Map<string, number>();
  for (const o of orders) {
    if (!verifiedOrder(o) || (o.status !== "paid" && o.status !== "refunded") || !o.paid_at) continue;
    const day = new Date(new Date(o.paid_at).getTime() + 6 * 3600_000).toISOString().slice(0, 10);
    m.set(day, (m.get(day) ?? 0) + n(o.amount));
  }
  return [...m.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([day, amount]) => ({ day, amount: r2(amount) }));
}

export function revenueByItem(orders: OrderRow[]) {
  const m = new Map<string, { title: string; count: number; amount: number }>();
  for (const o of orders) {
    if (o.status !== "paid" || !verifiedOrder(o)) continue;
    const e = m.get(o.item_title) ?? { title: o.item_title, count: 0, amount: 0 };
    e.count++; e.amount = r2(e.amount + n(o.amount)); m.set(o.item_title, e);
  }
  return [...m.values()].sort((a, b) => b.amount - a.amount);
}

/** RFC 4180 CSV; also neutralises spreadsheet formula injection. */
export function toCsv(rows: Record<string, unknown>[]): string {
  if (rows.length === 0) return "";
  const cols = Object.keys(rows[0]!);
  const cell = (v: unknown) => {
    let s = v == null ? "" : String(v);
    if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = "'" + s;
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [cols.join(","), ...rows.map((r) => cols.map((c) => cell(r[c])).join(","))].join("\r\n");
}
