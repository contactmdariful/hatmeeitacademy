import { createServerFn } from "@tanstack/react-start";
import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { createPublicServerClient } from "./server/public-client";
import { currentWindowStart, makeTicketNumber, membershipActive, slaDueAt, ticketLimitReached, type Period } from "./membership-rules";

type Ctx = { supabase: any; userId: string };
async function can(ctx: Ctx, key: string) {
  const { data } = await ctx.supabase.rpc("has_permission", { _user_id: ctx.userId, _permission: key });
  return !!data;
}
async function requirePermission(ctx: Ctx, key: string) {
  if (!(await can(ctx, key))) throw new Error("You do not have permission for this action.");
}
const uuid = z.string().uuid();
const PLAN_COLS = "id, name, slug, summary, description, period, price, ticket_limit, response_hours, sort_order";

// ---------------- Public plans ----------------
export const listPlans = createServerFn({ method: "GET" }).handler(async () => {
  const { data } = await createPublicServerClient().from("membership_plans").select(PLAN_COLS).eq("is_published", true).order("sort_order");
  return (data ?? []) as any[];
});
export const getPlan = createServerFn({ method: "GET" })
  .inputValidator((i: unknown) => z.object({ slug: z.string().max(120) }).parse(i))
  .handler(async ({ data }) => {
    const { data: p } = await createPublicServerClient().from("membership_plans").select(PLAN_COLS).eq("slug", data.slug).eq("is_published", true).maybeSingle();
    return (p ?? null) as any;
  });

// ---------------- Student ----------------
export const listMyMemberships = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await context.supabase.from("memberships")
      .select("id, status, starts_at, expires_at, plan:membership_plans(id, name, slug, period, ticket_limit, response_hours)")
      .eq("user_id", context.userId).order("expires_at", { ascending: false });
    return ((data ?? []) as any[]).map((m) => ({ ...m, active: membershipActive(m) }));
  });

const TICKET_COLS = "id, ticket_number, subject, category, priority, status, due_at, first_response_at, last_activity_at, created_at, assigned_to, intake, staff_seen_at";

export const listMyTickets = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await context.supabase.from("support_tickets").select(TICKET_COLS).eq("user_id", context.userId).order("last_activity_at", { ascending: false });
    return (data ?? []) as any[];
  });

/** Ticket thread. Students see only their own tickets and never internal notes (RLS). */
export const getTicket = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ number: z.string().max(60) }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: t } = await context.supabase.from("support_tickets")
      .select(`${TICKET_COLS}, user_id, customer:profiles!support_tickets_user_id_fkey(full_name, email, phone), plan:memberships(plan:membership_plans(name))`)
      .eq("ticket_number", data.number).maybeSingle();
    if (!t) return null;
    const isStaff = await can(context, "support.view");
    if (!isStaff && t.user_id !== context.userId) return null;
    const { data: msgs } = await context.supabase.from("ticket_messages")
      .select("id, body, is_staff, is_internal, created_at, author:profiles(full_name)").eq("ticket_id", t.id).order("created_at");
    if (!isStaff) delete (t as any).customer;
    return { ticket: t as any, messages: (msgs ?? []) as any[], isStaff };
  });

export const createTicket = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({
    subject: z.string().trim().min(5).max(200),
    category: z.enum(["general", "technical", "billing", "website", "marketing", "other"]),
    body: z.string().trim().min(10).max(5000),
  }).parse(i))
  .handler(async ({ data, context }) => {
    await (await import("./server/access.server")).requireStudent(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: ms } = await supabaseAdmin.from("memberships")
      .select("id, status, starts_at, expires_at, plan:membership_plans(period, ticket_limit, response_hours)")
      .eq("user_id", context.userId);
    const active = ((ms ?? []) as any[]).filter((m) => membershipActive(m))
      .sort((a, b) => a.plan.response_hours - b.plan.response_hours)[0];
    if (!active) throw new Error("An active membership is needed to open a support ticket.");
    const windowStart = currentWindowStart(active.starts_at, active.plan.period as Period);
    const { count } = await supabaseAdmin.from("support_tickets").select("id", { count: "exact", head: true })
      .eq("membership_id", active.id).gte("created_at", windowStart.toISOString());
    if (ticketLimitReached(count ?? 0, active.plan.ticket_limit)) throw new Error(`You've used all ${active.plan.ticket_limit} tickets for this billing period.`);
    const now = new Date();
    const number = makeTicketNumber(now);
    const { data: t, error } = await supabaseAdmin.from("support_tickets").insert({
      ticket_number: number, user_id: context.userId, membership_id: active.id, subject: data.subject, category: data.category,
      due_at: slaDueAt(now, active.plan.response_hours).toISOString(),
    }).select("id, ticket_number").single();
    if (error || !t) throw new Error("Could not open your ticket.");
    await supabaseAdmin.from("ticket_messages").insert({ ticket_id: t.id, author_id: context.userId, body: data.body });
    const { notify, siteOrigin } = await import("./server/comms.server");
    await notify({ template: "ticket_opened", userId: context.userId, eventKey: `ticket_opened:${t.id}`,
      vars: { ticket_number: t.ticket_number, subject: data.subject, url: `${siteOrigin()}/support/${t.ticket_number}` } });
    return { number: t.ticket_number };
  });

