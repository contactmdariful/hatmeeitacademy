import { createServerFn } from "@tanstack/react-start";
import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const filters = z.object({ search: z.string().max(100).default(""), status: z.string().default("all"), delivery: z.string().default("all"), category: z.string().default("all"), page: z.number().int().min(1).default(1) });
export type CourseFilters = z.infer<typeof filters>;
export const listBuilderCourses = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).inputValidator((v: unknown) => filters.parse(v)).handler(async ({ data, context }) => {
  const { data: allowed } = await context.supabase.rpc("has_permission", { _user_id: context.userId, _permission: "courses.update" });
  if (!allowed) throw new Error("Course editing permission required.");
  let q = context.supabase.from("courses").select("*,course_mentors(mentor_id)", { count: "exact" }).order("created_at", { ascending: false });
  const term = data.search.replace(/[%_,()\\]/g, " ").trim();
  if (term) q = q.ilike("title", `%${term}%`);
  if (data.status !== "all") q = q.eq("status", data.status);
  if (data.delivery !== "all") q = q.eq("delivery", data.delivery);
  if (data.category !== "all") q = q.eq("category_id", data.category);
  const { data: rows, count, error } = await q.range((data.page - 1) * 20, data.page * 20 - 1);
  if (error) throw new Error("Could not load courses.");
  return { rows: (rows ?? []).map(({ course_mentors, ...r }) => ({ ...r, mentor_ids: (course_mentors ?? []).map((m) => m.mentor_id), stats: { enrolled: 0, completed: 0, lessons: 0 } })), count: count ?? 0 };
});
export const duplicateBuilderCourse = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((v: unknown) => z.object({ id: z.string().uuid() }).parse(v)).handler(async ({ data, context }) => {
  const { data: row, error } = await context.supabase.rpc("duplicate_course_builder", { _id: data.id });
  if (error) throw new Error("Could not duplicate the course.");
  return row;
});
export const builderCourseQuery = (v: CourseFilters) => queryOptions({ queryKey: ["admin", "builder-courses", v], queryFn: () => listBuilderCourses({ data: v }) });

export const coursePinSchema = z.object({ id: z.string().uuid(), pinned: z.boolean(), position: z.number().int().min(1).max(100000) });
export const setCourseHomePin = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((v: unknown) => coursePinSchema.parse(v)).handler(async ({ data, context }) => {
  const { data: row, error } = await context.supabase.rpc("set_course_home_pin", { _id: data.id, _pinned: data.pinned, _position: data.position });
  if (error) throw new Error("Could not update the homepage pin. Course editing and publication permissions are required.");
  return row;
});