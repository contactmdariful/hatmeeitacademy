import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { PublicLayout } from "@/components/site/PublicLayout";
import { Markdown } from "@/components/site/Markdown";
import { RouteError, RouteNotFound } from "@/components/site/RouteStates";
import { pq } from "@/lib/public.functions";
import { redirectOrNotFound, seoHead } from "@/lib/seo";
import { formatPublicationDate } from "@/lib/format";

export const Route = createFileRoute("/blog/$slug")({
  loader: async ({ context, params }) => {
    const p = await context.queryClient.ensureQueryData(pq.post(params.slug));
    if (!p) return redirectOrNotFound(`/blog/${params.slug}`);
    return p;
  },
  head: ({ loaderData: p, params }) =>
    p
      ? {
          ...seoHead({ title: p.seo_title || p.title, description: p.seo_description || p.excerpt || p.title, path: `/blog/${params.slug}`, type: "article", image: p.cover_url }),
          scripts: [{
            type: "application/ld+json",
            children: JSON.stringify({ "@context": "https://schema.org", "@type": "Article", headline: p.title, datePublished: p.published_at, dateModified: p.updated_at, author: p.author_name ? { "@type": "Person", name: p.author_name } : undefined, publisher: { "@type": "Organization", name: "Hatmee IT Academy" } }),
          }],
        }
      : { meta: [{ title: "Article unavailable" }, { name: "robots", content: "noindex" }] },
  errorComponent: RouteError,
  notFoundComponent: () => <RouteNotFound what="article" />,
  component: PostPage,
});

function PostPage() {
  const { slug } = Route.useParams();
  const { data: p } = useSuspenseQuery(pq.post(slug));
  if (!p) return null;
  return (
    <PublicLayout>
      <article className="mx-auto max-w-3xl px-4 py-12">
        {p.category && (
          <Link to="/blog/category/$slug" params={{ slug: p.category.slug }} className="text-sm font-semibold uppercase tracking-widest text-primary">{p.category.name}</Link>
        )}
        <h1 className="mt-3 text-3xl font-bold leading-tight md:text-5xl">{p.title}</h1>
        <p className="mt-4 text-sm text-muted-foreground">
          {p.author_name}{p.author_name && p.published_at ? " · " : ""}{p.published_at && formatPublicationDate(p.published_at, "long")}
        </p>
        {p.cover_url && <img src={p.cover_url} alt={p.title} className="mt-8 aspect-[16/9] w-full rounded-xl object-cover" />}
        <div className="mt-8"><Markdown>{p.body}</Markdown></div>
      </article>
    </PublicLayout>
  );
}
