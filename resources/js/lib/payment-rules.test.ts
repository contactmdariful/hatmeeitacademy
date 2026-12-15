import { describe, expect, it } from "vitest";
import { makeOrderNumber, refundEligible } from "./payment-rules";

describe("payment rules", () => {
  const now = new Date("2026-10-20T00:00:00Z");
  it("refund allowed within 7 days of payment", () => {
    expect(refundEligible("paid", "2026-10-14T00:00:00Z", now)).toBe(true);
    expect(refundEligible("paid", "2026-10-12T00:00:00Z", now)).toBe(false);
  });
  it("only paid orders can be refunded", () => {
    expect(refundEligible("pending", "2026-10-19T00:00:00Z", now)).toBe(false);
    expect(refundEligible("refunded", "2026-10-19T00:00:00Z", now)).toBe(false);
  });
  it("order number format", () => {
    expect(makeOrderNumber(now)).toMatch(/^HIA-261020-[2-9A-HJ-NP-Z]{6}$/);
  });
});
