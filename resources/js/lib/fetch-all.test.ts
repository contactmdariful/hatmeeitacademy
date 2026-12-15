import { describe, expect, it } from "vitest";
import { fetchAll, validImageRef } from "./fetch-all";

describe("fetchAll", () => {
  it("returns more than 1000 rows across pages", async () => {
    const all = Array.from({ length: 2500 }, (_, i) => i);
    const rows = await fetchAll(async (from, to) => ({ data: all.slice(from, to + 1), error: null }));
    expect(rows.length).toBe(2500);
  });
});

describe("validImageRef", () => {
  it("accepts site images like /stories/photo-1.webp", () => expect(validImageRef("/stories/photo-1.webp")).toBe(true));
  it("rejects protocol-relative links", () => expect(validImageRef("//evil.com/x.png")).toBe(false));
});
