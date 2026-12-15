import { createServerFn } from "@tanstack/react-start";
import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { dailyRevenue, reconcile, revenueByItem, summarize, toCsv, verifiedOrder } from "./finance-rules";

type Ctx = { supabase: any; userId: string };
async function can(ctx: Ctx, key: string) {
  const { data } = await ctx.supabase.rpc("has_permission", { _user_id: ctx.userId, _permission: key });
  return !!data;
}
async function requirePermission(ctx: Ctx, key: string) {
  if (!(await can(ctx, key))) throw new Error("You do not have permission for this action.");
}
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const range = z.object({ from: day, to: day }).refine((r) => r.from <= r.to, "Start date must be before end date");
// Dhaka (UTC+6) day boundaries.
const startOf = (d: string) => new Date(`${d}T00:00:00+06:00`).toISOString();
const endOf = (d: string) => new Date(new Date(`${d}T00:00:00+06:00`).getTime() + 86400_000).toISOString();

async function loadFinance(from: string, to: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const [orders, adj, pay] = await Promise.all([
    supabaseAdmin.from("orders")
      .select("id, order_number, item_title, amount, status, gateway, created_at, paid_at, refunded_at, student:profiles(full_name, email, phone), attempts:payment_attempts(status, amount, trx_id, verified_at)")
      .gte("created_at", startOf(from)).lt("created_at", endOf(to)).order("created_at", { ascending: false }).limit(5000),
    supabaseAdmin.from("finance_adjustments").select("*, order:orders(order_number)")
      .gte("occurred_on", from).lte("occurred_on", to).order("occurred_on", { ascending: false }),
    supabaseAdmin.from("mentor_payouts").select("*, mentor:mentors(name), course:courses(title)")
      .lte("period_start", to).gte("period_end", from).order("period_start", { ascending: false }),
  ]);
  if (orders.error || adj.error || pay.error) throw new Error("Could not load finance data");
  return { orders: (orders.data ?? []) as any[], adjustments: (adj.data ?? []) as any[], payouts: (pay.data ?? []) as any[] };
}

export const getFinanceReport = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => range.parse(i))
  .handler(async ({ data, context }) => {
    await requirePermission(context, "reports.view");
    const f = await loadFinance(data.from, data.to);
    return {
      summary: summarize(f.orders, f.adjustments, f.payouts),
      daily: dailyRevenue(f.orders),
      byItem: revenueByItem(f.orders),
      issues: reconcile(f.orders),
      byGateway: ["bkash", "paystation"].map((g) => ({ gateway: g, ...summarize(f.orders.filter((o) => o.gateway === g), [], []) })),
      adjustments: f.adjustments,
      canExport: await can(context, "reports.export"),
      canAdjust: await can(context, "payments.adjust"),
    };
  });

export const exportFinanceCsv = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ from: day, to: day, kind: z.enum(["orders", "adjustments", "payouts"]) }).parse(i))
  .handler(async ({ data, context }) => {
    await requirePermission(context, "reports.export");
    const f = await loadFinance(data.from, data.to);
    const rows = data.kind === "orders"
      ? f.orders.map((o) => ({ order: o.order_number, created_at: o.created_at, paid_at: o.paid_at ?? "", item: o.item_title, student: o.student?.full_name ?? "", contact: o.student?.email ?? o.student?.phone ?? "", gateway: o.gateway, status: o.status, amount: o.amount, trx_id: (o.attempts ?? []).find((a: any) => a.status === "success")?.trx_id ?? "" }))
      : data.kind === "adjustments"
        ? f.adjustments.map((a) => ({ date: a.occurred_on, kind: a.kind, amount: a.amount, order: a.order?.order_number ?? "", reason: a.reason }))
        : f.payouts.map((p) => ({ mentor: p.mentor?.name ?? "", course: p.course?.title ?? "", period_start: p.period_start, period_end: p.period_end, amount: p.amount, basis: p.basis, status: p.status, paid_at: p.paid_at ?? "", reference: p.reference }));
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("audit_logs").insert({ actor_id: context.userId, action: "export", entity_type: data.kind, details: { from: data.from, to: data.to, rows: rows.length } });
    return { filename: `hatmee-${data.kind}-${data.from}-to-${data.to}.csv`, csv: toCsv(rows) };
  });

export const addAdjustment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({
    kind: z.enum(["income", "expense", "correction"]), amount: z.number().refine((v) => v !== 0 && Math.abs(v) < 1e9),
    reason: z.string().trim().min(5, "Give a reason (at least 5 characters)").max(1000),
    orderNumber: z.string().trim().max(40).optional(), occurredOn: day,
  }).parse(i))
  .handler(async ({ data, context }) => {
    await requirePermission(context, "payments.adjust");
    let order_id: string | null = null;
    if (data.orderNumber) {
      const { data: o } = await context.supabase.from("orders").select("id").eq("order_number", data.orderNumber).maybeSingle();
      if (!o) throw new Error("Order not found");
      order_id = o.id;
    }
    const { data: row, error } = await context.supabase.from("finance_adjustments")
      .insert({ kind: data.kind, amount: data.amount, reason: data.reason, order_id, occurred_on: data.occurredOn, created_by: context.userId })
      .select().single();
    if (error) throw new Error("Could not save adjustment");
    return row;
  });

