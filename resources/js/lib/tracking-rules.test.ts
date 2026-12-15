import { describe, expect, it } from "vitest";
import { GA4_EVENT, TIKTOK_EVENT, staffTrackingBlocked, type TrackEvent } from "./tracking-rules";

const EVENTS: TrackEvent[] = ["PageView", "ViewContent", "AddToCart", "InitiateCheckout", "Lead", "Purchase", "CompleteRegistration"];

describe("tracking event maps", () => {
  it("maps every platform event to a GA4 event name", () => {
    for (const e of EVENTS) expect(GA4_EVENT[e]).toMatch(/^[a-z_]+$/);
  });
  it("maps every platform event to a TikTok standard event", () => {
    for (const e of EVENTS) expect(TIKTOK_EVENT[e]).toBeTruthy();
  });
  it("keeps the purchase mapping stable for dedup with the server", () => {
    expect(GA4_EVENT.Purchase).toBe("purchase");
    expect(TIKTOK_EVENT.Purchase).toBe("CompletePayment");
  });
});

describe("staffTrackingBlocked", () => {
  it("blocks super admin and staff accounts", () => {
    expect(staffTrackingBlocked("super_admin")).toBe(true);
    expect(staffTrackingBlocked("staff")).toBe(true);
  });
  it("allows students, mentors and anonymous visitors", () => {
    expect(staffTrackingBlocked("student")).toBe(false);
    expect(staffTrackingBlocked("mentor")).toBe(false);
    expect(staffTrackingBlocked(null)).toBe(false);
    expect(staffTrackingBlocked(undefined)).toBe(false);
  });
});

import { isRelayedEvent } from "./tracking-rules";
describe("server relay of browser events", () => {
  it("relays the learning funnel events", () => {
    for (const e of ["PageView", "ViewContent", "AddToCart", "InitiateCheckout", "Lead", "CompleteRegistration"]) expect(isRelayedEvent(e)).toBe(true);
  });
  it("never relays Purchase from the browser (verified payments only)", () => {
    expect(isRelayedEvent("Purchase")).toBe(false);
  });
});
