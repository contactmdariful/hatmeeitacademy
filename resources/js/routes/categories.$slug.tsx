import { createFileRoute, notFound } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { PublicLayout } from "@/components/site/PublicLayout";
import { CourseCard, EmptyState, PageHero } from "@/components/site/cards";
import { RouteError, RouteNotFound } from "@/components/site/RouteStates";
import { pq } from "@/lib/public.functions";
import { seoHead } from "@/lib/seo";
import { CategoryChips } from "./courses.index";

export const Route = createFileRoute("/categories/$slug")({
  loader: async ({ context, params }) => {
    const [data] = await Promise.all([
      context.queryClient.ensureQueryData(pq.courses(params.slug)),
      context.queryClient.ensureQueryData(pq.categories()),
    ]);
    if (data.notFound || !data.category) throw notFound();
    return data.category;
  },
  head: ({ loaderData, params }) =>
    loaderData
      ? seoHead({ title: `${loaderData.name} courses`, description: loaderData.description || `Courses in ${loaderData.name}.`, path: `/categories/${params.slug}` })
      : { meta: [{ title: "Category not found" }, { name: "robots", content: "noindex" }] },
  errorComponent: RouteError,
  notFoundComponent: () => <RouteNotFound what="category" />,
  component: CategoryPage,
});

function CategoryPage() {
  const { slug } = Route.useParams();
  const { data } = useSuspenseQuery(pq.courses(slug));
  return (
    <PublicLayout>
      <PageHero eyebrow="Category" title={data.category?.name ?? ""} text={data.category?.description ?? ""} />
      <div className="mx-auto max-w-6xl space-y-8 px-4 py-10">
        <CategoryChips active={slug} />
        {data.courses.length ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{data.courses.map((c) => <CourseCard key={c.id} c={c} />)}</div>
        ) : (
          <EmptyState text="No courses in this category yet." />
        )}
      </div>
    </PublicLayout>
  );
}
