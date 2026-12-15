import { queryOptions } from "@tanstack/react-query";
import { rpc } from "@/shims/rpc";

export type CourseRow = { id: string; title: string; enrolled: number; completed: number; completion_rate: number; active_7d: number; rating: number | null };
export type CourseAnalytics = {
  enrolled: number; completed: number; inactive_14d: number; certificates: number;
  lessons: { id: string; title: string; type: string; completed: number; percent: number; avg_watched: number | null; drop_from_prev: number }[];
  exams: { title: string; attempts: number; pass_rate: number | null; avg_percent: number | null }[];
};
export const aq = {
  overview: () => queryOptions({ queryKey: ["admin", "analytics"], queryFn: () => rpc<{ courses: CourseRow[]; active_students_7d: number }>("lib/analytics.functions:analyticsOverview") }),
  course: (courseId: string) => queryOptions({ queryKey: ["admin", "analytics", courseId], queryFn: () => rpc<CourseAnalytics>("lib/analytics.functions:courseAnalytics", { courseId }), enabled: !!courseId }),
};
