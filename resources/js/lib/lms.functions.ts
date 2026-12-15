import { createServerFn } from "@tanstack/react-start";
import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { accessExpiry, isFreeCourse } from "./lms-rules";
export { groupOutline, type OutlineSection } from "./lms-rules";
import { parseIdentifier } from "./validation";
import { dripUnlocksAt } from "./learning-rules";
import { requireCurriculumAccess, curriculumOwner } from "./server/teaching.server";

type Ctx = { supabase: any; userId: string };
async function requirePermission(ctx: Ctx, key: string) {
  const { data } = await ctx.supabase.rpc("has_permission", { _user_id: ctx.userId, _permission: key });
  if (!data) throw new Error("You do not have permission for this action.");
}
const uuid = z.string().uuid();

// ---------------- Student ----------------

export const getMyCourseAccess = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ courseId: uuid }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: e } = await context.supabase
      .from("enrollments").select("id, status, expires_at").eq("user_id", context.userId).eq("course_id", data.courseId).maybeSingle();
    const active = !!e && e.status === "active" && (!e.expires_at || new Date(e.expires_at) > new Date());
    return { enrolled: active, enrollment: e ?? null };
  });

export const enrollFree = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ courseId: uuid }).parse(i))
  .handler(async ({ data, context }) => {
    await (await import("./server/access.server")).requireStudent(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: c } = await supabaseAdmin.from("courses").select("id, status, price, sale_price, access_days").eq("id", data.courseId).maybeSingle();
    if (!c || c.status !== "published") throw new Error("This course is not available.");
    if (!isFreeCourse(c.price, c.sale_price)) throw new Error("This course requires payment. Online payment opens soon.");
    const { data: existing } = await supabaseAdmin.from("enrollments").select("id, status").eq("user_id", context.userId).eq("course_id", c.id).maybeSingle();
    if (existing?.status === "revoked") throw new Error("Your access to this course was removed. Please contact support.");
    const exp = accessExpiry(c.access_days);
    const { data: row, error } = await supabaseAdmin.from("enrollments")
      .upsert({ user_id: context.userId, course_id: c.id, status: "active", source: "free", expires_at: exp?.toISOString() ?? null }, { onConflict: "user_id,course_id" })
      .select("id, status, expires_at").single();
    if (error) throw new Error("Could not enroll. Please try again.");
    if (row) await (await import("./server/staff-email.server")).notifyStaffEnrollment(row.id);
    return { enrolled: true, enrollment: row };
  });

export const listMyCourses = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: rows } = await context.supabase
      .from("enrollments")
      .select("id, status, expires_at, created_at, completed_at, course:courses(id, title, slug, subtitle, cover_url, category:course_categories(name), course_mentors(mentor:mentors(name))))")
      .eq("user_id", context.userId).order("created_at", { ascending: false });
    const list = (rows ?? []).filter((r: any) => r.course);
    const ids = list.map((r: any) => r.course.id);
    const totals = new Map<string, number>();
    const done = new Map<string, number>();
    if (ids.length) {
      const [{ data: ls }, { data: ps }] = await Promise.all([
        context.supabase.from("lessons").select("course_id").in("course_id", ids).eq("is_published", true),
        context.supabase.from("lesson_progress").select("course_id").eq("user_id", context.userId).in("course_id", ids),
      ]);
      for (const l of ls ?? []) totals.set(l.course_id, (totals.get(l.course_id) ?? 0) + 1);
      for (const p of ps ?? []) done.set(p.course_id, (done.get(p.course_id) ?? 0) + 1);
    }
    return list.map((r: any) => ({
      ...r,
      active: r.status === "active" && (!r.expires_at || new Date(r.expires_at) > new Date()),
      total: totals.get(r.course.id) ?? 0,
      done: done.get(r.course.id) ?? 0,
    })) as {
      id: string; status: string; expires_at: string | null; active: boolean; total: number; done: number;
      course: { id: string; title: string; slug: string; subtitle: string; cover_url: string | null; category: { name: string } | null; course_mentors: { mentor: { name: string } | null }[] };
    }[];
  });

