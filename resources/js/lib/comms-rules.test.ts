import { describe, expect, it } from "vitest";
import { normalizeBdPhone, renderTemplate, retryDelayMinutes, trackingAllowed, purchaseEventId } from "./comms-rules";

describe("comms rules", () => {
  it("fills template variables", () => {
    expect(renderTemplate("Hi {{name}}, order {{ order_number }}{{missing}}", { name: "রহিম", order_number: "HA-1" })).toBe("Hi রহিম, order HA-1");
  });
  it("normalizes BD numbers", () => {
    expect(normalizeBdPhone("01712-345678")).toBe("8801712345678");
    expect(normalizeBdPhone("+8801712345678")).toBe("8801712345678");
    expect(normalizeBdPhone("01212345678")).toBeNull();
  });
  it("backs off retries", () => {
    expect([1, 2, 3, 4, 9].map(retryDelayMinutes)).toEqual([1, 5, 30, 120, 120]);
  });
  it("tracking needs consent when required", () => {
    expect(trackingAllowed(true, true, null)).toBe(false);
    expect(trackingAllowed(true, true, "granted")).toBe(true);
    expect(trackingAllowed(true, false, null)).toBe(true);
    expect(trackingAllowed(false, false, "granted")).toBe(false);
  });
  it("browser and server share the purchase event id", () => {
    expect(purchaseEventId("abc")).toBe("purchase_abc");
  });
});
