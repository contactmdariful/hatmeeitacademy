import { z } from "zod";
import { passwordSchema } from "./validation";
export const changePasswordSchema = z.object({ currentPassword: z.string().min(1).max(72), password: passwordSchema, confirmPassword: passwordSchema })
  .refine((v) => v.password === v.confirmPassword, { path: ["confirmPassword"], message: "Passwords do not match" });