export const replyTicket = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ ticketId: uuid, body: z.string().trim().min(1).max(5000), internal: z.boolean().default(false), asStaff: z.boolean().default(false) }).parse(i))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: t } = await supabaseAdmin.from("support_tickets").select("id, user_id, status, first_response_at, ticket_number, subject, intake, assigned_to").eq("id", data.ticketId).maybeSingle();
    if (!t) throw new Error("Ticket not found");
    const own = t.user_id === context.userId;
    const staff = !own || data.internal || data.asStaff ? await can(context, "support.reply") : false;
    if (!own && !staff) throw new Error("You do not have permission for this action.");
    if (staff && t.intake === "live_chat" && t.assigned_to !== context.userId && !(await can(context, "support.assign"))) throw new Error("This conversation is not assigned to you.");
    if (data.internal && !staff) throw new Error("Only staff can add internal notes.");
    if (own && !staff && t.status === "closed") throw new Error("This ticket is closed. Please open a new one.");
    if (own && !staff) await (await import("./server/access.server")).requireStudent(context);
    const now = new Date().toISOString();
    const { data: msg, error: messageError } = await supabaseAdmin.from("ticket_messages").insert({ ticket_id: t.id, author_id: context.userId, body: data.body, is_staff: staff, is_internal: data.internal }).select("id").single();
    if (messageError || !msg) throw new Error('Reply not saved. Please retry.');
    if (staff && !data.internal && msg && t.user_id && t.intake !== "live_chat") {
      const { notify, siteOrigin } = await import("./server/comms.server");
      await notify({ template: "ticket_reply", userId: t.user_id, eventKey: `ticket_reply:${msg.id}`,
        vars: { ticket_number: t.ticket_number, subject: t.subject, url: `${siteOrigin()}/support/${t.ticket_number}` } });
    }
    const patch: any = { last_activity_at: now };
    if (staff && !data.internal) { if (!t.first_response_at) patch.first_response_at = now; if (t.status === "open") patch.status = "waiting_customer"; }
    if (!staff && t.status !== "open") patch.status = "open";
    const { data: saved, error: updateError } = await supabaseAdmin.from("support_tickets").update(patch).eq("id", t.id).select(TICKET_COLS).single();
    if (updateError) throw new Error('Reply saved, but status update failed.');
    return { ok: true, ticket: saved, message: msg };
  });

// ---------------- Support staff ----------------
export const adminListTickets = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ status: z.string().max(30).optional(), mine: z.boolean().optional() }).parse(i ?? {}))
  .handler(async ({ data, context }) => {
    await requirePermission(context, "support.view");
    let q = context.supabase.from("support_tickets")
      .select(`${TICKET_COLS}, customer:profiles!support_tickets_user_id_fkey(full_name, email), assignee:profiles!support_tickets_assigned_to_fkey(full_name)`)
      .order("last_activity_at", { ascending: false }).limit(300);
    if (data.status === "active") q = q.in("status", ["open", "waiting_customer"]);
    else if (data.status && data.status !== 'all') q = q.eq("status", data.status);
    if (data.mine) q = q.eq("assigned_to", context.userId);
    const { data: rows, error } = await q;
    if (error) throw new Error("Could not load tickets");
    return (rows ?? []) as any[];
  });

export const listSupportStaff = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requirePermission(context, "support.view");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: perms } = await supabaseAdmin.from("role_permissions").select("role_id").eq("permission_key", "support.reply");
    const { data: sa } = await supabaseAdmin.from("roles").select("id").eq("key", "super_admin");
    const roleIds = [...(perms ?? []).map((p) => p.role_id), ...(sa ?? []).map((r) => r.id)];
    if (!roleIds.length) return [];
    const { data: ur } = await supabaseAdmin.from("user_roles").select("user_id").in("role_id", roleIds);
    const ids = [...new Set((ur ?? []).map((u) => u.user_id))];
    if (!ids.length) return [];
    const { data: ps } = await supabaseAdmin.from("profiles").select("id, full_name, email").in("id", ids).order("full_name");
    return (ps ?? []) as { id: string; full_name: string; email: string | null }[];
  });

