import { expect, it } from "vitest";
import { contactSchema } from "./contact-rules";
const input = { name: "Student", email: "student@example.com", message: "Course inquiry" };
it("stores an allowed inquiry category", () => {
  expect(contactSchema.parse({ ...input, category: "courses" }).category).toBe("courses");
  expect(contactSchema.safeParse({ ...input, category: "invalid" }).success).toBe(false);
});
it("limits enquiry messages to 3000 characters", () => {
  expect(contactSchema.safeParse({ ...input, message: "a".repeat(3001) }).success).toBe(false);
  expect(contactSchema.safeParse({ ...input, message: "a".repeat(3000) }).success).toBe(true);
});