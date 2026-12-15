import { expect, it } from "vitest";
import { contactPageDefaults } from "./contact-page";
import { contactPageSchema } from "./contact-page-schema";
import { contactSettingsSchema } from "./validation";

it("accepts edited contact page content without altering the official details", () => {
  const parsed = contactSettingsSchema.parse({ contact_email: "office@example.com", contact_phone: "01712345678", address: "Dhaka", contact_page: { ...contactPageDefaults, title: "Talk to our academy" }, site_name: "Unrelated branding" });
  expect(parsed.contact_page?.title).toBe("Talk to our academy");
  expect(parsed.contact_email).toBe("office@example.com");
  expect("site_name" in parsed).toBe(false);
});
it("rejects malformed contact page content", () => {
  expect(contactPageSchema.safeParse({ ...contactPageDefaults, title: 123 }).success).toBe(false);
});