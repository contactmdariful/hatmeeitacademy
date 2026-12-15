import { createServerFn } from "@tanstack/react-start";
import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { createPublicServerClient } from "./server/public-client";

const hex = z.string().trim().regex(/^#[0-9A-Fa-f]{6}$/, "Use a colour like #F26B1D");
const verification = z.string().trim().max(120).regex(/^[A-Za-z0-9_\-=.]*$/, "Paste only the code inside content=\"…\"");

export const seoSchema = z.object({
  indexing_enabled: z.boolean(),
  canonical_origin: z.string().trim().max(200).refine((v) => !v || /^https:\/\/[a-z0-9.-]+$/i.test(v), "Use a full address like https://hatmeeitacademy.com (no trailing slash)"),
  extra_disallow: z.string().max(2000).refine((v) => v.split("\n").every((l) => !l.trim() || l.trim().startsWith("/")), "Each line must start with /"),
  google_verification: verification,
  bing_verification: verification,
});
export const pwaSchema = z.object({
  name: z.string().trim().min(2).max(60),
  short_name: z.string().trim().min(1).max(20),
  description: z.string().trim().max(200),
  theme_color: hex,
  background_color: hex,
});
export type SeoConfig = z.infer<typeof seoSchema>;
export type PwaConfig = z.infer<typeof pwaSchema>;
export const SEO_DEFAULTS: SeoConfig = { indexing_enabled: true, canonical_origin: "", extra_disallow: "", google_verification: "", bing_verification: "" };
export const PWA_DEFAULTS: PwaConfig = { name: "Hatmee IT Academy", short_name: "Hatmee", description: "Practical courses, mentors and business support.", theme_color: "#F26B1D", background_color: "#090909" };

/** Public, non-secret sections (robots.txt, verification tags, install manifest). */
export const getPublicAppSettings = createServerFn({ method: "GET" }).handler(async () => {
  const { data } = await createPublicServerClient().from("app_settings").select("section, config");
  const by = Object.fromEntries((data ?? []).map((r: any) => [r.section, r.config]));
  return { seo: { ...SEO_DEFAULTS, ...(by.seo ?? {}) } as SeoConfig, pwa: { ...PWA_DEFAULTS, ...(by.pwa ?? {}) } as PwaConfig };
});

export const saveAppSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.discriminatedUnion("section", [
    z.object({ section: z.literal("seo"), config: seoSchema }),
    z.object({ section: z.literal("pwa"), config: pwaSchema }),
  ]).parse(d))
  .handler(async ({ data, context }) => {
    const perm = data.section === "seo" ? "seo.manage" : "settings.manage";
    const { data: ok } = await context.supabase.rpc("has_permission", { _user_id: context.userId, _permission: perm });
    if (!ok) throw new Error("You do not have permission for this action.");
    const { data: row, error } = await context.supabase.from("app_settings")
      .upsert({ section: data.section, config: data.config, updated_by: context.userId }).select("section, config").single();
    if (error || !row) throw new Error("Could not save settings.");
    return row as { section: string; config: any };
  });

export const appSettingsQuery = () => queryOptions({ queryKey: ["public", "app-settings"], queryFn: () => getPublicAppSettings(), staleTime: 20_000 });
