import { expect, it } from "vitest";
import { changePasswordSchema } from "./account-rules";
it("requires matching new passwords of at least eight characters", () => {
  const base = { currentPassword: "current123", password: "new12345", confirmPassword: "new12345" };
  expect(changePasswordSchema.safeParse(base).success).toBe(true);
  expect(changePasswordSchema.safeParse({ ...base, confirmPassword: "different123" }).success).toBe(false);
  expect(changePasswordSchema.safeParse({ ...base, password: "1234567", confirmPassword: "1234567" }).success).toBe(false);
});