import { describe, expect, it } from "vitest";
import { adminBreadcrumbs, adminGroups, groupKeys, adminItemActive, adminItemPath, adminItems, visibleAdminItems, visibleAdminGroups } from "./admin-navigation";

describe("Admin navigation preserves permission-scoped sections", () => {
  it("keeps CMS and policy editors in their existing menu branches", () => {
    for (const resource of ["blog_posts", "testimonials", "pages"]) {
      const item = adminItems.find(item => item.resource === resource);
      if (!item) throw new Error("Missing CMS menu");
      expect(adminItemActive(item, `/admin/content/${resource}/new`)).toBe(true);
      expect(adminItemActive(item, `/admin/content/${resource}/id/edit`)).toBe(true);
      expect(adminItemActive(item, `/admin/content/${resource}/id/unrelated`)).toBe(false);
    }
    const policies = adminItems.find(item => item.to === "/admin/policies");
    if (!policies) throw new Error("Missing policies menu");
    expect(adminItemActive(policies, "/admin/policies/id/edit")).toBe(true);
    expect(adminBreadcrumbs("/admin/policies/id/edit", ["cms.edit"])).toEqual(["Website Content", "Policies", "Edit"]);
  });
  it("keeps course builders under Courses without activating Dashboard", () => {
    const courses = adminItems.find((item) => item.resource === "courses");
    const dashboard = adminItems.find((item) => item.to === "/admin");
    if (!courses || !dashboard) throw new Error("Missing navigation");
    for (const path of ["/admin/content/courses/new", "/admin/content/courses/course-id/edit"]) {
      expect(adminItemActive(courses, path)).toBe(true);
      expect(adminItemActive(dashboard, path)).toBe(false);
    }
    expect(adminBreadcrumbs("/admin/content/courses/new", ["courses.update"])).toEqual(["Course Management", "Courses", "New course"]);
    expect(adminBreadcrumbs("/admin/content/courses/course-id/edit", ["courses.update"])).toEqual(["Course Management", "Courses", "Edit course"]);
    expect(adminBreadcrumbs("/admin/content/courses/new", ["dashboard.view"])).toEqual([]);
  });
  it("gives dashboard-only staff only the overview menu", () => {
    expect(visibleAdminItems(["dashboard.view"]).map(adminItemPath)).toEqual(["/admin"]);
  });
  it("does not expose finance navigation to support-only permissions", () => {
    const paths = visibleAdminItems(["dashboard.view", "support.view"]).map(adminItemPath);
    expect(paths).toEqual(["/admin", "/admin/support", "/admin/content/contact_messages"]);
    expect(paths).not.toContain("/admin/finance");
  });
  it("groups every existing menu exactly once", () => {
    const keys = adminGroups.flatMap(groupKeys);
    expect(keys.length).toBe(adminItems.length);
    for (const item of adminItems) expect(keys.filter((key) => key === (item.resource || item.to))).toHaveLength(1);
  });
  it("shows only customer support and dashboard groups to support staff", () => {
    expect(visibleAdminGroups(["dashboard.view", "support.view"]).map(group => group.label)).toEqual(["Dashboard", "Support Tickets"]);
  });
  it("does not expose unrelated leaves inside a partially authorized learning group", () => {
    expect(visibleAdminGroups(["learning.grade"]).flatMap(groupKeys)).toEqual(["/admin/grading"]);
  });
  it("never nests deeper than main menu and its pages", () => {
    for (const g of adminGroups) for (const b of g.children) expect(b.label).toBe(g.label);
  });
  it("preserves course category breadcrumbs without duplicate destinations", () => {
    expect(adminBreadcrumbs("/admin/content/course_categories", ["courses.update"])).toEqual(["Category Management", "Course categories"]);
    expect(new Set(adminItems.map(adminItemPath)).size).toBe(adminItems.length);
  });
});