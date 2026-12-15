// Admin-side validation for app settings. Kept out of app-settings.functions.ts because the root
// layout imports that file and zod would otherwise ship in the entry bundle.
import { z } from "zod";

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
