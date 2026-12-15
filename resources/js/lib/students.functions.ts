import { createServerFn } from "@tanstack/react-start";
import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { studentSegments } from "./student-admin-rules";

type Ctx = { supabase: any; userId: string };
async function need(ctx: Ctx, perm: string) {
  const { data, error } = await ctx.supabase.rpc("has_permission", { _user_id: ctx.userId, _permission: perm });
  if (error || !data) throw new Error("You do not have permission for this action.");
}
const uuid = z.string().uuid();
const bdPhone = z.string().trim().regex(/^(\+?88)?01[3-9]\d{8}$/, "Enter a valid Bangladesh mobile number.");

export type StudentRow = { id: string; full_name: string; email: string | null; phone: string | null; status: string; created_at: string; active_courses: number; enrolled: boolean; total_count: number };

export const listStudents = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ search: z.string().max(100), segment: z.enum(studentSegments), page: z.number().int().min(1).max(10000), pageSize: z.number().int().min(5).max(100) }).parse(i))
  .handler(async ({ data, context }) => {
    await need(context, "students.view");
    const { data: rows, error } = await context.supabase.rpc("admin_students", { _search: data.search.trim(), _segment: data.segment, _limit: data.pageSize, _offset: (data.page - 1) * data.pageSize });
    if (error) throw new Error("Could not load students.");
    const list = (rows ?? []) as StudentRow[];
    return { rows: list.map(r => ({ ...r, active_courses: Number(r.active_courses) })), total: list.length ? Number(list[0]!.total_count) : 0 };
  });

export const getStudent = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ id: uuid }).parse(i))
  .handler(async ({ data, context }) => {
    await need(context, "students.view");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const perms = new Set(((await context.supabase.rpc("my_permissions")).data ?? []).map((p: any) => p.permission_key));
    const { data: isStudent } = await supabaseAdmin.rpc("is_student_only" as any, { _user_id: data.id });
    const { data: profile } = await supabaseAdmin.from("profiles").select("id, full_name, email, phone, status, created_at").eq("id", data.id).maybeSingle();
    if (!profile || !isStudent) throw new Error("Student not found.");
    const [enr, ord, cert, prog, audit] = await Promise.all([
      supabaseAdmin.from("enrollments").select("id, status, source, note, expires_at, completed_at, created_at, granted_by, course:courses(id, title, slug)").eq("user_id", data.id).order("created_at", { ascending: false }),
      perms.has("payments.view") ? supabaseAdmin.from("orders").select("id, order_number, item_title, amount, status, created_at, paid_at").eq("user_id", data.id).order("created_at", { ascending: false }).limit(50) : Promise.resolve({ data: null }),
      supabaseAdmin.from("certificates").select("code, course_title, issued_at, revoked").eq("user_id", data.id),
      supabaseAdmin.from("lesson_progress").select("course_id").eq("user_id", data.id),
      perms.has("audit_logs.view") ? supabaseAdmin.from("audit_logs").select("id, action, details, created_at, actor_id").or(`entity_id.eq.${data.id},details->>user_id.eq.${data.id}`).order("created_at", { ascending: false }).limit(30) : Promise.resolve({ data: null }),
    ]);
    const done = new Map<string, number>();
    for (const p of prog.data ?? []) done.set(p.course_id, (done.get(p.course_id) ?? 0) + 1);
    const actorIds = [...new Set([...(enr.data ?? []).map((e: any) => e.granted_by), ...((audit.data as any[]) ?? []).map(a => a.actor_id)].filter(Boolean))];
    const { data: actors } = actorIds.length ? await supabaseAdmin.from("profiles").select("id, full_name, email").in("id", actorIds) : { data: [] as any[] };
    const actorName = (id: string | null) => { const a = (actors ?? []).find((x: any) => x.id === id); return a ? a.full_name || a.email : null; };
    return {
      profile,
      enrollments: (enr.data ?? []).map((e: any) => ({ ...e, lessonsDone: done.get(e.course?.id) ?? 0, grantedBy: actorName(e.granted_by) })),
      orders: ord.data as any[] | null,
      certificates: cert.data ?? [],
      audit: (audit.data as any[] | null)?.map(a => ({ ...a, actor: actorName(a.actor_id) })) ?? null,
      canManage: perms.has("students.manage"), canGrant: perms.has("enrollments.manage"),
    };
  });

export const createStudent = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({
    fullName: z.string().trim().min(2).max(100), email: z.string().trim().email().max(255).toLowerCase(),
    phone: z.union([bdPhone, z.literal("")]), password: z.string().min(8).max(72),
  }).parse(i))
  .handler(async ({ data, context }) => {
    await need(context, "students.manage");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const phone = data.phone ? data.phone.replace(/^\+?88/, "") : "";
    if (phone) {
      const { data: taken } = await supabaseAdmin.from("profiles").select("id").eq("phone", phone).maybeSingle();
      if (taken) throw new Error("That mobile number is already registered.");
    }
    const { data: created, error } = await supabaseAdmin.auth.admin.createUser({ email: data.email, password: data.password, email_confirm: true, user_metadata: { full_name: data.fullName, phone } });
    if (error || !created.user) throw new Error(/already/i.test(error?.message ?? "") ? "That email is already registered." : "Could not create the student account.");
    await supabaseAdmin.from("audit_logs").insert({ actor_id: context.userId, action: "student.create", entity_type: "profile", entity_id: created.user.id, details: { user_id: created.user.id, email: data.email } });
    return { id: created.user.id };
  });

