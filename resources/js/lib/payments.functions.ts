import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { effectivePrice, makeOrderNumber, refundEligible } from "./payment-rules";

type Ctx = { supabase: any; userId: string };
async function requirePermission(ctx: Ctx, key: string) {
  const { data } = await ctx.supabase.rpc("has_permission", { _user_id: ctx.userId, _permission: key });
  if (!data) throw new Error("You do not have permission for this action.");
}
const uuid = z.string().uuid();
const gateway = z.enum(["bkash", "paystation"]);
const ORDER_COLS = "id, order_number, item_title, amount, currency, status, gateway, paid_at, refunded_at, created_at, course:courses(id, title, slug), plan:membership_plans(id, name, slug), refund_requests(id, status, reason, staff_note, created_at)";

export const getGateways = createServerFn({ method: "GET" }).handler(async () => {
  const { gatewayConfigured } = await import("./server/payments.server");
  await (await import("./server/credentials.server")).loadCredentials();
  return { bkash: gatewayConfigured("bkash"), paystation: gatewayConfigured("paystation") };
});

export const startCheckout = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ courseId: uuid.optional(), planId: uuid.optional(), gateway }).refine((v) => !!v.courseId !== !!v.planId).parse(i))
  .handler(async ({ data, context }) => {
    // Everything independent starts in parallel: auth check, credential cache,
    // item/profile/enrollment reads, and the bKash token grant (its ~1s network
    // call then overlaps with the order inserts instead of adding to them).
    const [access, pay, creds, { supabaseAdmin }] = await Promise.all([
      import("./server/access.server"),
      import("./server/payments.server"),
      import("./server/credentials.server"),
      import("@/integrations/supabase/client.server"),
    ]);
    const tokenPromise = data.gateway === "bkash" ? pay.bkashToken() : null;
    const profilePromise = supabaseAdmin.from("profiles").select("full_name, email, phone").eq("id", context.userId).single();
    const itemPromise = data.planId
      ? supabaseAdmin.from("membership_plans").select("id, name, price, is_published").eq("id", data.planId).maybeSingle()
      : supabaseAdmin.from("courses").select("id, title, status, price, sale_price").eq("id", data.courseId!).maybeSingle();
    const enrolledPromise = data.courseId
      ? context.supabase.rpc("is_enrolled", { _user_id: context.userId, _course_id: data.courseId })
      : Promise.resolve({ data: false });
    await Promise.all([access.requireStudent(context), creds.loadCredentials()]);
    if (!pay.gatewayConfigured(data.gateway)) throw new Error("This payment method is not available yet.");

    const [{ data: rawItem }, { data: profile }, { data: enrolled }] = await Promise.all([itemPromise, profilePromise, enrolledPromise]);
    let item: { course_id: string | null; plan_id: string | null; title: string; amount: number };
    if (data.planId) {
      const p: any = rawItem;
      if (!p || !p.is_published) throw new Error("This plan is not available.");
      if (Number(p.price) <= 0) throw new Error("This plan can't be bought online. Please contact us.");
      item = { course_id: null, plan_id: p.id, title: `Membership: ${p.name}`, amount: Number(p.price) };
    } else {
      const c: any = rawItem;
      if (!c || c.status !== "published") throw new Error("This course is not available.");
      const amount = effectivePrice(c.price, c.sale_price);
      if (amount <= 0) throw new Error("This course is free — enroll directly.");
      if (enrolled) throw new Error("You already have access to this course.");
      item = { course_id: c.id, plan_id: null, title: c.title, amount };
    }
    const amount = item.amount;
    const orderNumber = makeOrderNumber();
    const { data: order, error } = await supabaseAdmin.from("orders")
      .insert({ order_number: orderNumber, user_id: context.userId, course_id: item.course_id, plan_id: item.plan_id, item_title: item.title, amount, gateway: data.gateway } as any)
      .select("id").single();
    if (error || !order) throw new Error("Could not create your order.");
    // Keep the visitor's browser context with the attempt so the verified server
    // Purchase can carry Meta/TikTok matching signals (the gateway callback has none).
    const req = getRequest();
    const cookie = req.headers.get("cookie") ?? "";
    const trackingCtx = {
      ua: req.headers.get("user-agent") ?? "",
      ip: req.headers.get("cf-connecting-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "",
      fbp: /(?:^|;\s*)_fbp=([^;]+)/.exec(cookie)?.[1] ?? null,
      fbc: /(?:^|;\s*)_fbc=([^;]+)/.exec(cookie)?.[1] ?? null,
    };
    const { data: attempt } = await supabaseAdmin.from("payment_attempts")
      .insert({ order_id: order.id, gateway: data.gateway, invoice_number: `${orderNumber}-1`, amount, raw: { tracking: trackingCtx } as any })
      .select("id, invoice_number").single();
    if (!attempt) throw new Error("Could not create your order.");
    const origin = new URL(getRequest().url).origin;
    const url = await pay.startGatewayPayment({
      gateway: data.gateway, attemptId: attempt.id, invoice: attempt.invoice_number, amount, origin,
      customer: { name: profile?.full_name ?? "", email: profile?.email ?? null, phone: profile?.phone ?? null }, itemTitle: item.title,
      token: tokenPromise,
    });
    return { url, orderNumber };
  });

export const listMyOrders = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await context.supabase.from("orders").select(ORDER_COLS).eq("user_id", context.userId).order("created_at", { ascending: false });
    return (data ?? []) as any[];
  });

