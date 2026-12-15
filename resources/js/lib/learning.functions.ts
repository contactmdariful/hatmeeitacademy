import { createServerFn } from "@tanstack/react-start";
import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { createPublicServerClient } from "./server/public-client";
import { gradeQuiz } from "./learning-rules";
import { requireCurriculumAccess, curriculumOwner } from "./server/teaching.server";

type Ctx = { supabase: any; userId: string };
async function requirePermission(ctx: Ctx, key: string) {
  const { data } = await ctx.supabase.rpc("has_permission", { _user_id: ctx.userId, _permission: key });
  if (!data) throw new Error("You do not have permission for this action.");
}
async function requireTeach(ctx: Ctx, courseId: string, perm: string) {
  const { data } = await ctx.supabase.rpc("can_teach", { _user_id: ctx.userId, _course_id: courseId, _permission: perm });
  if (!data) throw new Error("You do not have permission for this course.");
}
const uuid = z.string().uuid();

// ---------------- Student: quiz & assignment ----------------

export const getLessonActivity = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ lessonId: uuid }).parse(i))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: l } = await supabaseAdmin.from("lessons").select("id, course_id, lesson_type, pass_percent, is_published, is_preview").eq("id", data.lessonId).maybeSingle();
    if (!l || !l.is_published) throw new Error("Lesson not found.");
    const [{ data: enrolled }, { data: staff }] = await Promise.all([
      context.supabase.rpc("is_enrolled", { _user_id: context.userId, _course_id: l.course_id }),
      context.supabase.rpc("has_permission", { _user_id: context.userId, _permission: "courses.view" }),
    ]);
    if (!enrolled && !staff && !l.is_preview) throw new Error("Enroll in this course to continue.");
    if (enrolled && !staff) await (await import("./server/learning.server")).assertLessonOpen(context.userId, { ...l, drip_days: (await context.supabase.from("lessons").select("drip_days").eq("id", l.id).single()).data?.drip_days ?? 0 });
    if (l.lesson_type === "quiz") {
      const [{ data: qs }, { data: attempts }] = await Promise.all([
        supabaseAdmin.from("quiz_questions").select("id, question, options").eq("lesson_id", l.id).order("sort_order").order("created_at"),
        supabaseAdmin.from("quiz_attempts").select("score, total, passed, created_at").eq("user_id", context.userId).eq("lesson_id", l.id).order("created_at", { ascending: false }).limit(5),
      ]);
      // Correct answers are never sent to the browser.
      return { kind: "quiz" as const, passPercent: l.pass_percent, questions: (qs ?? []) as { id: string; question: string; options: string[] }[], attempts: attempts ?? [] };
    }
    if (l.lesson_type === "assignment") {
      const { data: sub } = await supabaseAdmin.from("assignment_submissions").select("body, link_url, status, grade, feedback, updated_at").eq("user_id", context.userId).eq("lesson_id", l.id).maybeSingle();
      return { kind: "assignment" as const, submission: sub ?? null };
    }
    return { kind: "none" as const };
  });

export const submitQuiz = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ lessonId: uuid, answers: z.array(z.number().int().min(-1).max(20).nullable()).max(200) }).parse(i))
  .handler(async ({ data, context }) => {
    await (await import("./server/access.server")).requireStudent(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const learn = await import("./server/learning.server");
    const { data: l } = await supabaseAdmin.from("lessons").select("id, course_id, lesson_type, pass_percent, is_published, drip_days").eq("id", data.lessonId).maybeSingle();
    if (!l || l.lesson_type !== "quiz") throw new Error("Quiz not found.");
    await learn.assertLessonOpen(context.userId, l);
    const { data: qs } = await supabaseAdmin.from("quiz_questions").select("correct_index").eq("lesson_id", l.id).order("sort_order").order("created_at");
    const g = gradeQuiz((qs ?? []).map((q) => q.correct_index), data.answers, l.pass_percent);
    await supabaseAdmin.from("quiz_attempts").insert({ user_id: context.userId, lesson_id: l.id, course_id: l.course_id, score: g.score, total: g.total, passed: g.passed, answers: data.answers });
    let certificateCode: string | null = null;
    if (g.passed) certificateCode = (await learn.recordProgress(context.userId, l.id, l.course_id, true)).certificateCode;
    return { ...g, certificateCode };
  });

export const submitAssignment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({
    lessonId: uuid, body: z.string().trim().min(1).max(20000), link_url: z.string().trim().url().max(500).or(z.literal("")),
  }).parse(i))
  .handler(async ({ data, context }) => {
    await (await import("./server/access.server")).requireStudent(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const learn = await import("./server/learning.server");
    const { data: l } = await supabaseAdmin.from("lessons").select("id, course_id, lesson_type, is_published, drip_days").eq("id", data.lessonId).maybeSingle();
    if (!l || l.lesson_type !== "assignment") throw new Error("Assignment not found.");
    await learn.assertLessonOpen(context.userId, l);
    const { data: existing } = await supabaseAdmin.from("assignment_submissions").select("status").eq("user_id", context.userId).eq("lesson_id", l.id).maybeSingle();
    if (existing?.status === "graded") throw new Error("This assignment is already graded.");
    const { error } = await supabaseAdmin.from("assignment_submissions").upsert(
      { user_id: context.userId, lesson_id: l.id, course_id: l.course_id, body: data.body, link_url: data.link_url || null, status: "submitted" },
      { onConflict: "user_id,lesson_id" });
    if (error) throw new Error("Could not submit.");
    return { ok: true, certificateCode: null };
  });

// ---------------- Student: feed & certificates ----------------

export const listMyAssignments = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase.from("assignment_submissions")
      .select("id, lesson_id, status, grade, feedback, updated_at, lesson:lessons(title), course:courses(title, slug)")
      .eq("user_id", context.userId).order("updated_at", { ascending: false }).limit(100);
    if (error) throw new Error("Could not load assignments.");
    return data ?? [];
  });

