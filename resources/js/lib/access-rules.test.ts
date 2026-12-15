import { describe, expect, it } from "vitest";
import { accessType, dashboardPath, destinationAllowed, portalAllowed } from "./access-rules";
describe("exclusive access types", () => {
  it("rejects mixed Student and Super Admin roles", () => expect(accessType(["student","super_admin"])).toBe("none"));
  it("retains granular roles within Staff", () => expect(accessType(["content","finance"])).toBe("staff"));
  it("allows Mentors through public login only", () => { expect(portalAllowed("mentor","student",["learning.grade"])).toBe(true); expect(portalAllowed("mentor","admin",["dashboard.view"])).toBe(false); expect(dashboardPath("mentor")).toBe("/mentor"); });
  it("denies Staff public student login", () => expect(portalAllowed("staff","student",["dashboard.view"])).toBe(false));
  it("denies Students admin URLs despite accidental permissions", () => { expect(portalAllowed("student","admin",["dashboard.view"])).toBe(false); expect(destinationAllowed("student","/admin/payouts")).toBe(false); });
  it("separates Mentor and Student dashboards", () => { expect(destinationAllowed("mentor","/dashboard/courses")).toBe(false); expect(destinationAllowed("student","/mentor")).toBe(false); });
});