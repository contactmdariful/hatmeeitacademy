export type Period = "monthly" | "six_monthly" | "yearly";

export const PERIOD_LABEL: Record<Period, string> = { monthly: "Monthly", six_monthly: "6 months", yearly: "Yearly" };
export const PERIOD_MONTHS: Record<Period, number> = { monthly: 1, six_monthly: 6, yearly: 12 };

/** A membership counts only when active and not past its expiry. */
export function membershipActive(m: { status: string; expires_at: string } | null | undefined, now = new Date()): boolean {
  return !!m && m.status === "active" && new Date(m.expires_at).getTime() > now.getTime();
}

/** Start of the current billing window: walks forward from starts_at in whole periods. */
export function currentWindowStart(startsAt: string, period: Period, now = new Date()): Date {
  const start = new Date(startsAt);
  const step = PERIOD_MONTHS[period];
  let cur = new Date(start);
  for (let i = 1; i < 1000; i++) {
    const next = new Date(start);
    next.setMonth(start.getMonth() + step * i);
    if (next.getTime() > now.getTime()) break;
    cur = next;
  }
  return cur;
}

/** Ticket limit per billing window; null limit means unlimited. */
export function ticketLimitReached(used: number, limit: number | null): boolean {
  return limit != null && used >= limit;
}

/** SLA deadline for the first staff response. */
export function slaDueAt(createdAt: Date, responseHours: number): Date {
  return new Date(createdAt.getTime() + responseHours * 3_600_000);
}

export function slaBreached(t: { due_at: string | null; first_response_at: string | null; status: string }, now = new Date()): boolean {
  if (!t.due_at || t.first_response_at || t.status === "resolved" || t.status === "closed") return false;
  return new Date(t.due_at).getTime() < now.getTime();
}

export function makeTicketNumber(d = new Date()): string {
  const ymd = d.toISOString().slice(2, 10).replace(/-/g, "");
  return `T${ymd}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
}