export const getPlayer = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ slug: z.string().max(120) }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: course } = await context.supabase.from("courses").select("id, title, slug").eq("slug", data.slug).maybeSingle();
    if (!course) return null;
    const [{ data: enrolled }, { data: staff }, { data: enr }, { data: cert }] = await Promise.all([
      context.supabase.rpc("is_enrolled", { _user_id: context.userId, _course_id: course.id }),
      context.supabase.rpc("has_permission", { _user_id: context.userId, _permission: "courses.view" }),
      context.supabase.from("enrollments").select("created_at").eq("user_id", context.userId).eq("course_id", course.id).maybeSingle(),
      context.supabase.from("certificates").select("code").eq("user_id", context.userId).eq("course_id", course.id).maybeSingle(),
    ]);
    const [{ data: sections }, { data: lessons }, { data: progress }] = await Promise.all([
      context.supabase.from("course_sections").select("id, title, sort_order").eq("course_id", course.id).order("sort_order"),
      context.supabase.from("lessons")
        .select("id, section_id, title, lesson_type, video_url, body, attachment_url, duration_minutes, is_preview, sort_order, created_at, drip_days, pass_percent")
        .eq("course_id", course.id).eq("is_published", true).order("sort_order").order("created_at"),
      context.supabase.from("lesson_progress").select("lesson_id").eq("user_id", context.userId).eq("course_id", course.id),
    ]);
    // RLS already hides non-preview lessons from non-enrolled users. Drip-locked lessons lose their content.
    const now = Date.now();
    const shaped = (lessons ?? []).map((l: any) => {
      const unlocksAt = !staff && enr && l.drip_days > 0 && !l.is_preview ? dripUnlocksAt(enr.created_at, l.drip_days) : null;
      const locked = !!unlocksAt && unlocksAt.getTime() > now;
      return locked
        ? { ...l, video_url: null, body: "", attachment_url: null, locked: true, unlocks_at: unlocksAt!.toISOString() }
        : { ...l, locked: false, unlocks_at: null as string | null };
    });
    const secs = [{ id: null as string | null, title: "Lessons", sort_order: -1 }, ...(sections ?? [])];
    const outline = secs
      .map((s) => ({ id: s.id, title: s.title, lessons: shaped.filter((l: any) => (l.section_id ?? null) === s.id) }))
      .filter((s) => s.lessons.length);
    return {
      course,
      canLearn: !!enrolled || !!staff,
      isStudent: !!enrolled,
      certificateCode: (cert?.code ?? null) as string | null,
      outline,
      completed: (progress ?? []).map((p: any) => p.lesson_id) as string[],
    };
  });

export const setLessonComplete = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ lessonId: uuid, done: z.boolean() }).parse(i))
  .handler(async ({ data, context }) => {
    await (await import("./server/access.server")).requireStudent(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const learn = await import("./server/learning.server");
    const { data: l } = await supabaseAdmin.from("lessons").select("id, course_id, is_published, drip_days, lesson_type").eq("id", data.lessonId).maybeSingle();
    if (!l) throw new Error("Lesson not found.");
    if (l.lesson_type === "quiz" || l.lesson_type === "assignment") throw new Error("Complete this lesson by submitting it.");
    await learn.assertLessonOpen(context.userId, l);
    const r = await learn.recordProgress(context.userId, l.id, l.course_id, data.done);
    return { lessonId: l.id, done: data.done, courseComplete: r.complete, certificateCode: r.certificateCode };
  });

// ---------------- Admin: curriculum ----------------

export const getCurriculum = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ courseId: uuid }).parse(i))
  .handler(async ({ data, context }) => {
    await requireCurriculumAccess(context, data.courseId, false);
    const [{ data: course }, { data: sections }, { data: lessons }] = await Promise.all([
      context.supabase.from("courses").select("id, title, slug, status").eq("id", data.courseId).single(),
      context.supabase.from("course_sections").select("*").eq("course_id", data.courseId).order("sort_order"),
      context.supabase.from("lessons").select("*").eq("course_id", data.courseId).order("sort_order").order("created_at"),
    ]);
    if (!course) throw new Error("Course not found");
    return { course, sections: sections ?? [], lessons: lessons ?? [] };
  });

