import { describe, expect, it } from "vitest";
import { dripUnlocksAt, gradeQuiz, makeCertificateCode } from "./learning-rules";

describe("learning rules", () => {
  it("drip unlocks N days after enrollment", () => {
    expect(dripUnlocksAt("2026-01-01T00:00:00Z", 7).toISOString()).toBe("2026-01-08T00:00:00.000Z");
    expect(dripUnlocksAt("2026-01-01T00:00:00Z", 0).toISOString()).toBe("2026-01-01T00:00:00.000Z");
  });
  it("quiz passes at the pass mark", () => {
    expect(gradeQuiz([0, 1, 2, 3, 0], [0, 1, 2, null, 1], 60)).toEqual({ score: 3, total: 5, percent: 60, passed: true });
    expect(gradeQuiz([0, 1, 2, 3, 0], [0, 1, 0, 0, 1], 60).passed).toBe(false);
    expect(gradeQuiz([], [], 60).passed).toBe(false);
  });
  it("certificate code format", () => {
    expect(makeCertificateCode()).toMatch(/^HIA-[2-9A-HJ-NP-Z]{5}-[2-9A-HJ-NP-Z]{5}$/);
  });
});
