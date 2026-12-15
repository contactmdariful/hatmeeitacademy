import { describe, expect, it } from "vitest";
import { seoOrigin, sitemapRows } from "./seo-origin";

describe("public crawl discovery", () => {
  it("uses the primary domain when no canonical address is configured", () => {
    expect(seoOrigin("")).toBe("https://hatmeeitacademy.com");
    expect(seoOrigin(null)).toBe("https://hatmeeitacademy.com");
  });
  it("preserves an explicitly configured public address", () => {
    expect(seoOrigin("https://www.hatmeeitacademy.com/")).toBe("https://www.hatmeeitacademy.com");
  });
  it("includes public rows beyond the database page limit", async () => {
    const source = Array.from({ length: 1001 }, (_, id) => ({ id }));
    expect(await sitemapRows(async (from, to) => ({ data: source.slice(from, to + 1), error: null }))).toHaveLength(1001);
  });
  it("does not return a partial sitemap after a query failure", async () => {
    await expect(sitemapRows(async () => ({ data: null, error: new Error("Unavailable") }))).rejects.toThrow("Could not load public sitemap content.");
  });
});