const sectionSchema = z.object({ id: uuid.optional(), courseId: uuid, title: z.string().trim().min(1).max(200), sort_order: z.number().int().min(0).max(10000) });
export const saveSection = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => sectionSchema.parse(i))
  .handler(async ({ data, context }) => {
    await requireCurriculumAccess(context, data.courseId);
    if(data.id && await curriculumOwner(context,"section",data.id)!==data.courseId)throw new Error("Section belongs to another course.");
    const row = { course_id: data.courseId, title: data.title, sort_order: data.sort_order };
    const q = data.id
      ? context.supabase.from("course_sections").update(row).eq("id", data.id)
      : context.supabase.from("course_sections").insert(row);
    const { data: saved, error } = await q.select("*").single();
    if (error) throw new Error("Could not save section");
    return saved;
  });

export const lessonSchema = z.object({
  id: uuid.optional(),
  courseId: uuid,
  section_id: uuid.nullable(),
  title: z.string().trim().min(1).max(200),
  lesson_type: z.enum(["video", "text", "quiz", "assignment"]),
  pass_percent: z.number().int().min(0).max(100),
  drip_days: z.number().int().min(0).max(3650),
  video_url: z.string().trim().max(500).nullable(),
  body: z.string().max(50000),
  attachment_url: z.string().trim().max(500).nullable(),
  duration_minutes: z.number().int().min(0).max(1000).nullable(),
  is_preview: z.boolean(),
  is_published: z.boolean(),
  sort_order: z.number().int().min(0).max(10000),
});
export const saveLesson = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => lessonSchema.parse(i))
  .handler(async ({ data, context }) => {
    await requireCurriculumAccess(context, data.courseId);
    if(data.id && await curriculumOwner(context,"lesson",data.id)!==data.courseId)throw new Error("Lesson belongs to another course.");
    const { id, courseId, ...rest } = data;
    const row = { ...rest, course_id: courseId, video_url: rest.video_url || null, attachment_url: rest.attachment_url || null };
    const q = id ? context.supabase.from("lessons").update(row).eq("id", id) : context.supabase.from("lessons").insert(row);
    const { data: saved, error } = await q.select("*").single();
    if (error) throw new Error("Could not save lesson");
    return saved;
  });

export const deleteCurriculumItem = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ kind: z.enum(["section", "lesson"]), id: uuid }).parse(i))
  .handler(async ({ data, context }) => {
    await requireCurriculumAccess(context,await curriculumOwner(context,data.kind,data.id));
    const { error } = await context.supabase.from(data.kind === "section" ? "course_sections" : "lessons").delete().eq("id", data.id);
    if (error) throw new Error("Could not delete");
    return { ok: true };
  });

// ---------------- Admin: enrollments ----------------

export const listEnrollments = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ courseId: uuid.optional() }).parse(i ?? {}))
  .handler(async ({ data, context }) => {
    await requirePermission(context, "enrollments.view");
    const { fetchAll } = await import("./fetch-all");
    try {
      return await fetchAll((from, to) => {
        let q = context.supabase.from("enrollments")
          .select("id, status, source, expires_at, created_at, completed_at, note, user_id, course:courses(id, title, slug), student:profiles(full_name, email, phone)")
          .order("created_at", { ascending: false }).order("id").range(from, to);
        if (data.courseId) q = q.eq("course_id", data.courseId);
        return q;
      });
    } catch { throw new Error("Could not load enrollments"); }
  });

