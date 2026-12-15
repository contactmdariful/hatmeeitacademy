/** Crawl discovery must never inherit the editor's request hostname. */
export const PUBLIC_SITE_ORIGIN = "https://hatmeeitacademy.com";

export function seoOrigin(configured?: string | null): string {
  return configured?.trim().replace(/\/+$/, "") || PUBLIC_SITE_ORIGIN;
}

/** Exhaust public lists and fail closed instead of emitting incomplete XML. */
export async function sitemapRows<T>(
  fetchPage: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
): Promise<T[]> {
  const rows: T[] = [];
  const size = 1000;
  for (let from = 0; ; from += size) {
    const page = await fetchPage(from, from + size - 1);
    if (page.error || !page.data) throw new Error("Could not load public sitemap content.");
    rows.push(...page.data);
    if (page.data.length < size) return rows;
  }
}