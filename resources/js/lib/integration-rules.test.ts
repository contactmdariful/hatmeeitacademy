import { describe, expect, it } from "vitest";
import { integrationState } from "./integration-rules";
describe("integration status", () => {
  const at = "2026-10-23T00:00:00Z";
  it("never shows verified just because credentials are entered", () => {
    expect(integrationState(true, null)).toBe("unverified");
  });
  it("uses the real last test result", () => {
    expect(integrationState(true, { ok: true, message: "", at })).toBe("verified");
    expect(integrationState(true, { ok: false, message: "", at })).toBe("failed");
  });
  it("reports missing credentials even after an old successful test", () => {
    expect(integrationState(false, { ok: true, message: "", at })).toBe("not_configured");
  });
});
import { bkashEnvironment } from "./integration-rules";
describe("gateway environment", () => {
  it("is sandbox only when the base URL says sandbox", () => {
    expect(bkashEnvironment("https://tokenized.sandbox.bka.sh/v1.2.0-beta")).toBe("sandbox");
    expect(bkashEnvironment(undefined)).toBe("live");
  });
});

import { credentialNames, validateCredential } from "./integration-rules";
describe("admin-editable credentials", () => {
  it("bKash allows its four keys plus base URL only", () => {
    expect(credentialNames("bkash")).toEqual(["BKASH_USERNAME", "BKASH_PASSWORD", "BKASH_APP_KEY", "BKASH_APP_SECRET", "BKASH_BASE_URL"]);
  });
  it("base URL must be https", () => {
    expect(validateCredential("PAYSTATION_BASE_URL", "http://api.paystation.com.bd")).not.toBeNull();
    expect(validateCredential("PAYSTATION_BASE_URL", "https://api.paystation.com.bd")).toBeNull();
  });
  it("rejects empty values", () => { expect(validateCredential("BKASH_APP_KEY", "  ")).not.toBeNull(); });
});
