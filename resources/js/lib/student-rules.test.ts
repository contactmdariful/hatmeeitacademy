import { describe, expect, it } from "vitest";
import { activeCourseIds, classState, safeClassUrl } from "./student-rules";
describe("student own-class visibility", () => {
 it("includes only active unexpired enrollments", () => {
  expect(activeCourseIds([{course_id:"mine",status:"active",expires_at:null},{course_id:"expired",status:"active",expires_at:"2026-01-01T00:00:00Z"},{course_id:"revoked",status:"revoked",expires_at:null}], Date.parse("2026-10-23T00:00:00Z"))).toEqual(["mine"]);
 });
 it("uses the real class start and duration, not an attendance claim", () => {
  const start="2026-10-23T12:00:00Z";
  expect(classState(start,60,Date.parse("2026-10-23T11:59:00Z"))).toBe("upcoming");
  expect(classState(start,60,Date.parse("2026-10-23T12:30:00Z"))).toBe("live");
  expect(classState(start,60,Date.parse("2026-10-23T13:00:00Z"))).toBe("ended");
 });
 it("allows only secure class destinations", () => {
  expect(safeClassUrl("https://meet.example.com/class")).toBe("https://meet.example.com/class");
  expect(safeClassUrl("javascript:alert(1)")).toBeNull();expect(safeClassUrl("//example.com")).toBeNull();
 });
});