export const updateTicket = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({
    ticketId: uuid,
    status: z.enum(["open", "waiting_customer", "resolved", "closed"]).optional(),
    priority: z.enum(["low", "normal", "high", "urgent"]).optional(),
    assignedTo: uuid.nullable().optional(),
  }).parse(i))
  .handler(async ({ data, context }) => {
    await requirePermission(context, data.assignedTo !== undefined ? "support.assign" : "support.reply");
    if (data.assignedTo !== undefined && (data.status || data.priority)) await requirePermission(context, "support.reply");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    if (data.assignedTo && !(await can({ supabase: supabaseAdmin, userId: data.assignedTo }, 'support.reply'))) throw new Error('Assign an active authorised support account.');
    const { data: existing } = await context.supabase.from("support_tickets").select("id,intake,assigned_to").eq("id", data.ticketId).maybeSingle();
    if (!existing) throw new Error("Conversation unavailable.");
    if (existing.intake === "live_chat" && existing.assigned_to !== context.userId && !(await can(context, "support.assign"))) throw new Error("This conversation is not assigned to you.");
    const patch: any = { last_activity_at: new Date().toISOString() };
    if (data.status) patch.status = data.status;
    if (data.priority) patch.priority = data.priority;
    if (data.assignedTo !== undefined) patch.assigned_to = data.assignedTo;
    const { data: t, error } = await supabaseAdmin.from("support_tickets").update(patch).eq("id", data.ticketId).select(TICKET_COLS).single();
    if (error || !t) throw new Error("Could not update ticket");
    await supabaseAdmin.from("audit_logs").insert({ actor_id: context.userId, action: "ticket.update", entity_type: "support_ticket", entity_id: data.ticketId, details: patch as any });
    return t as any;
  });

/** Permanently deletes a ticket with its messages and guest access (support managers only). */
export const deleteTicket = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ ticketId: uuid }).parse(i))
  .handler(async ({ data, context }) => {
    await requirePermission(context, "support.assign");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: t } = await supabaseAdmin.from("support_tickets").select("id,ticket_number").eq("id", data.ticketId).maybeSingle();
    if (!t) throw new Error("Ticket not found.");
    await supabaseAdmin.from("ticket_messages").delete().eq("ticket_id", t.id);
    await supabaseAdmin.from("support_guest_access").delete().eq("ticket_id", t.id);
    const { error } = await supabaseAdmin.from("support_tickets").delete().eq("id", t.id);
    if (error) throw new Error("Could not delete ticket.");
    await supabaseAdmin.from("audit_logs").insert({ actor_id: context.userId, action: "ticket.delete", entity_type: "support_ticket", entity_id: t.id, details: { ticket_number: t.ticket_number } as any });
    return { id: t.id };
  });

// ---------------- Membership admin ----------------
export const adminListMemberships = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requirePermission(context, "memberships.manage");
    const { data } = await context.supabase.from("memberships")
      .select("id, status, source, starts_at, expires_at, note, user:profiles(full_name, email, phone), plan:membership_plans(name, period)")
      .order("expires_at", { ascending: false }).limit(500);
    return ((data ?? []) as any[]).map((m) => ({ ...m, active: membershipActive(m) }));
  });

export const adminPlanOptions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requirePermission(context, "memberships.manage");
    const { data } = await context.supabase.from("membership_plans").select("id, name, period").order("sort_order");
    return (data ?? []) as any[];
  });

export const grantMembership = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({
    identifier: z.string().trim().min(3).max(200), planId: uuid, expiresAt: z.string().datetime(), note: z.string().max(500).default(""),
  }).parse(i))
  .handler(async ({ data, context }) => {
    await requirePermission(context, "memberships.manage");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const col = data.identifier.includes("@") ? "email" : "phone";
    const { data: u } = await supabaseAdmin.from("profiles").select("id").eq(col, data.identifier.toLowerCase()).maybeSingle();
    if (!u) throw new Error("No student found with that email or phone.");
    if (new Date(data.expiresAt) <= new Date()) throw new Error("Expiry must be in the future.");
    const { data: m, error } = await supabaseAdmin.from("memberships").upsert({
      user_id: u.id, plan_id: data.planId, status: "active", source: "staff", expires_at: data.expiresAt, granted_by: context.userId, note: data.note, starts_at: new Date().toISOString(),
    }, { onConflict: "user_id,plan_id" }).select("id").single();
    if (error || !m) throw new Error("Could not save membership");
    await supabaseAdmin.from("audit_logs").insert({ actor_id: context.userId, action: "membership.grant", entity_type: "membership", entity_id: m.id, details: { plan_id: data.planId, expires_at: data.expiresAt } });
    return { id: m.id };
  });

