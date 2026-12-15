import { z } from "zod";

export const aboutContentKeys = ["eyebrow", "intro", "story_eyebrow", "story_title", "founder_name", "founder_caption", "image_url", "image_alt", "values_eyebrow", "values_title", "value1_title", "value1_text", "value2_title", "value2_text", "value3_title", "value3_text", "cta_eyebrow", "cta_title", "cta_text", "cta_label", "cta_url", "cta2_label", "cta2_url"] as const;
export type AboutContentKey = typeof aboutContentKeys[number];
const safeLink = z.string().trim().max(500).refine((value) => !value || /^https:\/\/\S+$/.test(value) || /^\/(?!\/)[^\s\\]*$/.test(value), "Use a site path or an https:// link");
const imageLink = z.string().trim().max(500).refine((value) => !value || /^https:\/\/\S+$/.test(value) || /^\/media\/uploads\/[\w.-]+$/.test(value), "Upload an image or use an https:// link");
const text = z.string().trim().max(2000);
export const aboutContentSchema = z.object({
  eyebrow: text, intro: text, story_eyebrow: text, story_title: text,
  founder_name: text, founder_caption: text, image_url: imageLink, image_alt: text,
  values_eyebrow: text, values_title: text,
  value1_title: text, value1_text: text, value2_title: text, value2_text: text, value3_title: text, value3_text: text,
  cta_eyebrow: text, cta_title: text, cta_text: text, cta_label: text, cta_url: safeLink, cta2_label: text, cta2_url: safeLink,
});
export type AboutContent = z.infer<typeof aboutContentSchema>;
export function readAboutContent(value: unknown): AboutContent | null {
  const result = aboutContentSchema.safeParse(value);
  return result.success ? result.data : null;
}
export const emptyAboutContent = Object.fromEntries(aboutContentKeys.map((key) => [key, ""])) as AboutContent;
export const aboutEditorGroups: { label: string; fields: AboutContentKey[] }[] = [
  { label: "Introduction", fields: ["eyebrow", "intro"] },
  { label: "Story & founder", fields: ["story_eyebrow", "story_title", "founder_name", "founder_caption", "image_url", "image_alt"] },
  { label: "Values", fields: ["values_eyebrow", "values_title", "value1_title", "value1_text", "value2_title", "value2_text", "value3_title", "value3_text"] },
  { label: "Closing invitation", fields: ["cta_eyebrow", "cta_title", "cta_text", "cta_label", "cta_url", "cta2_label", "cta2_url"] },
];