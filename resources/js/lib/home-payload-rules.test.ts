import { describe, expect, it } from "vitest";
import { HOME_LIMITS, selectHomeCourses } from "./home-payload-rules";

describe("homepage bounded reads", () => {
  it("keeps the homepage to six courses", () => {
    const courses = [1, 2, 3, 4, 5, 6, 7].map((id) => ({ id: String(id) }));
    expect(selectHomeCourses([], courses)).toEqual(courses.slice(0, 6));
  });
  it("shows recently published courses after pinned courses", () => {
    expect(selectHomeCourses([{ id: "pinned" }], [{ id: "recent" }])).toEqual([{ id: "pinned" }, { id: "recent" }]);
  });
  it("preserves numbered pin order before recent courses", () => {
    expect(selectHomeCourses([{ id: "one" }, { id: "two" }], [{ id: "recent" }]).map((c) => c.id)).toEqual(["one", "two", "recent"]);
  });
  it("does not show a pinned course twice when it is also recent", () => {
    expect(selectHomeCourses([{ id: "one" }], [{ id: "one" }, { id: "recent" }]).map((c) => c.id)).toEqual(["one", "recent"]);
  });
  it("bounds resources to three recent posts", () => {
    expect(HOME_LIMITS.posts).toBe(3);
  });
});