export const setMembershipStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ id: uuid, status: z.enum(["active", "cancelled"]) }).parse(i))
  .handler(async ({ data, context }) => {
    await requirePermission(context, "memberships.manage");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("memberships").update({ status: data.status }).eq("id", data.id);
    await supabaseAdmin.from("audit_logs").insert({ actor_id: context.userId, action: `membership.${data.status}`, entity_type: "membership", entity_id: data.id, details: {} });
    return { ok: true };
  });

// ---------------- Course discussion ----------------
export const listCoursePosts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ courseId: uuid }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: rows } = await context.supabase.from("course_posts")
      .select("id, parent_id, user_id, body, is_staff, created_at, author:profiles(full_name)")
      .eq("course_id", data.courseId).order("created_at", { ascending: true }).limit(500);
    const all = (rows ?? []) as any[];
    const canModerate = await can(context, "learning.announce");
    const threads = all.filter((p) => !p.parent_id).reverse()
      .map((p) => ({ ...p, replies: all.filter((r) => r.parent_id === p.id) }));
    return { threads, me: context.userId, canModerate };
  });

export const createCoursePost = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ courseId: uuid, parentId: uuid.nullable().default(null), body: z.string().trim().min(2).max(3000) }).parse(i))
  .handler(async ({ data, context }) => {
    const [{ data: enrolled }, { data: teach }] = await Promise.all([
      context.supabase.rpc("is_enrolled", { _user_id: context.userId, _course_id: data.courseId }),
      context.supabase.rpc("can_teach", { _user_id: context.userId, _course_id: data.courseId, _permission: "learning.announce" }),
    ]);
    if (!enrolled && !teach) throw new Error("Only enrolled students can post here.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    if (data.parentId) {
      const { data: parent } = await supabaseAdmin.from("course_posts").select("course_id, parent_id").eq("id", data.parentId).maybeSingle();
      if (!parent || parent.course_id !== data.courseId || parent.parent_id) throw new Error("Can't reply to this post.");
    }
    const { error } = await supabaseAdmin.from("course_posts").insert({ course_id: data.courseId, parent_id: data.parentId, user_id: context.userId, body: data.body, is_staff: !!teach });
    if (error) throw new Error("Could not post");
    return { ok: true };
  });

export const deleteCoursePost = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ id: uuid }).parse(i))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: p } = await supabaseAdmin.from("course_posts").select("id, user_id, course_id").eq("id", data.id).maybeSingle();
    if (!p) return { ok: true };
    if (p.user_id !== context.userId) {
      const { data: teach } = await context.supabase.rpc("can_teach", { _user_id: context.userId, _course_id: p.course_id, _permission: "learning.announce" });
      if (!teach) throw new Error("You do not have permission for this action.");
    }
    await supabaseAdmin.from("course_posts").delete().eq("id", p.id);
    return { ok: true };
  });

export const mq = {
  plans: () => queryOptions({ queryKey: ["public", "plans"], queryFn: () => listPlans() }),
  plan: (slug: string) => queryOptions({ queryKey: ["public", "plan", slug], queryFn: () => getPlan({ data: { slug } }) }),
  myMemberships: () => queryOptions({ queryKey: ["me", "memberships"], queryFn: () => listMyMemberships() }),
  myTickets: () => queryOptions({ queryKey: ["me", "tickets"], queryFn: () => listMyTickets() }),
  ticket: (number: string) => queryOptions({ queryKey: ["support", "ticket", number], queryFn: () => getTicket({ data: { number } }) }),
  adminTickets: (status: string, mine: boolean) => queryOptions({ queryKey: ["admin", "tickets", status, mine], queryFn: () => adminListTickets({ data: { status: status === "all" ? undefined : status, mine } }) }),
  supportStaff: () => queryOptions({ queryKey: ["admin", "support-staff"], queryFn: () => listSupportStaff(), staleTime: 300_000 }),
  adminMemberships: () => queryOptions({ queryKey: ["admin", "memberships"], queryFn: () => adminListMemberships() }),
  planOptions: () => queryOptions({ queryKey: ["admin", "plan-options"], queryFn: () => adminPlanOptions() }),
  posts: (courseId: string) => queryOptions({ queryKey: ["me", "posts", courseId], queryFn: () => listCoursePosts({ data: { courseId } }) }),
};
