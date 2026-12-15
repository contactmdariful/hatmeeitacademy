import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { PublicLayout } from "@/components/site/PublicLayout";
import { EmptyState, PageHero, PostCard } from "@/components/site/cards";
import { RouteError, RouteNotFound } from "@/components/site/RouteStates";
import { pq } from "@/lib/public.functions";
import { seoHead } from "@/lib/seo";

export const Route = createFileRoute("/blog/")({
  loader: ({ context }) => context.queryClient.ensureQueryData(pq.posts()),
  head: () => seoHead({ title: "Blog", description: "Guides, tips and news from Hatmee IT Academy.", path: "/blog" }),
  errorComponent: RouteError,
  notFoundComponent: () => <RouteNotFound />,
  component: BlogPage,
});

function BlogPage() {
  const { data } = useSuspenseQuery(pq.posts());
  return (
    <PublicLayout>
      <PageHero eyebrow="Blog" title="Ideas you can use" text="Practical guides for growing your skills and business." />
      <div className="mx-auto max-w-6xl px-4 py-10">
        {data.posts.length ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{data.posts.map((p) => <PostCard key={p.id} p={p} />)}</div>
        ) : (
          <EmptyState text="Articles are coming soon." />
        )}
      </div>
    </PublicLayout>
  );
}