export const grantEnrollment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) =>
    z.object({ identifier: z.string().trim().min(3).max(200), courseId: uuid, accessDays: z.number().int().min(1).max(3650).nullable(), note: z.string().trim().min(3, "Enter a reason for granting access.").max(500) }).parse(i))
  .handler(async ({ data, context }) => {
    await requirePermission(context, "enrollments.manage");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const ident = parseIdentifier(data.identifier);
    if (!ident) throw new Error("Enter a valid email or Bangladesh mobile number.");
    const { data: p } = await supabaseAdmin.from("profiles").select("id")
      .eq(ident.type, ident.type === "email" ? ident.value.toLowerCase() : ident.value).maybeSingle();
    if (!p) throw new Error("No student found with that email or phone.");
    const { data: c } = await supabaseAdmin.from("courses").select("id, access_days").eq("id", data.courseId).single();
    if (!c) throw new Error("Course not found");
    const exp = accessExpiry(data.accessDays ?? c.access_days);
    const { data: row, error } = await supabaseAdmin.from("enrollments")
      .upsert({ user_id: p.id, course_id: c.id, status: "active", source: "manual", granted_by: context.userId, note: data.note, expires_at: exp?.toISOString() ?? null }, { onConflict: "user_id,course_id" })
      .select("id").single();
    if (error) throw new Error("Could not grant access");
    await supabaseAdmin.from("audit_logs").insert({ actor_id: context.userId, action: "enrollment.grant", entity_type: "enrollment", entity_id: row.id, details: { course_id: c.id, user_id: p.id, reason: data.note, expires_at: exp?.toISOString() ?? null } });
    await (await import("./server/staff-email.server")).notifyStaffEnrollment(row.id);
    return row;
  });

export const setEnrollmentStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ id: uuid, status: z.enum(["active", "revoked"]) }).parse(i))
  .handler(async ({ data, context }) => {
    await requirePermission(context, "enrollments.manage");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: row, error } = await supabaseAdmin.from("enrollments").update({ status: data.status }).eq("id", data.id).select("id, status, user_id, course_id").single();
    if (error) throw new Error("Could not update access");
    await supabaseAdmin.from("audit_logs").insert({ actor_id: context.userId, action: `enrollment.${data.status === "active" ? "restore" : "revoke"}`, entity_type: "enrollment", entity_id: data.id, details: { user_id: row.user_id, course_id: row.course_id } });
    return row;
  });

export const deleteEnrollment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ id: uuid }).parse(i))
  .handler(async ({ data, context }) => {
    await requirePermission(context, "enrollments.manage");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: e } = await supabaseAdmin.from("enrollments").select("id, user_id, course_id, source").eq("id", data.id).maybeSingle();
    if (!e) throw new Error("Enrollment not found.");
    if (e.source !== "manual" && e.source !== "free") throw new Error("Paid enrollments can only be revoked, so the payment record stays linked.");
    const { error } = await supabaseAdmin.from("enrollments").delete().eq("id", data.id);
    if (error) throw new Error("Could not cancel this enrollment.");
    await supabaseAdmin.from("audit_logs").insert({ actor_id: context.userId, action: "enrollment.cancel", entity_type: "enrollment", entity_id: data.id, details: { user_id: e.user_id, course_id: e.course_id } });
    return { ok: true };
  });

export const listCourseOptions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requirePermission(context, "courses.view");
    const { data } = await context.supabase.from("courses").select("id, title, status").order("title");
    return data ?? [];
  });

export const lq = {
  access: (courseId: string) => queryOptions({ queryKey: ["me", "course-access", courseId], queryFn: () => getMyCourseAccess({ data: { courseId } }) }),
  myCourses: () => queryOptions({ queryKey: ["me", "courses"], queryFn: () => listMyCourses() }),
  player: (slug: string) => queryOptions({ queryKey: ["me", "player", slug], queryFn: () => getPlayer({ data: { slug } }) }),
  curriculum: (courseId: string) => queryOptions({ queryKey: ["admin", "curriculum", courseId], queryFn: () => getCurriculum({ data: { courseId } }) }),
  enrollments: (courseId?: string) => queryOptions({ queryKey: ["admin", "enrollments", courseId ?? "all"], queryFn: () => listEnrollments({ data: courseId ? { courseId } : {} }) }),
  courseOptions: () => queryOptions({ queryKey: ["admin", "course-options"], queryFn: () => listCourseOptions() }),
};
