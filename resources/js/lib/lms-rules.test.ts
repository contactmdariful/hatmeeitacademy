import { describe, expect, it } from "vitest";
import { accessExpiry, effectivePrice, isFreeCourse, progressPercent, toEmbed } from "./lms-rules";

describe("lms rules", () => {
  it("uses sale price only when lower", () => {
    expect(effectivePrice(2000, 1500)).toBe(1500);
    expect(effectivePrice(2000, 2500)).toBe(2000);
    expect(effectivePrice(2000, null)).toBe(2000);
  });
  it("free means the payable price is 0", () => {
    expect(isFreeCourse(0, null)).toBe(true);
    expect(isFreeCourse(1000, 0)).toBe(true);
    expect(isFreeCourse(1000, null)).toBe(false);
  });
  it("access days set expiry, empty means lifetime", () => {
    const from = new Date("2026-01-01T00:00:00Z");
    expect(accessExpiry(30, from)?.toISOString()).toBe("2026-01-31T00:00:00.000Z");
    expect(accessExpiry(null, from)).toBeNull();
  });
  it("progress percent", () => {
    expect(progressPercent(1, 3)).toBe(33);
    expect(progressPercent(0, 0)).toBe(0);
  });
  it("embeds youtube and vimeo, rejects others", () => {
    expect(toEmbed("https://youtu.be/abc123")?.src).toBe("https://www.youtube-nocookie.com/embed/abc123?rel=0&playsinline=1");
    expect(toEmbed("https://www.youtube.com/watch?v=xyz")?.src).toContain("/embed/xyz");
    expect(toEmbed("https://vimeo.com/12345")?.src).toBe("https://player.vimeo.com/video/12345");
    expect(toEmbed("javascript:alert(1)")).toBeNull();
  });
});
import { toEmbed as te } from "./lms-rules";
describe("youtube start time", () => { it("keeps ?t= seconds", () => expect(te("https://youtu.be/abc123xyz?t=90")?.src).toContain("&start=90")); });
