import { describe, expect, it } from "vitest";
import { safeRedirectPath } from "./redirect-rules";
import { buildSchema, RESOURCES } from "./cms-config";
describe("Hatmee redirects", () => {
  it.each(["/courses/new-course", "/about", "/blog/ডিজিটাল", "/courses?q=design"]) ("accepts site-relative %s", path => expect(safeRedirectPath(path)).toBe(true));
  it.each(["https://evil.example", "//evil.example", "/\\evil.example", "/%2fevil.example", "/%252fevil.example", "/\nevil.example", "javascript:alert(1)"]) ("rejects off-site or ambiguous %s", path => expect(safeRedirectPath(path)).toBe(false));
  it("validates destinations in the manager save schema", () => {
    const schema = buildSchema(RESOURCES.redirects);
    expect(schema.safeParse({from_path:"/old",to_path:"/courses/new"}).success).toBe(true);
    expect(schema.safeParse({from_path:"/old",to_path:"//evil.example"}).success).toBe(false);
  });
});