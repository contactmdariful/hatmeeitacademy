import { notFound, redirect } from "@tanstack/react-router";
import { resolveRedirect } from "./public.functions";

const SITE = "Hatmee IT Academy";
const ORIGIN = "https://hatmeeitacademy.com";

export function seoHead(opts: { title: string; description: string; path: string; type?: string; image?: string | null; noindex?: boolean }) {
  const t = opts.title.includes(SITE) ? opts.title : `${opts.title} — ${SITE}`;
  const desc = opts.description.slice(0, 170);
  const meta: Record<string, string>[] = [
    { title: t },
    { name: "description", content: desc },
    { property: "og:title", content: t },
    { property: "og:description", content: desc },
    { property: "og:type", content: opts.type ?? "website" },
    { property: "og:url", content: ORIGIN + opts.path },
    { property: "og:site_name", content: SITE },
    { name: "twitter:card", content: opts.image ? "summary_large_image" : "summary" },
  ];
  if (opts.image && opts.image.startsWith("https://")) {
    meta.push({ property: "og:image", content: opts.image }, { name: "twitter:image", content: opts.image });
  }
  if (opts.noindex) meta.push({ name: "robots", content: "noindex" });
  return { meta, links: opts.noindex ? [] : [{ rel: "canonical", href: ORIGIN + opts.path }] };
}

/** When content is missing: follow a saved redirect (301) or show 404. */
export async function redirectOrNotFound(path: string): Promise<never> {
  const to = await resolveRedirect({ data: { path } });
  if (to) throw redirect({ href: to, statusCode: 301 });
  throw notFound();
}