export const getCourseFeed = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ courseId: uuid }).parse(i))
  .handler(async ({ data, context }) => {
    const [{ data: ann }, { data: live }] = await Promise.all([
      context.supabase.from("announcements").select("id, title, body, created_at").eq("course_id", data.courseId).order("created_at", { ascending: false }).limit(20),
      context.supabase.from("live_sessions").select("id, title, starts_at, duration_minutes, join_url, recording_url").eq("course_id", data.courseId).order("starts_at", { ascending: true }),
    ]);
    return { announcements: ann ?? [], live: live ?? [] };
  });

export const listMyCertificates = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await context.supabase.from("certificates").select("code, course_title, issued_at, revoked").eq("user_id", context.userId).order("issued_at", { ascending: false });
    return data ?? [];
  });

export const verifyCertificate = createServerFn({ method: "GET" })
  .inputValidator((i: unknown) => z.object({ code: z.string().trim().max(40) }).parse(i))
  .handler(async ({ data }) => {
    const { data: rows } = await createPublicServerClient().rpc("verify_certificate", { _code: data.code });
    return ((rows ?? [])[0] ?? null) as null | { code: string; student_name: string; course_title: string; issued_at: string; revoked: boolean };
  });

// ---------------- Staff: quiz questions ----------------

export const listQuestions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ lessonId: uuid }).parse(i))
  .handler(async ({ data, context }) => {
    await requireCurriculumAccess(context,await curriculumOwner(context,"lesson",data.lessonId));
    const { data: rows } = await context.supabase.from("quiz_questions").select("*").eq("lesson_id", data.lessonId).order("sort_order").order("created_at");
    return rows ?? [];
  });

export const saveQuestion = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({
    id: uuid.optional(), lessonId: uuid, question: z.string().trim().min(1).max(2000),
    options: z.array(z.string().trim().min(1).max(500)).min(2).max(8), correct_index: z.number().int().min(0), sort_order: z.number().int().min(0).max(10000),
  }).refine((v) => v.correct_index < v.options.length, "Pick the correct option").parse(i))
  .handler(async ({ data, context }) => {
    await requireCurriculumAccess(context,await curriculumOwner(context,"lesson",data.lessonId));
    if(data.id){const {data:old}=await context.supabase.from("quiz_questions").select("lesson_id").eq("id",data.id).single();if(old?.lesson_id!==data.lessonId)throw new Error("Question belongs to another lesson.");}
    const row = { lesson_id: data.lessonId, question: data.question, options: data.options, correct_index: data.correct_index, sort_order: data.sort_order };
    const q = data.id ? context.supabase.from("quiz_questions").update(row).eq("id", data.id) : context.supabase.from("quiz_questions").insert(row);
    const { data: saved, error } = await q.select("*").single();
    if (error) throw new Error("Could not save question");
    return saved;
  });

export const deleteQuestion = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ id: uuid }).parse(i))
  .handler(async ({ data, context }) => {
    const {data:question}=await context.supabase.from("quiz_questions").select("lesson_id").eq("id",data.id).single();
    if(!question)throw new Error("Question unavailable.");
    await requireCurriculumAccess(context,await curriculumOwner(context,"lesson",question.lesson_id));
    await context.supabase.from("quiz_questions").delete().eq("id", data.id);
    return { ok: true };
  });

// ---------------- Staff/mentor: grading ----------------

export const listSubmissions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ status: z.enum(["submitted", "graded"]).optional() }).parse(i ?? {}))
  .handler(async ({ data, context }) => {
    await requirePermission(context, "learning.grade");
    let q = context.supabase.from("assignment_submissions")
      .select("id, body, link_url, status, grade, feedback, created_at, updated_at, user_id, lesson:lessons(title), course:courses(id, title), student:profiles(full_name, email, phone)")
      .order("updated_at", { ascending: false }).limit(200);
    if (data.status) q = q.eq("status", data.status);
    const { data: rows } = await q; // RLS limits mentors to their assigned courses
    return (rows ?? []) as any[];
  });

