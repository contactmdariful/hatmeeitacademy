import { z } from "zod";
export const themeSettingsSchema = z.object({ glow: z.boolean(), density: z.enum(["comfortable", "compact"]) });
