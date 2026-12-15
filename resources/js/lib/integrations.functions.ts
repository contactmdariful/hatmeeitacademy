import { createServerFn } from "@tanstack/react-start";
import { inspectInput, PROVIDER_LIMITS } from "./input-budget";
import { safeIntegrationFailure } from "./response-security";
import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { INTEGRATIONS, credentialNames, validateCredential, bkashEnvironment, integrationState, type TestResult } from "./integration-rules";

async function requirePerm(ctx: { supabase: any; userId: string }, key: string) {
  const { data } = await ctx.supabase.rpc("has_permission", { _user_id: ctx.userId, _permission: key });
  if (!data) throw new Error("You do not have permission for this action.");
}

/** Which secret names are set (booleans only — values never leave the server) plus last real test result. */
export const getIntegrationStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: a } = await context.supabase.rpc("has_permission", { _user_id: context.userId, _permission: "settings.manage" });
    if (!a) await requirePerm(context, "settings.integrations.manage");
    const { loadCredentials, credSource, credLocked, encryptionKeyMissing } = await import("./server/credentials.server");
    await loadCredentials();
    const keyMissing = encryptionKeyMissing();
    const [{ data: logs }, { data: t }] = await Promise.all([
      context.supabase.from("audit_logs").select("entity_id, details, created_at").eq("action", "integration.test").order("created_at", { ascending: false }).limit(200),
      context.supabase.from("tracking_settings").select("meta_pixel_id, tiktok_pixel_id, ga4_id").eq("id", 1).maybeSingle(),
    ]);
    return INTEGRATIONS.map((i) => {
      const secrets = i.secrets.map((name) => ({ name, set: !!credSource(name), source: credSource(name), locked: !credSource(name) && credLocked(name) }));
      const optional = (i.optional ?? []).map((name) => ({ name, set: !!credSource(name), source: credSource(name), locked: !credSource(name) && credLocked(name) }));
      const settingSet = i.setting ? !!(t as any)?.[i.setting] : true;
      const last: any = (logs ?? []).find((l: any) => l.entity_id === i.key);
      const lastTest: TestResult | null = last ? { ok: !!last.details?.ok, message: String(last.details?.message ?? ""), at: last.created_at } : null;
      return { key: i.key, secrets, optional, settingSet, lastTest, keyMissing, state: integrationState(secrets.every((s) => s.set) && settingSet, lastTest) };
    });
  });

/** Non-secret runtime details shown on settings pages (sender address, gateway environment, callback URLs). */
export const getProviderDetails = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requirePerm(context, "settings.manage");
    const { siteOrigin } = await import("./server/comms.server");
    const origin = siteOrigin();
    const { loadCredentials, cred } = await import("./server/credentials.server");
    await loadCredentials();
    const { data: attempts } = await context.supabase.from("payment_attempts").select("id, gateway, invoice_number, amount, status, created_at, verified_at").order("created_at", { ascending: false }).limit(40);
    return {
      emailFrom: cred("EMAIL_FROM") ?? null,
      smtp: { host: cred("SMTP_HOST") ?? null, port: cred("SMTP_PORT") ?? null, encryption: cred("SMTP_ENCRYPTION") ?? null, username: cred("SMTP_USERNAME") ?? null, fromName: cred("EMAIL_FROM_NAME") ?? null, replyTo: cred("EMAIL_REPLY_TO") ?? null, passwordSet: !!cred("SMTP_PASSWORD") },
      bkashEnv: bkashEnvironment(cred("BKASH_BASE_URL")),
      paystationEnv: bkashEnvironment(cred("PAYSTATION_BASE_URL")),
      callbacks: { bkash: `${origin}/api/public/payments/bkash/callback`, paystation: `${origin}/api/public/payments/paystation/callback`, dispatch: `${origin}/api/public/comms/dispatch` },
      attempts: (attempts ?? []) as { id: string; gateway: string; invoice_number: string; amount: number; status: string; created_at: string; verified_at: string | null }[],
    };
  });