export const gradeSubmission = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ id: uuid, grade: z.number().int().min(0).max(100), feedback: z.string().max(5000) }).parse(i))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: s } = await supabaseAdmin.from("assignment_submissions").select("id, course_id, lesson_id, user_id").eq("id", data.id).maybeSingle();
    if (!s) throw new Error("Submission not found");
    await requireTeach(context, s.course_id, "learning.grade");
    const { data: row, error } = await supabaseAdmin.from("assignment_submissions")
      .update({ status: "graded", grade: data.grade, feedback: data.feedback, graded_by: context.userId, graded_at: new Date().toISOString() })
      .eq("id", s.id).select("id, status, grade").single();
    if (error) throw new Error("Could not save grade");
    const learn = await import("./server/learning.server");
    const { data: lesson } = await supabaseAdmin.from("lessons").select("course_id, is_published, drip_days").eq("id", s.lesson_id).single();
    if (lesson) {
      await learn.assertLessonOpen(s.user_id, lesson);
      await learn.recordProgress(s.user_id, s.lesson_id, s.course_id, true);
    }
    return row;
  });

// ---------------- Staff/mentor: announcements & live ----------------

export const listTeachCourses = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requirePermission(context, "learning.announce");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: all } = await supabaseAdmin.from("courses").select("id, title").order("title");
    const out: { id: string; title: string }[] = [];
    for (const c of all ?? []) {
      const { data: ok } = await context.supabase.rpc("can_teach", { _user_id: context.userId, _course_id: c.id, _permission: "learning.announce" });
      if (ok) out.push(c);
    }
    return out;
  });

export const saveAnnouncement = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ id: uuid.optional(), courseId: uuid, title: z.string().trim().min(1).max(200), body: z.string().max(10000) }).parse(i))
  .handler(async ({ data, context }) => {
    await requireTeach(context, data.courseId, "learning.announce");
    const row = { course_id: data.courseId, title: data.title, body: data.body, created_by: context.userId };
    const q = data.id ? context.supabase.from("announcements").update(row).eq("id", data.id) : context.supabase.from("announcements").insert(row);
    const { data: saved, error } = await q.select("*").single();
    if (error) throw new Error("Could not save announcement");
    return saved;
  });

export const saveLiveSession = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({
    id: uuid.optional(), courseId: uuid, title: z.string().trim().min(1).max(200), starts_at: z.string().datetime({ offset: true }),
    duration_minutes: z.number().int().min(5).max(600), join_url: z.string().trim().url().max(500).or(z.literal("")), recording_url: z.string().trim().url().max(500).or(z.literal("")),
  }).parse(i))
  .handler(async ({ data, context }) => {
    await requireTeach(context, data.courseId, "learning.announce");
    const row = { course_id: data.courseId, title: data.title, starts_at: data.starts_at, duration_minutes: data.duration_minutes, join_url: data.join_url || null, recording_url: data.recording_url || null, created_by: context.userId };
    const q = data.id ? context.supabase.from("live_sessions").update(row).eq("id", data.id) : context.supabase.from("live_sessions").insert(row);
    const { data: saved, error } = await q.select("*").single();
    if (error) throw new Error("Could not save live session");
    return saved;
  });

export const deleteFeedItem = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ kind: z.enum(["announcement", "live"]), id: uuid }).parse(i))
  .handler(async ({ data, context }) => {
    const {data:item}=await context.supabase.from(data.kind === "live" ? "live_sessions" : "announcements").select("course_id").eq("id",data.id).single();
    if(!item)throw new Error("Item unavailable.");
    await requireTeach(context,item.course_id,"learning.announce");
    const { error } = await context.supabase.from(data.kind === "live" ? "live_sessions" : "announcements").delete().eq("id", data.id);
    if (error) throw new Error("Could not delete");
    return { ok: true };
  });

export const learnq = {
  assignments: () => queryOptions({ queryKey: ["me", "assignments"], queryFn: () => listMyAssignments() }),
  activity: (lessonId: string) => queryOptions({ queryKey: ["me", "activity", lessonId], queryFn: () => getLessonActivity({ data: { lessonId } }) }),
  feed: (courseId: string) => queryOptions({ queryKey: ["me", "feed", courseId], queryFn: () => getCourseFeed({ data: { courseId } }) }),
  certificates: () => queryOptions({ queryKey: ["me", "certificates"], queryFn: () => listMyCertificates() }),
  verify: (code: string) => queryOptions({ queryKey: ["public", "certificate", code], queryFn: () => verifyCertificate({ data: { code } }) }),
  questions: (lessonId: string) => queryOptions({ queryKey: ["admin", "questions", lessonId], queryFn: () => listQuestions({ data: { lessonId } }) }),
  submissions: (status?: "submitted" | "graded") => queryOptions({ queryKey: ["admin", "submissions", status ?? "all"], queryFn: () => listSubmissions({ data: status ? { status } : {} }) }),
  teachCourses: () => queryOptions({ queryKey: ["admin", "teach-courses"], queryFn: () => listTeachCourses() }),
  feedAdmin: (courseId: string) => queryOptions({ queryKey: ["me", "feed", courseId], queryFn: () => getCourseFeed({ data: { courseId } }) }),
};
