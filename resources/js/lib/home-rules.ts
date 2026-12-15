import { z } from "zod";

/** Icons editors can pick for homepage cards. Keep in sync with ICONS in components/home/icons.tsx. */
export const HOME_ICONS = ["globe", "store", "trending", "palette", "target", "briefcase", "clock", "lifebuoy", "megaphone", "video", "cpu", "layers", "users", "chart"] as const;

const link = z.string().trim().max(300).refine((v) => v === "" || v.startsWith("/") || /^https:\/\//.test(v), "Links must start with / or https://");

export const homeItemSchema = z.object({
  title: z.string().trim().min(1, "Every card needs a title").max(160),
  text: z.string().trim().max(600).optional().default(""),
  icon: z.enum(HOME_ICONS).optional().or(z.literal("").transform(() => undefined)),
  url: link.optional().default(""),
});

export const homeSectionSchema = z.object({
  key: z.string().max(40),
  is_enabled: z.boolean(),
  sort_order: z.number().int().min(0).max(999),
  eyebrow: z.string().trim().max(120),
  heading: z.string().trim().max(300),
  subheading: z.string().trim().max(600),
  body: z.string().trim().max(3000),
  footnote: z.string().trim().max(300),
  image_url: z.string().trim().max(500).nullable(),
  cta_label: z.string().trim().max(60),
  cta_url: link,
  cta2_label: z.string().trim().max(60),
  cta2_url: link,
  items: z.array(homeItemSchema).max(12),
});
export type HomeSectionInput = z.infer<typeof homeSectionSchema>;

/** Splits "Grow your **Business**" into plain and highlighted parts (highlight = orange). */
export function splitHighlight(text: string): { text: string; hi: boolean }[] {
  return text.split(/(\*\*[^*]+\*\*)/).filter(Boolean).map((p) =>
    p.startsWith("**") && p.endsWith("**") && p.length > 4 ? { text: p.slice(2, -2), hi: true } : { text: p, hi: false });
}

/** Footer bottom line; "{year}" becomes the current year. */
export function footerLine(template: string | null | undefined, name: string, year: number): string {
  const t = template?.trim() || `© {year} ${name}. All rights reserved.`;
  return t.replace(/\{year\}/g, String(year));
}