// ---- Mentor compensation ----
export const listPayouts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requirePermission(context, "mentors.compensation.view");
    const [p, m, c] = await Promise.all([
      context.supabase.from("mentor_payouts").select("*, mentor:mentors(name), course:courses(title)").order("period_start", { ascending: false }).limit(500),
      context.supabase.from("mentors").select("id, name").order("name"),
      context.supabase.from("courses").select("id, title").order("title"),
    ]);
    return { payouts: (p.data ?? []) as any[], mentors: (m.data ?? []) as any[], courses: (c.data ?? []) as any[], canManage: await can(context, "mentors.compensation.manage") };
  });

export const savePayout = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({
    mentorId: z.string().uuid(), courseId: z.string().uuid().nullable(), periodStart: day, periodEnd: day,
    amount: z.number().min(0).max(1e9), basis: z.string().trim().max(300), note: z.string().trim().max(1000),
  }).refine((v) => v.periodStart <= v.periodEnd, "Period end must be after start").parse(i))
  .handler(async ({ data, context }) => {
    await requirePermission(context, "mentors.compensation.manage");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: row, error } = await supabaseAdmin.rpc("create_mentor_settlement", { _mentor: data.mentorId, ...(data.courseId ? { _course: data.courseId } : {}), _start: data.periodStart, _end: data.periodEnd, _amount: data.amount, _basis: data.basis, _note: data.note, _actor: context.userId });
    if (error) throw new Error(error.message);
    return row;
  });

export const setPayoutStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ id: z.string().uuid(), status: z.enum(["paid", "void", "approved"]), reference: z.string().trim().max(120).default("") }).parse(i))
  .handler(async ({ data, context }) => {
    await requirePermission(context, "mentors.compensation.manage");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: row, error } = await supabaseAdmin.rpc("transition_mentor_settlement", { _id: data.id, _status: data.status, _reference: data.reference, _actor: context.userId });
    if (error) throw new Error(error.message);
    return row;
  });

/** A mentor's own compensation (RLS limits rows to their mentor profile). */
export const myPayouts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: mentor } = await context.supabase.from("mentors").select("id").eq("user_id", context.userId).maybeSingle();
    if (!mentor) return [] as any[];
    const { data } = await context.supabase.from("mentor_payouts").select("id, period_start, period_end, amount, basis, status, paid_at, reference, course:courses(title)")
      .eq("mentor_id", mentor.id).neq("status", "void").order("period_start", { ascending: false });
    return (data ?? []) as any[];
  });

// ---- Operations overview ----
export const getOpsOverview = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    // Single permission read replaces six has_permission round trips.
    const { data: permRows, error: permErr } = await context.supabase.rpc("my_permissions");
    if (permErr) throw new Error("Could not verify your permissions.");
    const perms = new Set((permRows ?? []).map((p) => p.permission_key));
    if (!perms.has("dashboard.view")) throw new Error("You do not have permission for this action.");
    const { supabaseAdmin: a } = await import("@/integrations/supabase/client.server");
    const now = new Date().toISOString();
    const since30 = new Date(Date.now() - 30 * 86400_000).toISOString();
    const hourAgo = new Date(Date.now() - 3600_000).toISOString();
    const count = async (q: any) => { const { count: c } = await q; return c ?? 0; };
    const head = { count: "exact" as const, head: true };
    const [pay, sup, mem, stu, set] = ["payments.view", "support.view", "memberships.manage", "students.view", "settings.manage"].map((k) => perms.has(k));
    const out: Record<string, number | null> = {};
    const jobs: Promise<void>[] = [];
    const put = (k: string, p: Promise<number>) => jobs.push(p.then((v) => { out[k] = v; }));
    if (pay) {
      jobs.push((async () => {
        const { data } = await a.from("orders").select("amount,attempts:payment_attempts(status,amount,trx_id,verified_at)").eq("status", "paid").gte("paid_at", since30);
        out["revenue30"] = Math.round((data ?? []).filter((o:any)=>verifiedOrder(o)).reduce((s: number, o: any) => s + Number(o.amount), 0) * 100) / 100;
      })());
      put("paidOrders30", count(a.from("orders").select("id", head).in("status", ["paid", "refunded"]).gte("paid_at", since30)));
      put("pendingRefunds", count(a.from("refund_requests").select("id", head).eq("status", "pending")));
      put("stalePending", count(a.from("orders").select("id", head).eq("status", "pending").lt("created_at", hourAgo)));
    }
    if (sup) {
      put("openTickets", count(a.from("support_tickets").select("id", head).in("status", ["open", "waiting_customer"])));
      put("overdueTickets", count(a.from("support_tickets").select("id", head).eq("status", "open").is("first_response_at", null).lt("due_at", now)));
      put("unassignedTickets", count(a.from("support_tickets").select("id", head).eq("status", "open").is("assigned_to", null)));
    }
    if (mem) put("activeMembers", count(a.from("memberships").select("id", head).eq("status", "active").gt("expires_at", now)));
    if (stu) {
      put("newStudents30", count(a.from("profiles").select("id", head).gte("created_at", since30)));
      put("activeEnrollments", count(a.from("enrollments").select("id", head).eq("status", "active")));
    }
    if (set) put("failedMessages", count(a.from("message_outbox").select("id", head).eq("status", "failed")));
    await Promise.all(jobs);
    return out;
  });

export const finq = {
  report: (from: string, to: string) => queryOptions({ queryKey: ["admin", "finance", "report", from, to], queryFn: () => getFinanceReport({ data: { from, to } }) }),
  payouts: () => queryOptions({ queryKey: ["admin", "finance", "payouts"], queryFn: () => listPayouts() }),
  ops: () => queryOptions({ queryKey: ["admin", "ops"], queryFn: () => getOpsOverview() }),
  myPayouts: () => queryOptions({ queryKey: ["me", "payouts"], queryFn: () => myPayouts() }),
};
