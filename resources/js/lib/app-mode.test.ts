import { describe, expect, it } from "vitest";
import { appRedirectFor } from "./app-mode";

describe("appRedirectFor", () => {
  it.each(["/app", "/app/profile", "/learn/seo", "/certificates/AB12", "/forgot-password", "/reset-password", "/privacy"])("keeps %s", (p) => {
    expect(appRedirectFor(p)).toBeNull();
  });
  it.each(["/", "/courses/seo", "/checkout/seo", "/membership", "/dashboard", "/admin", "/orders", "/applesauce"])("sends %s home", (p) => {
    expect(appRedirectFor(p)).toEqual({ to: "/app" });
  });
  it("maps the site's sign-in pages", () => {
    expect(appRedirectFor("/login")).toEqual({ to: "/app/login" });
    expect(appRedirectFor("/register")).toEqual({ to: "/app/login", mode: "register" });
  });
});
