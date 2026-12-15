import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { BookOpen, Check, Layers } from "lucide-react";
import { PublicLayout } from "@/components/site/PublicLayout";
import { RouteError, RouteNotFound } from "@/components/site/RouteStates";
import { Markdown } from "@/components/site/Markdown";
import { Button } from "@/components/ui/button";
import { cq2 } from "@/lib/commerce.functions";
import { formatBdt } from "@/lib/format";
import { seoHead } from "@/lib/seo";

export const Route = createFileRoute("/bundles/$slug")({
  loader: async ({ context, params }) => {
    const b = await context.queryClient.ensureQueryData(cq2.bundle(params.slug));
    if (!b) throw notFound();
    return b;
  },
  head: ({ loaderData: b, params }) => seoHead({ title: b?.title ?? "Bundle", description: b?.subtitle || `${b?.courses.length ?? ""} courses in one pack`, path: `/bundles/${params.slug}`, image: b?.cover_url }),
  errorComponent: RouteError,
  notFoundComponent: () => <RouteNotFound what="bundle" />,
  component: BundlePage,
});

function BundlePage() {
  const { slug } = Route.useParams();
  const { data: b } = useSuspenseQuery(cq2.bundle(slug));
  if (!b) return null;
  const price = b.sale_price ?? b.price;
  const save = b.worth - price;
  const owned = new Set(b.owned_course_ids ?? []);
  const ownsAll = owned.size > 0 && owned.size >= b.courses.length;
  return (
    <PublicLayout>
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-primary"><Layers className="h-4 w-4" />Course bundle · {b.courses.length} courses</p>
          <h1 className="mt-2 text-3xl font-bold sm:text-4xl">{b.title}</h1>
          {b.subtitle && <p className="mt-3 text-lg text-muted-foreground">{b.subtitle}</p>}
          {b.cover_url && <img src={b.cover_url} alt="" className="mt-6 aspect-video w-full rounded-2xl object-cover" />}
          <h2 className="mt-8 text-xl font-bold">What's included</h2>
          <ul className="mt-3 space-y-2">
            {b.courses.map((c) => (
              <li key={c.id} className="flex items-center gap-3 rounded-xl border border-border bg-card p-3">
                {c.cover_url ? <img src={c.cover_url} alt="" loading="lazy" className="h-12 w-20 shrink-0 rounded-md object-cover" /> : <span className="flex h-12 w-20 shrink-0 items-center justify-center rounded-md bg-primary/10"><BookOpen className="h-5 w-5 text-primary" /></span>}
                <div className="min-w-0 flex-1"><Link to="/courses/$slug" params={{ slug: c.slug }} className="font-semibold hover:text-primary">{c.title}</Link><p className="text-xs text-muted-foreground">{formatBdt(c.price)} on its own</p></div>
                {owned.has(c.id) && <span className="flex items-center gap-1 text-xs text-success"><Check className="h-4 w-4" />You have this</span>}
              </li>
            ))}
          </ul>
          {b.description && <div className="prose prose-invert mt-8 max-w-none"><Markdown>{b.description}</Markdown></div>}
        </div>
        <aside className="lg:sticky lg:top-24 lg:self-start">
          <div className="rounded-2xl border border-primary/30 bg-card p-6 shadow-glow">
            <p className="text-3xl font-bold">{formatBdt(price)}</p>
            {b.worth > price && <p className="mt-1 text-sm text-muted-foreground"><span className="line-through">{formatBdt(b.worth)}</span> · <span className="font-semibold text-primary">You save {formatBdt(save)}</span></p>}
            <ul className="mt-4 space-y-2 text-sm">
              <li className="flex gap-2"><Check className="h-4 w-4 text-primary" />{b.courses.length} full courses</li>
              <li className="flex gap-2"><Check className="h-4 w-4 text-primary" />{b.access_days ? `${b.access_days} days access` : "Lifetime access"}</li>
              <li className="flex gap-2"><Check className="h-4 w-4 text-primary" />Certificates for each course</li>
            </ul>
            {ownsAll ? <Button asChild className="mt-6 w-full"><Link to="/dashboard">Go to my courses</Link></Button>
              : <Button asChild size="lg" className="mt-6 w-full"><Link to="/checkout/$slug" params={{ slug: b.slug }} search={{ bundle: true }}>Buy the bundle</Link></Button>}
          </div>
        </aside>
      </div>
    </PublicLayout>
  );
}
