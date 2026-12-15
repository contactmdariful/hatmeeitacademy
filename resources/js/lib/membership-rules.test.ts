import { describe, expect, it } from "vitest";
import { currentWindowStart, membershipActive, slaBreached, slaDueAt, ticketLimitReached } from "./membership-rules";

describe("membership rules", () => {
  const now = new Date("2026-10-23T00:00:00Z");
  it("expired membership is not active", () => {
    expect(membershipActive({ status: "active", expires_at: "2026-10-22T00:00:00Z" }, now)).toBe(false);
    expect(membershipActive({ status: "active", expires_at: "2026-11-22T00:00:00Z" }, now)).toBe(true);
    expect(membershipActive({ status: "cancelled", expires_at: "2026-11-22T00:00:00Z" }, now)).toBe(false);
  });
  it("monthly window rolls forward from the start date", () => {
    expect(currentWindowStart("2026-08-10T00:00:00Z", "monthly", now).toISOString()).toBe("2026-10-10T00:00:00.000Z");
  });
  it("ticket limit blocks at the limit, null is unlimited", () => {
    expect(ticketLimitReached(5, 5)).toBe(true);
    expect(ticketLimitReached(4, 5)).toBe(false);
    expect(ticketLimitReached(999, null)).toBe(false);
  });
  it("SLA due date adds response hours; breach only before first reply", () => {
    expect(slaDueAt(new Date("2026-10-23T00:00:00Z"), 24).toISOString()).toBe("2026-10-24T00:00:00.000Z");
    const late = new Date("2026-10-25T00:00:00Z");
    expect(slaBreached({ due_at: "2026-10-24T00:00:00Z", first_response_at: null, status: "open" }, late)).toBe(true);
    expect(slaBreached({ due_at: "2026-10-24T00:00:00Z", first_response_at: "2026-10-23T05:00:00Z", status: "open" }, late)).toBe(false);
  });
});
