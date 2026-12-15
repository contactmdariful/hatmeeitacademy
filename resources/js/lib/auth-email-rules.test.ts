import { describe, expect, it } from "vitest";
import { classifyEmailError, resendSeconds } from "./auth-email-rules";

describe("auth email failure handling", () => {
  it("distinguishes rate-limited requests from accepted requests", () => {
    expect(classifyEmailError({ status: 429, code: "over_email_send_rate_limit" })).toBe("rate_limited");
  });
  it("does not report a provider failure as accepted", () => {
    expect(classifyEmailError({ status: 500, message: "Error sending recovery email" })).toBe("failed");
  });
  it("identifies disabled email sending", () => {
    expect(classifyEmailError({ code: "email_provider_disabled" })).toBe("unavailable");
  });
  it("keeps resend blocked for sixty seconds and permits it afterward", () => {
    expect(resendSeconds(61_000, 1_000)).toBe(60);
    expect(resendSeconds(61_000, 60_001)).toBe(1);
    expect(resendSeconds(61_000, 61_000)).toBe(0);
  });
});