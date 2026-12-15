export type AccessType = "super_admin" | "staff" | "mentor" | "student" | "none";
export function accessType(roles: string[]): AccessType {
  const kinds = new Set(roles.map((role) => ["super_admin", "mentor", "student"].includes(role) ? role : "staff"));
  if (kinds.size !== 1) return "none";
  return [...kinds][0] as AccessType;
}
export function portalAllowed(type: AccessType, portal: "student" | "admin", permissions: string[]) {
  return portal === "admin" ? ["super_admin", "staff"].includes(type) && permissions.includes("dashboard.view") : ["student", "mentor"].includes(type);
}
export function dashboardPath(type: AccessType) {
  return type === "mentor" ? "/mentor" : type === "staff" || type === "super_admin" ? "/admin" : "/dashboard";
}
export function destinationAllowed(type: AccessType, path: string) {
  if (!path.startsWith("/") || path.startsWith("//") || path.includes("\\")) return false;
  const pathname = path.split(/[?#]/)[0] ?? "";
  if (/^\/admin(?:\/|$)/.test(pathname)) return type === "staff" || type === "super_admin";
  if (/^\/mentor(?:\/|$)/.test(pathname)) return type === "mentor";
  if (/^\/(dashboard|orders|support|learn)(?:\/|$)/.test(pathname)) return type === "student";
  return true;
}