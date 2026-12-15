import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ArrowLeft, Check } from "lucide-react";
import { PublicLayout } from "@/components/site/PublicLayout";
import { Markdown } from "@/components/site/Markdown";
import { PlanBuyBox } from "@/components/site/PlanBuyBox";
import { RouteError, RouteNotFound } from "@/components/site/RouteStates";
import { mq } from "@/lib/membership.functions";
import { PERIOD_LABEL, type Period } from "@/lib/membership-rules";
import { formatBdt } from "@/lib/format";
import { seoHead } from "@/lib/seo";

export const Route = createFileRoute("/membership/$slug")({
  loader: async ({ context, params }) => {
    const p = await context.queryClient.ensureQueryData(mq.plan(params.slug));
    if (!p) throw notFound();
    return { name: p.name as string, summary: p.summary as string };
  },
  head: ({ loaderData, params }) => seoHead({
    title: loaderData ? `${loaderData.name} membership` : "Membership plan",
    description: loaderData?.summary || "Business support membership from Hatmee IT Academy.",
    path: `/membership/${params.slug}`,
  }),
  errorComponent: RouteError,
  notFoundComponent: () => <RouteNotFound what="plan" />,
  component: PlanPage,
});

function PlanPage() {
  const { slug } = Route.useParams();
  const { data: p } = useSuspenseQuery(mq.plan(slug));
  if (!p) return null;
  return (
    <PublicLayout>
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-10 lg:grid-cols-[1fr_340px]">
        <div>
          <Link to="/membership" className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" />All plans</Link>
          <p className="mt-6 text-xs font-semibold uppercase tracking-wider text-primary">{PERIOD_LABEL[p.period as Period]} membership</p>
          <h1 className="mt-1 text-3xl font-bold">{p.name}</h1>
          {p.summary && <p className="mt-3 text-lg text-muted-foreground">{p.summary}</p>}
          {p.description && <div className="mt-8"><Markdown>{p.description}</Markdown></div>}
        </div>
        <aside className="h-fit space-y-4 rounded-xl border border-border bg-card p-6 lg:sticky lg:top-24">
          <p className="text-3xl font-bold">{formatBdt(p.price)}<span className="text-base font-normal text-muted-foreground"> / {PERIOD_LABEL[p.period as Period].toLowerCase()}</span></p>
          <ul className="space-y-2 text-sm">
            <li className="flex gap-2"><Check className="h-4 w-4 text-primary" />First reply within {p.response_hours} hours</li>
            <li className="flex gap-2"><Check className="h-4 w-4 text-primary" />{p.ticket_limit ? `${p.ticket_limit} tickets per period` : "Unlimited tickets"}</li>
          </ul>
          <PlanBuyBox plan={{ id: p.id, slug: p.slug, price: Number(p.price) }} />
        </aside>
      </div>
    </PublicLayout>
  );
}
