import { describe, expect, it } from "vitest";
import { footerLine, homeItemSchema, homeSectionSchema, splitHighlight } from "./home-rules";

describe("home rules", () => {
  it("highlights words wrapped in ** and keeps mixed Bangla/English", () => {
    expect(splitHighlight("শিখুন **Digital Skills.**")).toEqual([{ text: "শিখুন ", hi: false }, { text: "Digital Skills.", hi: true }]);
  });
  it("footer replaces {year}", () => {
    expect(footerLine("© {year} Hatmee", "x", 2026)).toBe("© 2026 Hatmee");
    expect(footerLine("", "Hatmee IT Academy", 2027)).toBe("© 2027 Hatmee IT Academy. All rights reserved.");
  });
  it("rejects unsafe button links", () => {
    expect(homeItemSchema.safeParse({ title: "a", url: "javascript:alert(1)" }).success).toBe(false);
    expect(homeItemSchema.safeParse({ title: "a", url: "/courses" }).success).toBe(true);
  });
  it("limits cards to 12", () => {
    const base = { key: "x", is_enabled: true, sort_order: 1, eyebrow: "", heading: "", subheading: "", body: "", footnote: "", image_url: null, cta_label: "", cta_url: "", cta2_label: "", cta2_url: "" };
    expect(homeSectionSchema.safeParse({ ...base, items: Array(13).fill({ title: "t" }) }).success).toBe(false);
  });
});
