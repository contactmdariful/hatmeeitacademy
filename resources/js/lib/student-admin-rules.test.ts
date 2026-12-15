import { describe, expect, it } from "vitest";
import { enrollmentAccess, isEnrolled, pageCount } from "./student-admin-rules";

const now = Date.parse("2026-10-23T12:00:00Z");
describe("student enrollment classification", () => {
  it("a registered student with no enrollments is not enrolled (e.g. left checkout before paying)", () => expect(isEnrolled([], now)).toBe(false));
  it("active unexpired access counts as enrolled", () => expect(isEnrolled([{ status: "active", expires_at: null }], now)).toBe(true));
  it("expired access does not count as enrolled", () => {
    expect(enrollmentAccess({ status: "active", expires_at: "2026-10-01T00:00:00Z" }, now)).toBe("expired");
    expect(isEnrolled([{ status: "active", expires_at: "2026-10-01T00:00:00Z" }], now)).toBe(false);
  });
  it("revoked access does not count as enrolled", () => expect(isEnrolled([{ status: "revoked", expires_at: null }], now)).toBe(false));
  it("pages round up and never drop below one", () => { expect(pageCount(0, 20)).toBe(1); expect(pageCount(41, 20)).toBe(3); });
});
