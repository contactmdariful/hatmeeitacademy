import { queryOptions } from "@tanstack/react-query";
import { rpc } from "@/shims/rpc";

/** Batches (cohorts), batch live classes and attendance. Handlers: app/Rpc/Handlers/BatchHandlers.php. */
const id = (fn: string) => `lib/batches.functions:${fn}`;

export type Batch = {
  id: string; course_id: string; course_title: string; name: string; starts_on: string | null; ends_on: string | null;
  capacity: number | null; status: "upcoming" | "running" | "completed"; schedule_text: string; students: number; sessions: number;
};
export type Person = { id: string; full_name: string; email: string; phone: string | null };
export type BatchSession = { id: string; title: string; starts_at: string; duration_minutes: number; join_url: string | null; recording_url: string | null; present: number };
export type AttendanceRow = Person & { status: "present" | "late" | "absent" | null; source: string | null; joined_at: string | null };
export type MyLive = {
  id: string; course_id: string; course_title: string; course_slug: string; title: string; starts_at: string; duration_minutes: number;
  has_link: boolean; can_join: boolean; ended: boolean; recording_url: string | null; attendance: string | null;
};

export type LiveOverviewRow = { id: string; course_id: string; course_title: string; title: string; starts_at: string; duration_minutes: number; join_url: string | null; recording_url: string | null; batch_id: string | null; batch_name: string | null; present: number };
export const adminLiveOverview = () => rpc<{ sessions: LiveOverviewRow[]; summary: { upcoming: number; thisWeek: number; runningBatches: number; openBatches: number } }>(id("adminLiveOverview"), {});
export const adminBatches = (courseId?: string) => rpc<{ batches: Batch[]; courses: { id: string; title: string; delivery: string }[] }>(id("adminBatches"), { courseId });
export const saveBatch = (d: Partial<Batch> & { courseId?: string }) => rpc<{ id: string }>(id("saveBatch"), d);
export const deleteBatch = (batchId: string) => rpc<{ ok: true }>(id("deleteBatch"), { id: batchId });
export const batchStudents = (batchId: string) => rpc<{ batch: { id: string; name: string; capacity: number | null; course_id: string }; members: (Person & { joined_at: string })[]; candidates: Person[] }>(id("batchStudents"), { batchId });
export const setBatchStudents = (d: { batchId: string; add?: string[]; remove?: string[] }) => rpc<{ added: number; removed: number; skipped: number }>(id("setBatchStudents"), d);
export const batchSessions = (batchId: string) => rpc<BatchSession[]>(id("batchSessions"), { batchId });
export const attendanceSheet = (sessionId: string) => rpc<{ session: { id: string; title: string; starts_at: string; batch_id: string | null }; students: AttendanceRow[] }>(id("attendanceSheet"), { sessionId });
export const markAttendance = (d: { sessionId: string; marks: { userId: string; status: "present" | "late" | "absent" | "clear" }[] }) => rpc<{ saved: number }>(id("markAttendance"), d);
export const attendanceReport = (d: { courseId?: string; batchId?: string }) => rpc<{ sessions: { id: string; title: string; starts_at: string }[]; total: number; students: (Person & { attended: number; percent: number | null })[] }>(id("attendanceReport"), d);
export const myLive = () => rpc<{ sessions: MyLive[]; batches: { id: string; course_id: string; name: string; schedule_text: string; starts_on: string | null; ends_on: string | null }[] }>(id("myLive"));
export const joinLive = (sessionId: string) => rpc<{ url: string }>(id("joinLive"), { sessionId });

export const bq = {
  overview: () => queryOptions({ queryKey: ["admin", "live-overview"], queryFn: adminLiveOverview }),
  list: (courseId?: string) => queryOptions({ queryKey: ["admin", "batches", courseId ?? "all"], queryFn: () => adminBatches(courseId) }),
  students: (batchId: string) => queryOptions({ queryKey: ["admin", "batch-students", batchId], queryFn: () => batchStudents(batchId) }),
  sessions: (batchId: string) => queryOptions({ queryKey: ["admin", "batch-sessions", batchId], queryFn: () => batchSessions(batchId) }),
  sheet: (sessionId: string) => queryOptions({ queryKey: ["admin", "attendance", sessionId], queryFn: () => attendanceSheet(sessionId) }),
  report: (d: { courseId?: string; batchId?: string }) => queryOptions({ queryKey: ["admin", "attendance-report", d.batchId ?? d.courseId], queryFn: () => attendanceReport(d), enabled: !!(d.batchId || d.courseId) }),
  mine: () => queryOptions({ queryKey: ["me", "live-batches"], queryFn: myLive }),
};