export const updateStudent = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ id: uuid, fullName: z.string().trim().min(2).max(100), phone: z.union([bdPhone, z.literal("")]) }).parse(i))
  .handler(async ({ data, context }) => {
    await need(context, "students.manage");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: isStudent } = await supabaseAdmin.rpc("is_student_only" as any, { _user_id: data.id });
    if (!isStudent) throw new Error("Only student accounts can be edited here.");
    const phone = data.phone ? data.phone.replace(/^\+?88/, "") : null;
    if (phone) {
      const { data: taken } = await supabaseAdmin.from("profiles").select("id").eq("phone", phone).neq("id", data.id).maybeSingle();
      if (taken) throw new Error("That mobile number belongs to another account.");
    }
    const { data: row, error } = await supabaseAdmin.from("profiles").update({ full_name: data.fullName, phone }).eq("id", data.id).select("id, full_name, phone").single();
    if (error) throw new Error("Could not save changes.");
    await supabaseAdmin.from("audit_logs").insert({ actor_id: context.userId, action: "student.update", entity_type: "profile", entity_id: data.id, details: { user_id: data.id } });
    return row;
  });

export const setStudentStatus = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ id: uuid, status: z.enum(["active", "suspended"]), reason: z.string().trim().min(3).max(500) }).parse(i))
  .handler(async ({ data, context }) => {
    await need(context, "students.manage");
    if (data.id === context.userId) throw new Error("You cannot change your own account status.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: isStudent } = await supabaseAdmin.rpc("is_student_only" as any, { _user_id: data.id });
    if (!isStudent) throw new Error("Only student accounts can be suspended here.");
    const { error: banErr } = await supabaseAdmin.auth.admin.updateUserById(data.id, { ban_duration: data.status === "suspended" ? "876000h" : "none" } as any);
    if (banErr) throw new Error("Could not update sign-in access.");
    const { data: row, error } = await supabaseAdmin.from("profiles").update({ status: data.status }).eq("id", data.id).select("id, status").single();
    if (error) throw new Error("Could not update account status.");
    await supabaseAdmin.from("audit_logs").insert({ actor_id: context.userId, action: data.status === "suspended" ? "student.suspend" : "student.reactivate", entity_type: "profile", entity_id: data.id, details: { user_id: data.id, reason: data.reason } });
    return row;
  });

async function requireStudent(id: string, self: string) {
  if (id === self) throw new Error("You cannot change your own account here.");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: isStudent } = await supabaseAdmin.rpc("is_student_only" as any, { _user_id: id });
  if (!isStudent) throw new Error("Only student accounts can be changed here.");
  return supabaseAdmin;
}

export const setStudentPassword = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ id: uuid, password: z.string().min(8, "Password must be at least 8 characters.").max(72) }).parse(i))
  .handler(async ({ data, context }) => {
    await need(context, "students.manage");
    const admin = await requireStudent(data.id, context.userId);
    const { error } = await admin.auth.admin.updateUserById(data.id, { password: data.password });
    if (error) throw new Error("Could not set the new password.");
    await admin.from("audit_logs").insert({ actor_id: context.userId, action: "student.password_reset", entity_type: "profile", entity_id: data.id, details: { user_id: data.id } });
    return { ok: true };
  });

export const setStudentEmail = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ id: uuid, email: z.string().trim().email().max(255).toLowerCase() }).parse(i))
  .handler(async ({ data, context }) => {
    await need(context, "students.manage");
    const admin = await requireStudent(data.id, context.userId);
    const { data: taken } = await admin.from("profiles").select("id").eq("email", data.email).neq("id", data.id).maybeSingle();
    if (taken) throw new Error("That email belongs to another account.");
    const { error } = await admin.auth.admin.updateUserById(data.id, { email: data.email, email_confirm: true });
    if (error) throw new Error("Could not change the email.");
    const { data: row } = await admin.from("profiles").update({ email: data.email }).eq("id", data.id).select("id, email").single();
    await admin.from("audit_logs").insert({ actor_id: context.userId, action: "student.email_change", entity_type: "profile", entity_id: data.id, details: { user_id: data.id, email: data.email } });
    return row;
  });

export const deleteStudent = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ id: uuid, reason: z.string().trim().min(3).max(500) }).parse(i))
  .handler(async ({ data, context }) => {
    await need(context, "students.manage");
    const admin = await requireStudent(data.id, context.userId);
    const { data: p } = await admin.from("profiles").select("email, full_name").eq("id", data.id).maybeSingle();
    const { error: prepErr } = await admin.rpc("prepare_student_deletion" as any, { _user: data.id });
    if (prepErr) throw new Error(/Suspend/.test(prepErr.message) ? "This student has paid orders or certificates. Suspend the account instead to keep financial records." : "Could not delete this student.");
    const { error } = await admin.auth.admin.deleteUser(data.id);
    if (error) throw new Error("Could not delete this student account.");
    await admin.from("audit_logs").insert({ actor_id: context.userId, action: "student.delete", entity_type: "profile", entity_id: data.id, details: { user_id: data.id, email: p?.email ?? null, name: p?.full_name ?? null, reason: data.reason } });
    return { ok: true };
  });

export const studentsQuery = (p: { search: string; segment: (typeof studentSegments)[number]; page: number; pageSize: number }) =>
  queryOptions({ queryKey: ["admin", "students", "list", p], queryFn: () => listStudents({ data: p }), placeholderData: (prev) => prev });
export const studentQuery = (id: string) => queryOptions({ queryKey: ["admin", "students", "detail", id], queryFn: () => getStudent({ data: { id } }) });
