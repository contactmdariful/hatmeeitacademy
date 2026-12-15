import { describe, expect, it } from "vitest";
import { fillDays, presetRange, rangeBounds, validRange } from "./date-range";

// 2026-10-23 20:00 UTC = 2026-10-24 02:00 in Dhaka
const now = Date.parse("2026-10-23T20:00:00Z");
describe("dashboard date ranges use Dhaka calendar days", () => {
  it("today follows Dhaka date, not UTC", () => expect(presetRange("today", now)).toEqual({ from: "2026-10-24", to: "2026-10-24" }));
  it("last 7 days includes today", () => expect(presetRange("7d", now)).toEqual({ from: "2026-10-18", to: "2026-10-24" }));
  it("last 30 days includes today", () => expect(presetRange("30d", now).from).toBe("2026-09-25"));
  it("this month and this year start on the first day", () => {
    expect(presetRange("month", now).from).toBe("2026-10-01");
    expect(presetRange("year", now).from).toBe("2026-01-01");
  });
  it("bounds cover whole Dhaka days", () => expect(rangeBounds("2026-10-24", "2026-10-24")).toEqual({ start: "2026-10-23T18:00:00.000Z", end: "2026-10-24T18:00:00.000Z" }));
  it("rejects reversed or over-a-year ranges", () => {
    expect(validRange("2026-10-02", "2026-10-01")).toBe(false);
    expect(validRange("2024-01-01", "2026-01-01")).toBe(false);
  });
  it("zero-fills missing days", () => expect(fillDays([{ day: "2026-10-02", count: 3 }], "2026-10-01", "2026-10-03").map(r => r.count)).toEqual([0, 3, 0]));
});
