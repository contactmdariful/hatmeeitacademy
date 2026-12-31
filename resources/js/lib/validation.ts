import { z } from "zod";
import { contactPageSchema } from "./contact-page-schema";

/** Normalizes a Bangladesh mobile number to 01XXXXXXXXX, or returns null if invalid. */
export function normalizeBdPhone(input: string): string | null {
  const digits = input.replace(/[^\d]/g, "");
  let local = digits;
  if (local.startsWith("880")) local = local.slice(2);
  else if (local.startsWith("88")) local = local.slice(2);
  if (!/^01[3-9]\d{8}$/.test(local)) return null;
  return local;
}

export const phoneSchema = z
  .string()
  .trim()
  .transform((v, ctx) => {
    const n = normalizeBdPhone(v);
    if (!n) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Enter a valid Bangladesh mobile number (01XXXXXXXXX)" });
      return z.NEVER;
    }
    return n;
  });

export const passwordSchema = z.string().min(8, "Password must be at least 8 characters").max(72);

export const signUpSchema = z.object({
  fullName: z.string().trim().min(2, "Enter your full name").max(100),
  email: z.string().trim().toLowerCase().email("Enter a valid email address").max(255),
  phone: phoneSchema,
  password: passwordSchema,
});
export type SignUpInput = z.input<typeof signUpSchema>;

/** Login identifier: email or BD phone. */
export function parseIdentifier(raw: string): { type: "email"; value: string } | { type: "phone"; value: string } | null {
  const v = raw.trim();
  if (v.includes("@")) {
    const r = z.string().email().safeParse(v.toLowerCase());
    return r.success ? { type: "email", value: r.data } : null;
  }
  const p = normalizeBdPhone(v);
  return p ? { type: "phone", value: p } : null;
}

export const profileUpdateSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  phone: phoneSchema,
  currentPassword: z.string().max(72).optional(),
});

const socialUrl = z.string().trim().max(300).regex(/^(https:\/\/\S+)?$/, "Use a full https:// link");
export const socialLinksSchema = z.object({ facebook: socialUrl, youtube: socialUrl, instagram: socialUrl, linkedin: socialUrl, tiktok: socialUrl }).partial();
export const contactSettingsSchema = z.object({
  contact_email: z.string().trim().email("Enter a valid email address").max(255).or(z.literal("")),
  contact_phone: z.string().trim().max(40),
  address: z.string().trim().max(400),
  contact_page: contactPageSchema.optional(),
  social_links: socialLinksSchema.optional(),
});
export type ContactSettingsInput = z.infer<typeof contactSettingsSchema>;

export const siteSettingsSchema = z.object({
  site_name: z.string().trim().min(2).max(120),
  tagline: z.string().trim().max(240),
  logo_url: z.string().trim().max(500).regex(/^(https:\/\/\S+|\/media\/uploads\/[\w.-]+)?$/, "Use an uploaded image or an https:// link"),
  favicon_url: z.string().trim().max(500).regex(/^(https:\/\/\S+|\/media\/uploads\/[\w.-]+)?$/, "Use an uploaded image or an https:// link"),
  admin_logo_url: z.string().trim().max(500).regex(/^(https:\/\/\S+|\/media\/uploads\/[\w.-]+)?$/, "Use an uploaded image or an https:// link").optional(),
  student_logo_url: z.string().trim().max(500).regex(/^(https:\/\/\S+|\/media\/uploads\/[\w.-]+)?$/, "Use an uploaded image or an https:// link").optional(),
  footer_text: z.string().trim().max(500),
});
export type SiteSettingsInput = z.infer<typeof siteSettingsSchema>;