export const getMyOrder = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ orderNumber: z.string().max(40) }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: o, error } = await context.supabase.from("orders").select(`${ORDER_COLS}, user_id, student:profiles(full_name, email, phone)`).eq("order_number", data.orderNumber).maybeSingle();
    if (error) throw new Error("Could not load your payment status. Please try again.");
    if (!o || (o as any).user_id !== context.userId) return null;
    return o as any;
  });

/** Re-check a pending order with the gateway (student or finance). */
export const recheckOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ orderNumber: z.string().max(40) }).parse(i))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: o, error } = await supabaseAdmin.from("orders").select("id, user_id, status, payment_attempts(invoice_number, gateway, gateway_payment_id)").eq("order_number", data.orderNumber).maybeSingle();
    if (error) throw new Error("Could not check your payment. Please try again.");
    if (!o) throw new Error("Order not found");
    if (o.user_id !== context.userId) await requirePermission(context, "payments.view");
    if (o.status === "pending") {
      const pay = await import("./server/payments.server");
      for (const a of (o as any).payment_attempts ?? []) {
        if (a.gateway === "bkash" && a.gateway_payment_id) await pay.verifyBkash(a.gateway_payment_id);
        if (a.gateway === "paystation") await pay.verifyPaystation(a.invoice_number);
      }
    }
    const { data: after, error: readError } = await supabaseAdmin.from("orders").select(ORDER_COLS).eq("id", o.id).single();
    if (readError || !after) throw new Error("Could not refresh your payment status. Please check again.");
    return { status: after.status, order: after };
  });

export const requestRefund = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ orderId: uuid, reason: z.string().trim().min(10).max(1000) }).parse(i))
  .handler(async ({ data, context }) => {
    await (await import("./server/access.server")).requireStudent(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: o } = await supabaseAdmin.from("orders").select("id, user_id, status, paid_at").eq("id", data.orderId).maybeSingle();
    if (!o || o.user_id !== context.userId) throw new Error("Order not found");
    if (!refundEligible(o.status, o.paid_at)) throw new Error("This order can't be refunded.");
    const { error } = await supabaseAdmin.from("refund_requests").insert({ order_id: o.id, user_id: context.userId, reason: data.reason });
    if (error) throw new Error(error.code === "23505" ? "A refund request is already open for this order." : "Could not send your request.");
    return { ok: true };
  });

// ---------------- Finance ----------------

