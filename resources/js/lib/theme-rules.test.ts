import { expect, it } from "vitest";
import { parseThemeSettings } from "./theme-rules";
import { themeSettingsSchema } from "./theme-schema";
it("keeps theme settings dark-only with adjustable glow and spacing", () => {
  expect(parseThemeSettings(null)).toEqual({ glow: true, density: "comfortable" });
  expect(themeSettingsSchema.parse({ glow: false, density: "compact", mode: "light" })).toEqual({ glow: false, density: "compact" });
  expect(themeSettingsSchema.safeParse({ glow: true, density: "invalid" }).success).toBe(false);
});