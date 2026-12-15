import { createServerFn } from "@tanstack/react-start";
import { queryOptions } from "@tanstack/react-query";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { staffEmailSchema, readStaffEmailConfig, STAFF_ENROLLMENT_KEY } from "./staff-email-rules";

async function requireSettings(context: { supabase: any; userId: string }) {
  const { data, error } = await context.supabase.rpc("has_permission", { _user_id: context.userId, _permission: "settings.manage" });
  if (error || !data) throw new Error("You do not have permission for this action.");
}

export const getStaffEmailSettings = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  await requireSettings(context);
  const { data, error } = await context.supabase.from("message_templates").select("subject, body, is_active").eq("key", STAFF_ENROLLMENT_KEY).eq("channel", "email").maybeSingle();
  if (error) throw new Error("Could not load staff email settings.");
  return readStaffEmailConfig(data);
});

export const saveStaffEmailSettings = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => staffEmailSchema.parse(input))
  .handler(async ({ context, data }) => {
    await requireSettings(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: row, error } = await supabaseAdmin.from("message_templates").upsert({
      key: STAFF_ENROLLMENT_KEY, channel: "email", name: "Staff enrollment alert", subject: data.subject,
      body: JSON.stringify({ recipients: data.recipients, message: data.message }), is_active: data.enabled,
    }, { onConflict: "key,channel" }).select("subject, body, is_active").single();
    if (error || !row) throw new Error("Could not save staff email settings.");
    await supabaseAdmin.from("audit_logs").insert({ actor_id: context.userId, action: "notification.staff_settings", entity_type: "message_template", entity_id: STAFF_ENROLLMENT_KEY, details: { enabled: data.enabled, recipient_count: data.recipients.length } });
    return readStaffEmailConfig(row);
  });

export const staffEmailSettingsQuery = () => queryOptions({ queryKey: ["admin", "comms", "staff-email"], queryFn: () => getStaffEmailSettings() });