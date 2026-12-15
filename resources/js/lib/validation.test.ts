import { describe, expect, it } from "vitest";
import { contactSettingsSchema, siteSettingsSchema, normalizeBdPhone, parseIdentifier, signUpSchema } from "./validation";

describe("Bangladesh phone normalization", () => {
  it("accepts local, +880 and 880 formats as the same number", () => {
    expect(normalizeBdPhone("01712345678")).toBe("01712345678");
    expect(normalizeBdPhone("+8801712345678")).toBe("01712345678");
    expect(normalizeBdPhone("880 1712-345678")).toBe("01712345678");
  });
  it("rejects invalid numbers", () => {
    expect(normalizeBdPhone("01212345678")).toBeNull();
    expect(normalizeBdPhone("0171234567")).toBeNull();
  });
});

describe("centralized official contact settings", () => {
  it("updates only official email, phone and address", () => {
    expect(contactSettingsSchema.parse({ contact_email: " academy@example.com ", contact_phone: " +8801712345678 ", address: " Dhaka ", site_name: "Overwrite" }))
      .toEqual({ contact_email: "academy@example.com", contact_phone: "+8801712345678", address: "Dhaka" });
  });
  it("prevents branding saves from overwriting official contact settings", () => {
    const parsed = siteSettingsSchema.parse({ site_name: "Hatmee IT Academy", tagline: "", logo_url: "", favicon_url: "", footer_text: "", contact_email: "old@example.com", contact_phone: "old", address: "old", contact_page: { title: "Stale page" } });
    expect(parsed).toEqual({ site_name: "Hatmee IT Academy", tagline: "", logo_url: "", favicon_url: "", footer_text: "" });
  });
});

describe("login identifier (email or phone)", () => {
  it("detects email", () => {
    expect(parseIdentifier("A@B.com")).toEqual({ type: "email", value: "a@b.com" });
  });
  it("detects phone", () => {
    expect(parseIdentifier("+8801912345678")).toEqual({ type: "phone", value: "01912345678" });
  });
  it("rejects garbage", () => {
    expect(parseIdentifier("hello")).toBeNull();
  });
});

describe("sign-up requires name, email, phone and 8+ char password", () => {
  it("rejects short password", () => {
    const r = signUpSchema.safeParse({ fullName: "Ariful", email: "a@b.com", phone: "01712345678", password: "short" });
    expect(r.success).toBe(false);
  });
  it("accepts valid input", () => {
    const r = signUpSchema.safeParse({ fullName: "আরিফুল ইসলাম", email: "a@b.com", phone: "01712345678", password: "12345678" });
    expect(r.success).toBe(true);
  });
});
