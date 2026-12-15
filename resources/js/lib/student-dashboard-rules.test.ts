import { describe, expect, it } from "vitest";
import { courseTab, unreadCount, timeAgo } from "./student-rules";
describe("student dashboard rules", () => {
  it("classifies course tabs from real lesson progress", () => {
    expect(courseTab(12, 20)).toBe("In Progress");
    expect(courseTab(18, 18)).toBe("Completed");
    expect(courseTab(0, 24)).toBe("Not Started");
    expect(courseTab(0, 0)).toBe("Not Started");
  });
  it("counts only messages newer than the last time Messages was opened", () => {
    const dates = ["2026-10-20T00:00:00Z", "2026-10-22T00:00:00Z", "2026-10-23T00:00:00Z"];
    expect(unreadCount(dates, "2026-10-21T00:00:00Z")).toBe(2);
    expect(unreadCount(dates, null)).toBe(3);
    expect(unreadCount(dates, "2026-10-24T00:00:00Z")).toBe(0);
  });
  it("formats relative times", () => {
    const now = Date.parse("2026-10-23T12:00:00Z");
    expect(timeAgo("2026-10-23T10:00:00Z", now)).toBe("2 hours ago");
    expect(timeAgo("2026-10-22T12:00:00Z", now)).toBe("1 day ago");
  });
});
