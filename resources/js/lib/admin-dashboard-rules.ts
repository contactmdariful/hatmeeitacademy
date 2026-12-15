export function dashboardCapabilities(permissions: string[]) {
  const has = (key: string) => permissions.includes(key);
  return {
    users: has("students.view"), courses: has("courses.view"),
    orders: has("payments.view"), enrollments: has("enrollments.view"),
    classes: has("learning.announce"), activity: has("audit_logs.view"),
  };
}
export function enrollmentSeries(rows: { created_at: string }[], from: string, to: string) {
  const counts = new Map<string, number>();
  for (const row of rows) {
    const day = new Date(new Date(row.created_at).getTime() + 6 * 3600_000).toISOString().slice(0, 10);
    counts.set(day, (counts.get(day) ?? 0) + 1);
  }
  const result: { day: string; count: number }[] = [];
  for (let date = new Date(`${from}T00:00:00Z`); date.toISOString().slice(0, 10) <= to; date = new Date(date.getTime() + 86400_000)) {
    const day = date.toISOString().slice(0, 10);
    result.push({ day, count: counts.get(day) ?? 0 });
  }
  return result;
}
/** Percent change vs previous value; null when there is no previous baseline. */
export function pctChange(current: number, previous: number): number | null {
  if (!previous) return null;
  return Math.round(((current - previous) / previous) * 100);
}
/** This month to date vs the same days of last month, in Dhaka calendar days. */
export function monthCompare(now = Date.now()) {
  const today = new Date(now + 6 * 3600_000).toISOString().slice(0, 10);
  const [y, m, d] = today.split("-").map(Number) as [number, number, number];
  const py = m === 1 ? y - 1 : y, pm = m === 1 ? 12 : m - 1;
  const lastDay = new Date(Date.UTC(py, pm, 0)).getUTCDate();
  const pad = (n: number) => String(n).padStart(2, "0");
  return { cur: { from: `${today.slice(0, 7)}-01`, to: today }, prev: { from: `${py}-${pad(pm)}-01`, to: `${py}-${pad(pm)}-${pad(Math.min(d, lastDay))}` } };
}
export function timeAgo(iso: string, now = Date.now()) {
  const s = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  if (s < 60) return "just now";
  const m = Math.round(s / 60); if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60); if (h < 24) return `${h} hour${h === 1 ? "" : "s"} ago`;
  const d = Math.round(h / 24); return `${d} day${d === 1 ? "" : "s"} ago`;
}
const entityNames: Record<string, string> = { enrollments: "Enrollment", enrollment: "Enrollment", orders: "Order", order: "Order", courses: "Course", pages: "Page", blog_posts: "Blog post", profile: "Student account", profiles: "Student account", testimonials: "Review", mentors: "Mentor", certificates: "Certificate", refund_requests: "Refund request", lessons: "Lesson", nav_items: "Navigation item", home_sections: "Homepage section", site_settings: "Site settings", redirects: "Redirect", assignment_submissions: "Assignment submission", mentor_payouts: "Mentor payout", finance_adjustments: "Finance adjustment" };
const verbs: Record<string, string> = { insert: "created", update: "updated", delete: "deleted", create: "created", grant: "granted", revoke: "revoked", restore: "restored", verified: "verified", suspend: "suspended", reactivate: "reactivated" };
/** Readable title for an audit log entry, e.g. insert + orders -> "Order created". */
export function activityTitle(action: string, entity: string) {
  if (action === "payment.verified") return "Payment verified";
  const verb = action.split(".").pop() ?? action;
  const name = entityNames[entity] ?? entity.replaceAll("_", " ").replace(/^./, c => c.toUpperCase());
  return `${name} ${verbs[verb] ?? verb.replaceAll("_", " ")}`;
}
