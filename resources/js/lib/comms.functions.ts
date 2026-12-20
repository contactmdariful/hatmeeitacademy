import { createServerFn } from "@tanstack/react-start";
import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { createPublicServerClient } from "./server/public-client";

type Ctx = { supabase: any; userId: string };
async function requirePermission(ctx: Ctx, key: string) {
  const { data } = await ctx.supabase.rpc("has_permission", { _user_id: ctx.userId, _permission: key });
  if (!data) throw new Error("You do not have permission for this action.");
}
const tagId = z.string().trim().max(40).regex(/^[A-Za-z0-9-]*$/, "Letters, numbers and dashes only");

/** Public pixel/tag IDs (not secrets) for loading browser scripts. */
export const getTrackingConfig = createServerFn({ method: "GET" }).handler(async () => {
  const { data } = await createPublicServerClient().from("tracking_settings").select("ga4_id, gtm_id, meta_pixel_id, tiktok_pixel_id, clarity_id, google_ads_id, google_ads_label, meta_test_event_code, enabled, require_consent").eq("id", 1).maybeSingle();
  return data ?? { ga4_id: null, gtm_id: null, meta_pixel_id: null, tiktok_pixel_id: null, clarity_id: null, google_ads_id: null, google_ads_label: null, meta_test_event_code: null, enabled: false, require_consent: true };
});

export const adminCommsOverview = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requirePermission(context, "settings.manage");
    const { emailConfigured, smsConfigured } = await import("./server/comms.server");
  await (await import("./server/credentials.server")).loadCredentials();
    const { serverTrackingStatus } = await import("./server/tracking.server");
    const [t, o, e] = await Promise.all([
      context.supabase.from("message_templates").select("key, channel, name, subject, body, is_active").neq("key", "staff_enrollment").order("key").order("channel"),
      context.supabase.from("message_outbox").select("id, channel, template_key, recipient, subject, status, attempts, last_error, sent_at, created_at").order("created_at", { ascending: false }).limit(200),
      context.supabase.from("tracking_events").select("id, event_id, event_name, destination, status, detail, created_at").order("created_at", { ascending: false }).limit(100),
    ]);
    return {
      templates: (t.data ?? []) as any[], outbox: (o.data ?? []) as any[], events: (e.data ?? []) as any[],
      providers: { email: emailConfigured(), sms: smsConfigured(), ...serverTrackingStatus() },
    };
  });

export const saveTemplate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({
    key: z.string().max(60), channel: z.enum(["email", "sms"]),
    subject: z.string().trim().max(300), body: z.string().trim().min(1).max(20000), is_active: z.boolean(),
  }).parse(i))
  .handler(async ({ data, context }) => {
    await requirePermission(context, "settings.manage");
    if (data.key === "staff_enrollment") throw new Error("Use staff enrollment notification settings to edit this template.");
    if (data.channel === "email" && !data.subject) throw new Error("Email needs a subject.");
    const { data: row, error } = await context.supabase.from("message_templates")
      .update({ subject: data.subject, body: data.body, is_active: data.is_active }).eq("key", data.key).eq("channel", data.channel).select("key").single();
    if (error || !row) throw new Error("Could not save template");
    return { ok: true };
  });

export const retryMessage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    await requirePermission(context, "settings.manage");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { deliver } = await import("./server/comms.server");
    const { data: r } = await supabaseAdmin.from("message_outbox").select("id, channel, recipient, subject, body, attempts, status").eq("id", data.id).single();
    if (!r || r.status === "sent") throw new Error("This message was already sent.");
    return { status: await deliver({ ...r, attempts: Math.min(r.attempts, 3) }) };
  });

export const saveTracking = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({
    ga4_id: tagId.refine((v) => !v || /^G-[A-Z0-9]+$/.test(v), "GA4 IDs look like G-XXXXXXX"),
    gtm_id: tagId.refine((v) => !v || /^GTM-[A-Z0-9]+$/.test(v), "GTM IDs look like GTM-XXXXXX"),
    meta_pixel_id: tagId.refine((v) => !v || /^\d{8,20}$/.test(v), "Meta Pixel IDs are 8–20 digits"),
    tiktok_pixel_id: tagId,
    clarity_id: z.string().trim().max(20).regex(/^[a-z0-9]*$/, "Clarity Project IDs use lowercase letters and numbers"),
    google_ads_id: tagId.refine((v) => !v || /^AW-\d+$/.test(v), "Google Ads IDs look like AW-123456789"),
    google_ads_label: z.string().trim().max(60).regex(/^[A-Za-z0-9_-]*$/, "Letters, numbers, dashes and underscores only"),
    meta_test_event_code: z.string().trim().max(40).regex(/^[A-Za-z0-9_-]*$/, "Letters, numbers, dashes and underscores only"),
    enabled: z.boolean(), require_consent: z.boolean(),
  }).partial().parse(i))
  .handler(async ({ data, context }) => {
    await requirePermission(context, "settings.integrations.manage");
    const row: any = {};
    for (const [k, v] of Object.entries(data)) if (v !== undefined) row[k] = typeof v === "string" ? v || null : v;
    if (!Object.keys(row).length) throw new Error("Nothing to save.");
    const { data: saved, error } = await context.supabase.from("tracking_settings").update(row).eq("id", 1).select("*").single();
    if (error || !saved) throw new Error("Could not save tracking settings");
    return saved;
  });

/** Tracking admin overview: server event log + which server tokens exist (booleans only). */
export const adminTrackingOverview = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requirePermission(context, "settings.integrations.manage");
    const { serverTrackingStatus } = await import("./server/tracking.server");
    const { data } = await context.supabase.from("tracking_events").select("id, event_id, event_name, destination, status, detail, created_at").order("created_at", { ascending: false }).limit(200);
    return { events: (data ?? []) as any[], tokens: serverTrackingStatus() };
  });

export const cq = {
  tracking: () => queryOptions({ queryKey: ["public", "tracking"], queryFn: () => getTrackingConfig(), staleTime: 300_000 }),
  admin: () => queryOptions({ queryKey: ["admin", "comms"], queryFn: () => adminCommsOverview() }),
  trackingAdmin: () => queryOptions({ queryKey: ["admin", "tracking"], queryFn: () => adminTrackingOverview() }),
};
