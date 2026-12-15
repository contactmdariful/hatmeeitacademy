import { describe, expect, it } from "vitest";
import { staffEmailSchema, STAFF_EMAIL_DEFAULTS, readStaffEmailConfig, staffEnrollmentEligible, staffEnrollmentEventKey } from "./staff-email-rules";

describe("staff enrollment alerts", () => {
  it("sends to academy-configured recipients once each", () => {
    const result = staffEmailSchema.parse({ ...STAFF_EMAIL_DEFAULTS, enabled: true, recipients: ["staff@example.com", "STAFF@example.com", "admin@example.com"] });
    expect(result.recipients).toEqual(["staff@example.com", "admin@example.com"]);
  });
  it("does not enable an alert without a configured recipient", () => {
    expect(staffEmailSchema.safeParse({ ...STAFF_EMAIL_DEFAULTS, enabled: true }).success).toBe(false);
  });
  it("rejects invalid recipient addresses", () => {
    expect(staffEmailSchema.safeParse({ ...STAFF_EMAIL_DEFAULTS, recipients: ["invalid"] }).success).toBe(false);
  });
  it("only allows confirmed active, unexpired enrollments", () => {
    const now = Date.parse("2026-10-26T06:24:00Z");
    expect(staffEnrollmentEligible({ status: "active", expires_at: null }, now)).toBe(true);
    expect(staffEnrollmentEligible({ status: "revoked", expires_at: null }, now)).toBe(false);
    expect(staffEnrollmentEligible({ status: "active", expires_at: "2026-10-25T00:00:00Z" }, now)).toBe(false);
    expect(staffEnrollmentEligible(null, now)).toBe(false);
  });
  it("deduplicates repeated enrollment calls separately per recipient", () => {
    expect(staffEnrollmentEventKey("enrollment-1", " STAFF@example.com ")).toBe("staff_enrollment:enrollment-1:staff@example.com");
    expect(staffEnrollmentEventKey("enrollment-1", "admin@example.com")).not.toBe(staffEnrollmentEventKey("enrollment-1", "staff@example.com"));
  });
  it("reads persisted recipients and editable template without inventing defaults", () => {
    expect(readStaffEmailConfig({ subject: "New {{item}}", body: JSON.stringify({ recipients: ["admin@example.com"], message: "{{student_name}} enrolled" }), is_active: true })).toEqual({ subject: "New {{item}}", recipients: ["admin@example.com"], message: "{{student_name}} enrolled", enabled: true });
    expect(readStaffEmailConfig(null).recipients).toEqual([]);
  });
});