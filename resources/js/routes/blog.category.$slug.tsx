import { createFileRoute, notFound } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { PublicLayout } from "@/components/site/PublicLayout";
import { EmptyState, PageHero, PostCard } from "@/components/site/cards";
import { RouteError, RouteNotFound } from "@/components/site/RouteStates";
import { pq } from "@/lib/public.functions";
import { seoHead } from "@/lib/seo";

export const Route = createFileRoute("/blog/category/$slug")({
  loader: async ({ context, params }) => {
    const d = await context.queryClient.ensureQueryData(pq.posts(params.slug));
    if (d.notFound || !d.category) throw notFound();
    return d.category;
  },
  head: ({ loaderData, params }) =>
    loaderData
      ? seoHead({ title: `${loaderData.name} articles`, description: `Blog articles about ${loaderData.name}.`, path: `/blog/category/${params.slug}` })
      : { meta: [{ title: "Category not found" }, { name: "robots", content: "noindex" }] },
  errorComponent: RouteError,
  notFoundComponent: () => <RouteNotFound what="category" />,
  component: BlogCategory,
});

function BlogCategory() {
  const { slug } = Route.useParams();
  const { data } = useSuspenseQuery(pq.posts(slug));
  return (
    <PublicLayout>
      <PageHero eyebrow="Blog" title={data.category?.name ?? ""} />
      <div className="mx-auto max-w-6xl px-4 py-10">
        {data.posts.length ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{data.posts.map((p) => <PostCard key={p.id} p={p} />)}</div>
        ) : (
          <EmptyState text="No articles in this category yet." />
        )}
      </div>
    </PublicLayout>
  );
}
