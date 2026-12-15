import { z } from "zod";
export const themeSettingsSchema = z.object({ glow: z.boolean(), density: z.enum(["comfortable", "compact"]) });
export type ThemeSettings = z.infer<typeof themeSettingsSchema>;
export function parseThemeSettings(value: unknown): ThemeSettings {
  const parsed = themeSettingsSchema.safeParse(value);
  return parsed.success ? parsed.data : { glow: true, density: "comfortable" };
}