import { createServerFn } from "@tanstack/react-start";
import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { dashboardCapabilities, monthCompare } from "./admin-dashboard-rules";
import { fillDays, rangeBounds, validRange } from "./date-range";

export type DashboardStats = {
  registered?: number; enrolled?: number; notEnrolled?: number; newRegistrations?: number;
  activeCourses?: number; totalCourses?: number; newEnrollments?: number;
  orders?: number; revenue?: number; refunded?: number; pendingPayments?: number; pendingAmount?: number;
  activeMemberships?: number; expiringMemberships?: number;
  enrollmentSeries?: { day: string; count: number }[]; revenueSeries?: { day: string; count: number }[];
};

export type DashboardInsights = {
  progress?: { completed: number; inProgress: number; notStarted: number; total: number };
  journey?: { active7: number; completedStudents: number };
  orderStatus?: Record<string, number>;
  courses?: { id: string; title: string; price: number; enrolled: number; completed: number }[];
  ops?: Record<string, number>;
};

export const getDashboardDetails = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ from: z.string(), to: z.string() }).refine(v => validRange(v.from, v.to), "Invalid date range").parse(input))
  .handler(async ({ context, data }) => {
    const { supabase: db } = context;
    // One permission read (instead of two sequential round trips) gates and shapes the dashboard.
    const permissions = await db.rpc("my_permissions");
    if (permissions.error) throw new Error("Could not verify dashboard permissions.");
    const keys = (permissions.data ?? []).map((p) => p.permission_key);
    if (!keys.includes("dashboard.view")) throw new Error("You do not have permission for this dashboard.");
    const capabilities = dashboardCapabilities(keys);
    const { start, end } = rangeBounds(data.from, data.to);
    const check = <T,>(result: { data: T; error: unknown }) => {
      if (result.error) throw new Error("Could not load dashboard records. Please try again.");
      return result.data;
    };
    const mc = monthCompare();
    const cb = rangeBounds(mc.cur.from, mc.cur.to), pb = rangeBounds(mc.prev.from, mc.prev.to);
    const [statsRes, curRes, prevRes, users, orders, classes, activity] = await Promise.all([
      (db.rpc as any)("admin_dashboard_stats", { _start: start, _end: end }),
      (db.rpc as any)("admin_dashboard_stats", { _start: cb.start, _end: cb.end }),
      (db.rpc as any)("admin_dashboard_stats", { _start: pb.start, _end: pb.end }),
      capabilities.users ? (db.rpc as any)("admin_students", { _search: "", _segment: "all", _limit: 5, _offset: 0 }).then(check) : [],
      capabilities.orders ? db.from("orders").select("id,order_number,item_title,amount,status,created_at,student:profiles(full_name)").order("created_at", { ascending: false }).limit(5).then(check) : [],
      capabilities.classes ? db.from("live_sessions").select("id,title,starts_at,duration_minutes,join_url,course:courses(title)").gte("starts_at", new Date().toISOString()).order("starts_at").limit(3).then(check) : [],
      capabilities.activity ? db.from("audit_logs").select("id,action,entity_type,created_at").order("created_at", { ascending: false }).limit(5).then(check) : [],
    ]);
    if (statsRes.error) throw new Error("Could not load dashboard totals.");
    const stats = (statsRes.data ?? {}) as DashboardStats;
    if (stats.enrollmentSeries) stats.enrollmentSeries = fillDays(stats.enrollmentSeries, data.from, data.to);
    if (stats.revenueSeries) stats.revenueSeries = fillDays(stats.revenueSeries, data.from, data.to);
    const pick = (r: any) => { const v = (r?.data ?? {}) as DashboardStats; return { newRegistrations: v.newRegistrations, newEnrollments: v.newEnrollments, orders: v.orders, revenue: v.revenue }; };
    return { capabilities, insights: {} as DashboardInsights, from: data.from, to: data.to, stats, month: { cur: pick(curRes), prev: pick(prevRes) }, users: ((users ?? []) as any[]).map(u => ({ id: u.id as string, full_name: u.full_name as string, email: u.email as string | null, status: u.status as string, created_at: u.created_at as string })), orders: orders ?? [], classes: classes ?? [], activity: activity ?? [] };
  });
export const dashboardDetailsQuery = (from: string, to: string) => queryOptions({ queryKey: ["admin", "dashboard-details", from, to], queryFn: () => getDashboardDetails({ data: { from, to } }), refetchInterval: 60_000 });
