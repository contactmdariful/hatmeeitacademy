// Tiny search-param parsers for route `validateSearch` (keeps zod out of the entry bundle).
type Raw = Record<string, unknown>;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const sp = {
  str(v: unknown, max = 500): string | undefined {
    if (typeof v === "number") v = String(v);
    return typeof v === "string" && v.length <= max ? v : undefined;
  },
  oneOf<T extends string>(v: unknown, allowed: readonly T[]): T | undefined {
    return typeof v === "string" && (allowed as readonly string[]).includes(v) ? (v as T) : undefined;
  },
  uuid(v: unknown): string | undefined {
    return typeof v === "string" && UUID.test(v) ? v : undefined;
  },
  int(v: unknown, fallback: number, min = Number.MIN_SAFE_INTEGER): number {
    const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
    return Number.isInteger(n) && n >= min ? n : fallback;
  },
};
export type { Raw as SearchRaw };

/** "blog_posts" → "Blog posts" — used in route heads so they don't import the CMS config. */
export const humanizeKey = (k: string) => (k.charAt(0).toUpperCase() + k.slice(1)).replace(/[_-]+/g, " ");
