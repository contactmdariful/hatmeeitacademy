import { createServerFn } from "@tanstack/react-start";
import { queryOptions } from "@tanstack/react-query";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { activeCourseIds, safeClassUrl, unreadCount } from "./student-rules";

export const getMyStudentFeed = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await (await import("./server/access.server")).requireStudent(context);
    const { supabase, userId } = context;
    const { data: enrollments, error: enrollmentError } = await supabase.from("enrollments").select("course_id, status, expires_at").eq("user_id", userId);
    if (enrollmentError) throw new Error("Could not load your enrollments.");
    const ids = activeCourseIds(enrollments ?? [], Date.now());
    const [live, announcements, progress, assignments, certificates, reads, replies] = await Promise.all([
      ids.length ? supabase.from("live_sessions").select("id, title, starts_at, duration_minutes, join_url, recording_url, course:courses(title, slug)").in("course_id", ids).order("starts_at") : Promise.resolve({ data: [], error: null }),
      ids.length ? supabase.from("announcements").select("id, title, body, created_at, course:courses(title, slug)").in("course_id", ids).order("created_at", { ascending: false }).limit(50) : Promise.resolve({ data: [], error: null }),
      supabase.from("lesson_progress").select("lesson_id, completed_at, lesson:lessons(title), course:courses(title, slug)").eq("user_id", userId).order("completed_at", { ascending: false }).limit(20),
      supabase.from("assignment_submissions").select("id, updated_at, status, lesson:lessons(title), course:courses(title, slug)").eq("user_id", userId).order("updated_at", { ascending: false }).limit(20),
      supabase.from("certificates").select("code, issued_at, course_title").eq("user_id", userId).eq("revoked", false).order("issued_at", { ascending: false }).limit(20),
      supabase.from("student_message_reads").select("seen_at").eq("user_id", userId).maybeSingle(),
      supabase.from("ticket_messages").select("created_at, ticket:support_tickets!inner(user_id)").eq("ticket.user_id", userId).eq("is_staff", true).eq("is_internal", false).order("created_at", { ascending: false }).limit(100),
    ]);
    if (live.error || announcements.error || progress.error || assignments.error || certificates.error) throw new Error("Could not load your learning activity.");
    const activity = [
      ...(progress.data ?? []).map((row) => ({ id: `lesson-${row.lesson_id}`, kind: "lesson", title: row.lesson?.title || "Lesson completed", course: row.course?.title || "", slug: row.course?.slug || null, lessonId: row.lesson_id, date: row.completed_at, code: null as string | null })),
      ...(assignments.data ?? []).map((row) => ({ id: `assignment-${row.id}`, kind: "assignment", title: `${row.status === "graded" ? "Assignment graded" : "Assignment submitted"}: ${row.lesson?.title || "Assignment"}`, course: row.course?.title || "", slug: row.course?.slug || null, lessonId: null as string | null, date: row.updated_at, code: null as string | null })),
      ...(certificates.data ?? []).map((row) => ({ id: `certificate-${row.code}`, kind: "certificate", title: "Certificate earned", course: row.course_title, slug: null as string | null, lessonId: null as string | null, date: row.issued_at, code: row.code })),
    ].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 30);
    const seenAt = reads.data?.seen_at ?? null;
    const unread = unreadCount([...(announcements.data ?? []).map((a) => a.created_at), ...(replies.data ?? []).map((r) => r.created_at)], seenAt);
    return { unread, live: (live.data ?? []).map((row) => ({ ...row, join_url: safeClassUrl(row.join_url), recording_url: safeClassUrl(row.recording_url) })), announcements: announcements.data ?? [], activity };
  });
export const studentFeedQuery = () => queryOptions({ queryKey: ["me", "student-feed"], queryFn: () => getMyStudentFeed(), refetchInterval: 60000 });

export const markMessagesSeen = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await (await import("./server/access.server")).requireStudent(context);
    const { error } = await context.supabase.from("student_message_reads").upsert({ user_id: context.userId, seen_at: new Date().toISOString() });
    if (error) throw new Error("Could not update messages.");
    return { ok: true };
  });

export const listMyWishlist = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await (await import("./server/access.server")).requireStudent(context);
    const { data, error } = await context.supabase.from("wishlist_items").select("course_id, created_at, course:courses(id, title, slug, subtitle, cover_url, price, sale_price)").eq("user_id", context.userId).order("created_at", { ascending: false });
    if (error) throw new Error("Could not load your wishlist.");
    return (data ?? []).filter((r) => r.course);
  });
export const wishlistQuery = () => queryOptions({ queryKey: ["me", "wishlist"], queryFn: () => listMyWishlist() });

export const toggleWishlist = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { courseId: string; saved: boolean }) => {
    if (!/^[0-9a-f-]{36}$/i.test(d.courseId)) throw new Error("Invalid course");
    return { courseId: d.courseId, saved: !!d.saved };
  })
  .handler(async ({ context, data }) => {
    await (await import("./server/access.server")).requireStudent(context);
    const q = context.supabase.from("wishlist_items");
    const { error } = data.saved ? await q.upsert({ user_id: context.userId, course_id: data.courseId }) : await q.delete().eq("user_id", context.userId).eq("course_id", data.courseId);
    if (error) throw new Error("Could not update your wishlist.");
    return { courseId: data.courseId, saved: data.saved };
  });
