export const POLICY_SLUGS = ["privacy", "terms", "refund-policy"] as const;
export function isPolicySlug(slug: unknown): boolean { return POLICY_SLUGS.some((value) => value === slug); }
export function policyNeedsPublishPermission(before: Record<string, unknown> | null, after: Record<string, unknown>): boolean {
  return (isPolicySlug(before?.["slug"]) || isPolicySlug(after["slug"])) && (before?.["status"] === "published" || after["status"] === "published");
}