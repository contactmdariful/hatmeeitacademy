import { describe, expect, it } from "vitest";
import { buildSchema, changesPublication, RESOURCES } from "./cms-config";

const base = { title: "Course", slug: "course", price: 0, level: "beginner", delivery: "recorded", status: "draft" };
const schema = buildSchema(RESOURCES.courses);
describe("Course Builder rules", () => {
  it.each(["recorded", "live", "hybrid"])("supports %s format", (delivery) => expect(schema.safeParse({ ...base, delivery }).success).toBe(true));
  it("limited access requires positive whole days", () => {
    expect(schema.safeParse({ ...base, access_days: 30 }).success).toBe(true);
    expect(schema.safeParse({ ...base, access_days: 0 }).success).toBe(false);
    expect(schema.safeParse({ ...base, access_days: 1.5 }).success).toBe(false);
  });
  it("scheduled publication requires a future instant", () => {
    expect(schema.safeParse({ ...base, status: "scheduled", scheduled_at: new Date(Date.now()+60000).toISOString() }).success).toBe(true);
    expect(schema.safeParse({ ...base, status: "scheduled", scheduled_at: null }).success).toBe(false);
    expect(schema.safeParse({ ...base, status: "scheduled", scheduled_at: "2020-01-01T00:00:00Z" }).success).toBe(false);
  });
  it("scheduling and live edits require publication permission", () => {
    expect(changesPublication(RESOURCES.courses, { status: "draft" }, { status: "scheduled" })).toBe(true);
    expect(changesPublication(RESOURCES.courses, { status: "published" }, { status: "published" })).toBe(true);
    expect(changesPublication(RESOURCES.courses, { status: "draft" }, { status: "review" })).toBe(false);
  });
  it("stores distinct tags from one field", () => {
    const result = schema.parse({ ...base, tags: "Business, Growth, Business" });
    expect(result['tags']).toEqual(["Business", "Growth"]);
  });
});