export const adminListOrders = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ status: z.string().max(20).optional(), search: z.string().max(100).optional(), gateway: z.string().max(20).optional(), from: z.string().max(10).optional(), to: z.string().max(10).optional() }).parse(i ?? {}))
  .handler(async ({ data, context }) => {
    await requirePermission(context, "payments.view");
    let q = context.supabase.from("orders")
      .select(`${ORDER_COLS}, student:profiles(full_name, email, phone), payment_attempts(id, gateway, invoice_number, status, trx_id, amount, verified_at, created_at)`)
      .order("created_at", { ascending: false }).limit(300);
    if (data.status) q = q.eq("status", data.status);
    const { data: rows, error } = await q;
    if (error) throw new Error("Could not load orders");
    return (rows ?? []) as any[];
  });

export type OrderSummary = { orders30: number; paid30: number; revenue30: number; pendingNow: number; failed30: number; refunded30: number; refundedAmount30: number; refundRequests: number };
export const adminOrderSummary = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requirePermission(context, "payments.view");
    return { orders30: 0, paid30: 0, revenue30: 0, pendingNow: 0, failed30: 0, refunded30: 0, refundedAmount30: 0, refundRequests: 0 } as OrderSummary;
  });

export const decideRefund = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({
    requestId: uuid, approve: z.boolean(), note: z.string().max(1000), manualRefundRef: z.string().trim().max(100).optional(),
  }).parse(i))
  .handler(async ({ data, context }) => {
    await requirePermission(context, "payments.refund");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: r } = await supabaseAdmin.from("refund_requests")
      .select("id, status, reason, order:orders(id, course_id, plan_id, user_id, amount, status, gateway, payment_attempts(gateway, gateway_payment_id, trx_id, status))")
      .eq("id", data.requestId).maybeSingle();
    if (!r || r.status !== "pending") throw new Error("This request was already handled.");
    const order: any = (r as any).order;
    if (!data.approve) {
      await supabaseAdmin.from("refund_requests").update({ status: "rejected", staff_note: data.note, reviewed_by: context.userId, reviewed_at: new Date().toISOString() }).eq("id", r.id);
      return { status: "rejected" };
    }
    if (order.status !== "paid") throw new Error("Only paid orders can be refunded.");
    const paid = (order.payment_attempts ?? []).find((a: any) => a.status === "success");
    let refundRef: string;
    if (order.gateway === "bkash" && paid?.gateway_payment_id && paid?.trx_id) {
      const { bkashRefund } = await import("./server/payments.server");
      refundRef = await bkashRefund(paid.gateway_payment_id, paid.trx_id, Number(order.amount), r.reason);
    } else {
      if (!data.manualRefundRef) throw new Error("Refund this payment in the PayStation merchant panel first, then enter its refund reference.");
      refundRef = data.manualRefundRef;
    }
    const { data: saved, error } = await supabaseAdmin.rpc("complete_confirmed_refund", { _request: r.id, _reference: refundRef, _note: data.note, _actor: context.userId });
    if (error) throw new Error("The gateway refund was processed but could not be recorded. Keep the refund reference and reconcile before retrying.");
    return { status: "refunded", record: saved };
  });

export const payq = {
  gateways: () => queryOptions({ queryKey: ["public", "gateways"], queryFn: () => getGateways(), staleTime: 5 * 60_000 }),
  myOrders: () => queryOptions({ queryKey: ["me", "orders"], queryFn: () => listMyOrders() }),
  myOrder: (n: string) => queryOptions({ queryKey: ["me", "order", n], queryFn: () => getMyOrder({ data: { orderNumber: n } }) }),
  adminOrders: (f: { status?: string; search?: string; gateway?: string; from?: string; to?: string } = {}) => queryOptions({ queryKey: ["admin", "orders", f], queryFn: () => adminListOrders({ data: f }) }),
  orderSummary: () => queryOptions({ queryKey: ["admin", "order-summary"], queryFn: () => adminOrderSummary() }),
};
