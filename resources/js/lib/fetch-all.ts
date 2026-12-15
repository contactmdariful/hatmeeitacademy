/** Reads every row of a Supabase query in 1000-row pages so admin lists never silently stop at a cap. */
export async function fetchAll<T = any>(build: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: any }>, page = 1000, max = 50_000): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; from < max; from += page) {
    const { data, error } = await build(from, from + page - 1);
    if (error) throw error;
    out.push(...(data ?? []));
    if (!data || data.length < page) break;
  }
  return out;
}

/** Image fields accept uploaded media, https links, or site-relative paths like /stories/photo.webp. */
export function validImageRef(v: string): boolean {
  return v.startsWith("https://") || (v.startsWith("/") && !v.startsWith("//") && !/\s/.test(v));
}
