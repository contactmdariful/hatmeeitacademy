export { effectivePrice } from "./lms-rules";

/** Refund window in days after payment. */
export const REFUND_WINDOW_DAYS = 7;

export function refundEligible(status: string, paidAt: string | null, now: Date = new Date()): boolean {
  if (status !== "paid" || !paidAt) return false;
  return now.getTime() - new Date(paidAt).getTime() <= REFUND_WINDOW_DAYS * 86_400_000;
}

/** e.g. HIA-261023-7K2Q9X — unique enough with DB unique constraint as backstop. */
export function makeOrderNumber(now: Date = new Date()): string {
  const d = now.toISOString().slice(2, 10).replace(/-/g, "");
  const alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return `HIA-${d}-${Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("")}`;
}