export const runIntegrationTest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({
    key: z.enum(["email", "sms", "bkash", "paystation", "meta", "tiktok"]),
    phone: z.string().trim().max(20).optional(),
    email: z.string().trim().max(200).optional(),
    testCode: z.string().trim().max(40).regex(/^[A-Za-z0-9_-]*$/).optional(),
  }).parse(d))
  .handler(async ({ context, data }) => {
    await requirePerm(context, data.key === "meta" || data.key === "tiktok" ? "settings.integrations.manage" : "settings.manage");
    await (await import("./server/credentials.server")).loadCredentials(true);
    let ok = false; let message = "";
    try {
      if (data.key === "email") {
        const { emailConfigured, sendEmail } = await import("./server/comms.server");
        if (!emailConfigured()) throw new Error("SMTP host, port and sender address are not set.");
        const { data: p } = await context.supabase.from("profiles").select("email").eq("id", context.userId).single();
        if (!p?.email) throw new Error("Your account has no email address.");
        const id = await sendEmail(p.email, "Hatmee IT Academy — test email", "This is a test email from Admin → Settings → Email.");
        ok = true; message = `Accepted by the SMTP server for ${p.email} (${id}). Check the inbox to confirm delivery.`;
      } else if (data.key === "sms") {
        const { smsConfigured, sendSms } = await import("./server/comms.server");
        const { normalizeBdPhone } = await import("./comms-rules");
        if (!smsConfigured()) throw new Error("BulkSMS BD key or sender ID is not set.");
        const to = normalizeBdPhone(data.phone ?? "");
        if (!to) throw new Error("Enter a valid Bangladesh mobile number.");
        const ref = await sendSms(to, "Hatmee IT Academy test SMS.");
        ok = true; message = `Accepted by BulkSMS BD (${ref}). Check the phone to confirm delivery.`;
      } else if (data.key === "bkash") {
        const { gatewayConfigured, bkashToken } = await import("./server/payments.server");
        if (!gatewayConfigured("bkash")) throw new Error("bKash credentials are not set.");
        await bkashToken();
        ok = true; message = "bKash accepted the credentials (token granted). No payment was made.";
      } else if (data.key === "paystation") {
        const { gatewayConfigured, paystationCredentialCheck } = await import("./server/payments.server");
        if (!gatewayConfigured("paystation")) throw new Error("PayStation credentials are not set.");
        const { siteOrigin } = await import("./server/comms.server");
        const inv = await paystationCredentialCheck(siteOrigin());
        ok = true; message = `PayStation accepted the credentials (test invoice ${inv}, unpaid). No payment was made.`;
      } else {
        if (!data.testCode) throw new Error("Enter the test event code from the platform's Test Events screen.");
        const { sendTestEvent } = await import("./server/tracking.server");
        message = await sendTestEvent(data.key, data.testCode);
        ok = true;
      }
    } catch { message = safeIntegrationFailure(data.key); }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("audit_logs").insert({ actor_id: context.userId, action: "integration.test", entity_type: "integration", entity_id: data.key, details: { ok, message } });
    return { ok, message };
  });

/** Saves (encrypted) or removes provider credentials. Values are write-only: nothing is ever returned. */
export const saveIntegrationCredentials = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => {
    inspectInput(d, PROVIDER_LIMITS);
    return z.object({
    key: z.enum(["email", "sms", "bkash", "paystation", "meta", "tiktok", "ga4"]),
    values: z.record(z.string(), z.string().max(2000)).default({}),
    clear: z.array(z.string()).max(10).default([]),
  }).parse(d);
  })
  .handler(async ({ context, data }) => {
    await requirePerm(context, data.key === "meta" || data.key === "tiktok" || data.key === "ga4" ? "settings.integrations.manage" : "settings.manage");
    const allowed = credentialNames(data.key);
    const values: Record<string, string> = {};
    for (const [name, v] of Object.entries(data.values)) {
      if (!v.trim()) continue; // blank = keep current value
      if (!allowed.includes(name)) throw new Error(`Unknown field ${name}.`);
      const err = validateCredential(name, v); if (err) throw new Error(`${name}: ${err}`);
      values[name] = v.trim();
    }
    const clear = data.clear.filter((n) => allowed.includes(n));
    if (!Object.keys(values).length && !clear.length) throw new Error("Nothing to save.");
    const { saveCredentials, clearCredentials } = await import("./server/credentials.server");
    if (Object.keys(values).length) await saveCredentials(values, context.userId);
    if (clear.length) await clearCredentials(clear);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("audit_logs").insert({ actor_id: context.userId, action: "integration.credentials", entity_type: "integration", entity_id: data.key, details: { updated: Object.keys(values), cleared: clear } });
    return { ok: true, updated: Object.keys(values), cleared: clear };
  });

/** Super Admin only, read-only credential audit. Returns names and booleans, never values. */
export const auditIntegrationCredentials = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: sa } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role_key: "super_admin" });
    if (!sa) throw new Error("Only Super Admin can run the credential audit.");
    const { auditCredentials } = await import("./server/credentials.server");
    const names = INTEGRATIONS.flatMap((i) => [...i.secrets, ...(i.optional ?? [])]);
    const res = await auditCredentials(names);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const count = (e: string) => res.rows.filter((r) => r.effective === e).length;
    await supabaseAdmin.from("audit_logs").insert({ actor_id: context.userId, action: "integration.credentials_audit", entity_type: "integration", entity_id: "all",
      details: { admin: count("admin"), fallback: count("hosting_fallback"), unreadable: count("admin_unreadable"), missing: count("missing"), nextKeySet: res.nextKeySet } });
    return { ...res, providers: INTEGRATIONS.map((i) => ({ key: i.key, names: [...i.secrets, ...(i.optional ?? [])] })) };
  });

/** Super Admin only: re-encrypt to the new key, or roll back. Return names and counts, never values. */
export const migrateCredentialKey = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ action: z.enum(["migrate", "rollback"]) }).parse(d))
  .handler(async ({ context, data }) => {
    const { data: sa } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role_key: "super_admin" });
    if (!sa) throw new Error("Only Super Admin can change the credential key.");
    const s = await import("./server/credentials.server");
    const result = data.action === "migrate" ? await s.migrateToNextKey() : await s.rollbackToOldKey();
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("audit_logs").insert({ actor_id: context.userId, action: `integration.key_${data.action}`, entity_type: "integration", entity_id: "all", details: result as any });
    return { action: data.action, ...result };
  });

export const integrationsQuery = () => queryOptions({ queryKey: ["admin", "integrations"], queryFn: () => getIntegrationStatus() });
export const providerDetailsQuery = () => queryOptions({ queryKey: ["admin", "integrations", "details"], queryFn: () => getProviderDetails() });
