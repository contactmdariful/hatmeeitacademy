// Account status, enrollment status and payment status are separate concepts.
export const studentSegments = ["all", "enrolled", "not_enrolled", "suspended"] as const;
export type StudentSegment = (typeof studentSegments)[number];
export const segmentLabels: Record<StudentSegment, string> = { all: "All registered", enrolled: "Enrolled", not_enrolled: "Not enrolled", suspended: "Suspended" };

/** Access state for one enrollment row, derived only from its own status and expiry. */
export function enrollmentAccess(e: { status: string; expires_at: string | null }, now = Date.now()): "active" | "expired" | "revoked" | "pending" {
  if (e.status === "revoked") return "revoked";
  if (e.status !== "active") return "pending";
  if (e.expires_at && Date.parse(e.expires_at) <= now) return "expired";
  return "active";
}
/** A student counts as enrolled only with at least one active, unexpired enrollment — never from orders or registration. */
export const isEnrolled = (rows: { status: string; expires_at: string | null }[], now = Date.now()) => rows.some(r => enrollmentAccess(r, now) === "active");
export const pageCount = (total: number, size: number) => Math.max(1, Math.ceil(total / size));
