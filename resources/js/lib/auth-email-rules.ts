export type EmailRequestState = "idle" | "sending" | "accepted" | "rate_limited" | "unavailable" | "failed";

export function classifyEmailError(error: unknown): Exclude<EmailRequestState, "idle" | "sending" | "accepted"> {
  const value = error && typeof error === "object" ? error as { status?: number; code?: string; message?: string } : {};
  const text = `${value.code ?? ""} ${value.message ?? ""}`;
  if (value.status === 429 || /rate_limit|too many|rate limit/i.test(text)) return "rate_limited";
  if (/email_provider_disabled|email.*disabled|smtp|sending.*not.*enabled/i.test(text)) return "unavailable";
  return "failed";
}

export function resendSeconds(until: number, now: number): number {
  return Math.max(0, Math.ceil((until - now) / 1000));
}