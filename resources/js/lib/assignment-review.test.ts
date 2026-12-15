import { describe, expect, it } from "vitest";
import { reviewedCourseComplete } from "./learning-rules";
describe("assignment review before certificates", () => {
  const lessons = [{id:"video",lesson_type:"video"},{id:"assignment",lesson_type:"assignment"}];
  it("does not certify legacy unreviewed assignment progress", () => expect(reviewedCourseComplete(lessons,new Set(["video","assignment"]),new Set())).toBe(false));
  it("counts instructor-reviewed assignments", () => expect(reviewedCourseComplete(lessons,new Set(["video","assignment"]),new Set(["assignment"]))).toBe(true));
  it("preserves ordinary self-reported lesson completion", () => expect(reviewedCourseComplete([lessons[0]!],new Set(["video"]),new Set())).toBe(true));
  it("requires progress and nonempty curriculum", () => {
    expect(reviewedCourseComplete(lessons,new Set(["video"]),new Set(["assignment"]))).toBe(false);
    expect(reviewedCourseComplete([],new Set(),new Set())).toBe(false);
  });
});