import { describe, expect, it } from "vitest";
import { dashboardCapabilities, enrollmentSeries } from "./admin-dashboard-rules";
describe("Dashboard data permissions", () => {
  it("dashboard permission alone exposes no private data panels", () => {
    expect(dashboardCapabilities(["dashboard.view"])).toEqual({ users: false, courses: false, orders: false, enrollments: false, classes: false, activity: false });
  });
  it("support staff cannot see payment, user or audit data", () => {
    expect(dashboardCapabilities(["dashboard.view", "support.view"])).toEqual({ users: false, courses: false, orders: false, enrollments: false, classes: false, activity: false });
  });
  it("grants each panel only from its respective data permission", () => {
    expect(dashboardCapabilities(["payments.view", "enrollments.view", "learning.announce"])).toEqual({ users: false, courses: false, orders: true, enrollments: true, classes: true, activity: false });
  });
});
describe("Recorded enrollment chart", () => {
  it("counts actual enrollments using Dhaka dates and zero fills missing days", () => {
    expect(enrollmentSeries([{ created_at: "2026-10-22T19:00:00Z" }, { created_at: "2026-10-23T01:00:00Z" }], "2026-10-22", "2026-10-24")).toEqual([{ day: "2026-10-22", count: 0 }, { day: "2026-10-23", count: 2 }, { day: "2026-10-24", count: 0 }]);
  });
});
import { activityTitle, monthCompare, pctChange, timeAgo } from "./admin-dashboard-rules";
describe("dashboard month-over-month and activity labels", () => {
  it("change is null without a previous baseline", () => expect(pctChange(5, 0)).toBeNull());
  it("change is rounded percent", () => { expect(pctChange(112, 100)).toBe(12); expect(pctChange(50, 100)).toBe(-50); });
  it("compares month to date with the same days last month, clamped to month end", () => {
    expect(monthCompare(Date.parse("2026-03-31T06:00:00Z"))).toEqual({ cur: { from: "2026-03-01", to: "2026-03-31" }, prev: { from: "2026-02-01", to: "2026-02-28" } });
    expect(monthCompare(Date.parse("2026-01-10T06:00:00Z")).prev).toEqual({ from: "2025-12-01", to: "2025-12-10" });
  });
  it("labels activity readably", () => { expect(activityTitle("insert", "orders")).toBe("Order created"); expect(activityTitle("student.create", "profile")).toBe("Student account created"); });
  it("formats time ago", () => expect(timeAgo("2026-01-01T00:00:00Z", Date.parse("2026-01-01T02:00:00Z"))).toBe("2 hours ago"));
});
