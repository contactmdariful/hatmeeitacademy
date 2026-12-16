import { describe, expect, it } from "vitest";
import { appRedirectFor } from "./app-mode";

describe("appRedirectFor", () => {
  it.each(["/app", "/app/profile", "/app/live", "/app/forgot", "/learn/seo"])("keeps %s", (p) => {
    expect(appRedirectFor(p)).toBeNull();
  });
  it.each(["/", "/courses/seo", "/checkout/seo", "/membership", "/dashboard", "/admin", "/orders", "/applesauce", "/register", "/privacy"])("sends %s home", (p) => {
    expect(appRedirectFor(p)).toBe("/app");
  });
  it("maps the site's sign-in pages to the app's", () => {
    expect(appRedirectFor("/login")).toBe("/app/login");
    expect(appRedirectFor("/forgot-password")).toBe("/app/forgot");
  });
});
