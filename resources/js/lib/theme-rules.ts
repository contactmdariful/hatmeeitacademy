export type ThemeSettings = { glow: boolean; density: "comfortable" | "compact" };
// Hand-rolled (not themeSettingsSchema.safeParse) because the root layout calls it and zod
// would otherwise ship in the entry bundle for every visitor.
export function parseThemeSettings(value: unknown): ThemeSettings {
  const v = value as Partial<ThemeSettings> | null;
  if (v && typeof v === "object" && typeof v.glow === "boolean" && (v.density === "comfortable" || v.density === "compact")) {
    return { glow: v.glow, density: v.density };
  }
  return { glow: true, density: "comfortable" };
}