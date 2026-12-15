import { describe, expect, it } from "vitest";
import { buildSchema, changesPublication, RESOURCES, slugify, validatePolicyPage } from "./cms-config";

describe("publishing needs publish permission", () => {
  const pages = RESOURCES.pages;
  it("draft → published counts as publishing", () => {
    expect(changesPublication(pages, { status: "draft" }, { status: "published" })).toBe(true);
  });
  it("published → archived counts as unpublishing", () => {
    expect(changesPublication(pages, { status: "published" }, { status: "archived" })).toBe(true);
  });
  it("editing a draft does not", () => {
    expect(changesPublication(pages, { status: "draft" }, { status: "draft" })).toBe(false);
  });
  it.each([RESOURCES.pages, RESOURCES.blog_posts])("requires publisher for live content edits", (resource) => {
    expect(changesPublication(resource, { status: "published", body: "old" }, { status: "published", body: "new" })).toBe(true);
  });
  it("requires publisher for an already-published blog insert", () => {
    expect(changesPublication(RESOURCES.blog_posts, null, { status: "published" })).toBe(true);
  });
});

describe("course rules", () => {
  const schema = buildSchema(RESOURCES.courses);
  const base = { title: "Facebook Ads", slug: "facebook-ads", price: 5000, level: "beginner", delivery: "recorded", status: "draft" };
  it("sale price must be lower than price", () => {
    expect(schema.safeParse({ ...base, sale_price: 6000 }).success).toBe(false);
    expect(schema.safeParse({ ...base, sale_price: 3000 }).success).toBe(true);
  });
  it("empty access length means lifetime (null)", () => {
    const r = schema.safeParse({ ...base, access_days: "" });
    expect(r.success && (r.data as any).access_days).toBe(null);
  });
});

describe("page addresses", () => {
  it("reserved addresses are rejected", () => {
    const r = buildSchema(RESOURCES.pages).safeParse({ title: "x", slug: "courses", status: "draft" });
    expect(r.success).toBe(false);
  });
  it("slugify keeps Bangla letters", () => {
    expect(slugify("ডিজিটাল Marketing 101!")).toBe("ডিজিটাল-marketing-101");
  });
});

describe("policy publication", () => {
  it.each(["privacy", "terms", "refund-policy"])("requires an effective date for published %s", (slug) => {
    expect(validatePolicyPage({ slug, status: "published", effective_date: null })).toBe(false);
    expect(validatePolicyPage({ slug, status: "published", effective_date: "2026-10-23" })).toBe(true);
    expect(validatePolicyPage({ slug, status: "draft", effective_date: null })).toBe(true);
  });
  it("requires publish permission when modifying a published policy", () => {
    expect(changesPublication(RESOURCES.pages, { slug: "privacy", status: "published" }, { slug: "privacy", status: "published" })).toBe(true);
    expect(changesPublication(RESOURCES.pages, { slug: "privacy", status: "draft" }, { slug: "privacy", status: "draft" })).toBe(false);
  });
  it("rejects invalid calendar dates", () => {
    expect(buildSchema(RESOURCES.pages).safeParse({ title: "Privacy", slug: "privacy", status: "draft", effective_date: "2026-02-30" }).success).toBe(false);
  });
});
