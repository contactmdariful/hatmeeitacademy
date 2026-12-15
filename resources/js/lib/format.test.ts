import { describe, expect, it } from "vitest";
import { formatPublicationDate } from "./format";

describe("Publication date hydration", () => {
  it("keeps a late UTC publication on the same day in Dhaka and the server", () => {
    expect(formatPublicationDate("2026-10-26T23:30:00Z")).toBe("26 Oct 2026");
    expect(formatPublicationDate("2026-10-27T05:30:00+06:00", "long")).toBe("26 October 2026");
  });
  it("does not render an invalid date", () => {
    expect(formatPublicationDate("invalid")).toBe("");
  });
});