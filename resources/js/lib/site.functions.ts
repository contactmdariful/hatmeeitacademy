import { createServerFn } from "@tanstack/react-start";
import { queryOptions } from "@tanstack/react-query";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { contactSettingsSchema, siteSettingsSchema } from "./validation";
import { createPublicServerClient } from "./server/public-client";
import { queryKeys } from "./query-keys";
import { themeSettingsSchema } from "./theme-schema";

export const getSiteSettings = createServerFn({ method: "GET" }).handler(async () => {
  const client = createPublicServerClient();
  const { data, error } = await client
    .from("site_settings")
    .select("site_name, tagline, logo_url, contact_email, contact_phone, address, footer_text, social_links, updated_at, theme_settings, favicon_url, contact_page, admin_logo_url, student_logo_url")
    .eq("id", 1)
    .single();
  if (error) throw new Error("Could not load site settings");
  return data;
});

// No timed polling: admin saves invalidate this instantly; others refresh on focus/navigation.
export const siteSettingsQuery = () =>
  queryOptions({ queryKey: queryKeys.siteSettings, queryFn: () => getSiteSettings(), staleTime: 60_000 });

export const updateSiteSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => siteSettingsSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { data: allowed } = await context.supabase.rpc("has_permission", {
      _user_id: context.userId,
      _permission: "settings.manage",
    });
    if (!allowed) throw new Error("You do not have permission to change site settings.");
    const { data: row, error } = await context.supabase
      .from("site_settings")
      .update({
        ...data,
        logo_url: data.logo_url || null,
        favicon_url: data.favicon_url || null,
        admin_logo_url: data.admin_logo_url || null,
        student_logo_url: data.student_logo_url || null,
        updated_by: context.userId,
      })
      .eq("id", 1)
      .select("site_name, tagline, logo_url, contact_email, contact_phone, address, footer_text, social_links, updated_at, theme_settings, favicon_url, contact_page, admin_logo_url, student_logo_url")
      .single();
    if (error) throw new Error("Could not save settings.");
    return row;
  });

export const updateContactSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => contactSettingsSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { data: allowed, error: permissionError } = await context.supabase.rpc("has_permission", {
      _user_id: context.userId,
      _permission: "settings.manage",
    });
    if (permissionError || !allowed) throw new Error("You do not have permission to change contact settings.");
    const { contact_page, ...details } = data;
    const { data: row, error } = await context.supabase.from("site_settings")
      .update({ ...details, ...(contact_page ? { contact_page } : {}), contact_email: data.contact_email || null, updated_by: context.userId })
      .eq("id", 1)
      .select("site_name, tagline, logo_url, contact_email, contact_phone, address, footer_text, social_links, updated_at, theme_settings, favicon_url, contact_page, admin_logo_url, student_logo_url")
      .single();
    if (error) throw new Error("Could not save contact settings.");
    return row;
  });

export const updateThemeSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => themeSettingsSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { data: allowed, error: permissionError } = await context.supabase.rpc("has_permission", { _user_id: context.userId, _permission: "settings.manage" });
    if (permissionError || !allowed) throw new Error("You do not have permission to change theme settings.");
    const { data: row, error } = await context.supabase.from("site_settings").update({ theme_settings: data, updated_by: context.userId }).eq("id", 1)
      .select("site_name, tagline, logo_url, contact_email, contact_phone, address, footer_text, social_links, updated_at, theme_settings, favicon_url, contact_page, admin_logo_url, student_logo_url").single();
    if (error) throw new Error("Could not save theme settings.");
    return row;
  });
