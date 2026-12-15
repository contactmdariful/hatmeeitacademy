export function activeCourseIds(rows: { course_id: string; status: string; expires_at: string | null }[], now: number) {
  return rows.filter((row) => row.status === "active" && (!row.expires_at || new Date(row.expires_at).getTime() > now)).map((row) => row.course_id);
}
export function classState(startsAt: string, minutes: number, now: number): "upcoming" | "live" | "ended" {
  const start = new Date(startsAt).getTime();
  return now < start ? "upcoming" : now < start + minutes * 60000 ? "live" : "ended";
}
export function safeClassUrl(url: string | null) {
  if (!url) return null;
  try { const parsed = new URL(url); return parsed.protocol === "https:" ? url : null; } catch { return null; }
}
export type CourseTab = "In Progress" | "Completed" | "Not Started";
export function courseTab(done: number, total: number): CourseTab {
  return total > 0 && done >= total ? "Completed" : done > 0 ? "In Progress" : "Not Started";
}
export function unreadCount(dates: string[], seenAt: string | null) {
  const seen = seenAt ? new Date(seenAt).getTime() : -Infinity;
  return dates.filter((d) => new Date(d).getTime() > seen).length;
}
export function timeAgo(date: string, now: number) {
  const m = Math.max(0, Math.floor((now - new Date(date).getTime()) / 60000));
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60); if (h < 24) return `${h} hour${h > 1 ? "s" : ""} ago`;
  const d = Math.floor(h / 24); return `${d} day${d > 1 ? "s" : ""} ago`;
}
