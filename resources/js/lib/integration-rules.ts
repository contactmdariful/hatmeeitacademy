export type IntegrationKey = "email" | "sms" | "bkash" | "paystation" | "meta" | "tiktok" | "ga4";
export type TestResult = { ok: boolean; message: string; at: string };
export type IntegrationState = "not_configured" | "unverified" | "verified" | "failed";
/** Providers that have a real, documented test we can run. Others are verified only by live traffic. */
export type TestableKey = "email" | "sms" | "bkash" | "paystation" | "meta" | "tiktok";

export const INTEGRATIONS: { key: IntegrationKey; secrets: string[]; optional?: string[]; setting?: "meta_pixel_id" | "tiktok_pixel_id" | "ga4_id" }[] = [
  { key: "email", secrets: ["SMTP_HOST", "SMTP_PORT", "SMTP_ENCRYPTION", "EMAIL_FROM"], optional: ["SMTP_USERNAME", "SMTP_PASSWORD", "EMAIL_FROM_NAME", "EMAIL_REPLY_TO"] },
  { key: "sms", secrets: ["BULKSMSBD_API_KEY", "BULKSMSBD_SENDER_ID"], optional: ["BULKSMSBD_BASE_URL"] },
  { key: "bkash", secrets: ["BKASH_USERNAME", "BKASH_PASSWORD", "BKASH_APP_KEY", "BKASH_APP_SECRET"], optional: ["BKASH_BASE_URL"] },
  { key: "paystation", secrets: ["PAYSTATION_MERCHANT_ID", "PAYSTATION_PASSWORD"], optional: ["PAYSTATION_BASE_URL"] },
  { key: "meta", secrets: ["META_CAPI_TOKEN"], setting: "meta_pixel_id" },
  { key: "tiktok", secrets: ["TIKTOK_EVENTS_TOKEN"], setting: "tiktok_pixel_id" },
  { key: "ga4", secrets: ["GA4_API_SECRET"], setting: "ga4_id" },
];

export const TESTABLE: readonly TestableKey[] = ["email", "sms", "bkash", "paystation", "meta", "tiktok"];

/** Entered credentials alone never count as working: only a real successful test does. */
export function integrationState(configured: boolean, last: TestResult | null): IntegrationState {
  if (!configured) return "not_configured";
  if (!last) return "unverified";
  return last.ok ? "verified" : "failed";
}

/** bKash environment is decided by the base URL secret; default is the live tokenized endpoint. */
export function bkashEnvironment(baseUrl: string | undefined): "sandbox" | "live" {
  return baseUrl && /sandbox/i.test(baseUrl) ? "sandbox" : "live";
}

/** Every credential name the admin panel may save, per provider. */
export function credentialNames(key: IntegrationKey): string[] {
  const i = INTEGRATIONS.find((x) => x.key === key);
  return i ? [...i.secrets, ...(i.optional ?? [])] : [];
}
/** Base-URL fields must be https; other values are trimmed, non-empty, single-line. */
export function validateCredential(name: string, value: string): string | null {
  const v = value.trim();
  if (!v) return "Value is empty.";
  if (v.length > 2000 || /[\r\n]/.test(v)) return "Value must be a single line.";
  if (name.endsWith("_BASE_URL")) { try { const u = new URL(v); if (u.protocol !== "https:") return "Base URL must start with https://"; } catch { return "Base URL is not a valid address."; } }
  return null;
}
