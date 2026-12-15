import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Layers } from "lucide-react";
import { PublicLayout } from "@/components/site/PublicLayout";
import { EmptyState, PageHero } from "@/components/site/cards";
import { RouteError } from "@/components/site/RouteStates";
import { Button } from "@/components/ui/button";
import { cq2 } from "@/lib/commerce.functions";
import { formatBdt } from "@/lib/format";
import { seoHead } from "@/lib/seo";

export const Route = createFileRoute("/bundles/")({
  loader: ({ context }) => context.queryClient.ensureQueryData(cq2.bundles()),
  head: () => seoHead({ title: "Course bundles", description: "Save more by learning several Hatmee IT Academy courses together.", path: "/bundles" }),
  errorComponent: RouteError,
  component: BundlesPage,
});

function BundlesPage() {
  const { data } = useSuspenseQuery(cq2.bundles());
  return (
    <PublicLayout>
      <PageHero eyebrow="Bundles" title="Learn more, pay less" text="Course packs put together so you can go from basics to results — at a lower price than buying each course alone." />
      <div className="mx-auto max-w-6xl px-4 py-10">
        {data.length ? (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {data.map((b) => {
              const price = b.sale_price ?? b.price;
              return (
                <Link key={b.id} to="/bundles/$slug" params={{ slug: b.slug }} className="group flex flex-col overflow-hidden rounded-2xl border border-border bg-card transition-colors hover:border-primary">
                  {b.cover_url ? <img src={b.cover_url} alt="" loading="lazy" className="aspect-video w-full object-cover" /> : <div className="flex aspect-video items-center justify-center bg-primary/10"><Layers className="h-10 w-10 text-primary" /></div>}
                  <div className="flex flex-1 flex-col p-5">
                    <p className="text-xs font-semibold uppercase tracking-wider text-primary">{b.courses.length} courses</p>
                    <h2 className="mt-1 text-lg font-bold group-hover:text-primary">{b.title}</h2>
                    {b.subtitle && <p className="mt-2 text-sm text-muted-foreground">{b.subtitle}</p>}
                    <div className="mt-auto flex items-end gap-2 pt-4"><span className="text-2xl font-bold">{formatBdt(price)}</span>{b.worth > price && <span className="pb-1 text-sm text-muted-foreground line-through">{formatBdt(b.worth)}</span>}</div>
                  </div>
                </Link>
              );
            })}
          </div>
        ) : <EmptyState text="No bundles yet — check back soon." />}
      </div>
    </PublicLayout>
  );
}
