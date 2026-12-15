/** Replaces {{var}} placeholders; unknown vars become empty. Output is plain text (never HTML). */
export function renderTemplate(text: string, vars: Record<string, string | number | null | undefined>): string {
  return text.replace(/\{\{\s*(\w+)\s*\}\}/g, (_m, k: string) => String(vars[k] ?? ""));
}

/** Bangladesh mobile → 8801XXXXXXXXX (BulkSMS BD format), or null when invalid. */
export function normalizeBdPhone(input: string | null | undefined): string | null {
  if (!input) return null;
  const d = input.replace(/\D/g, "");
  const m = d.match(/^(?:880|0)?(1[3-9]\d{8})$/);
  return m ? `880${m[1]}` : null;
}

export const MAX_ATTEMPTS = 5;
/** Retry delay after the n-th failed attempt: 1, 5, 30, 120 minutes. */
export function retryDelayMinutes(attempts: number): number {
  return [1, 5, 30, 120][Math.min(Math.max(attempts, 1), 4) - 1]!;
}

export type Consent = "granted" | "denied" | null;
/** Tracking scripts load only when enabled and (consent not required or granted). */
export function trackingAllowed(enabled: boolean, requireConsent: boolean, consent: Consent): boolean {
  return enabled && (!requireConsent || consent === "granted");
}

/** Shared browser/server event id for purchase dedup. */
export const purchaseEventId = (orderId: string) => `purchase_${orderId}`;
