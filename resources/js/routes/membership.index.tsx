import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Check } from "lucide-react";
import { PublicLayout } from "@/components/site/PublicLayout";
import { EmptyState, PageHero } from "@/components/site/cards";
import { RouteError } from "@/components/site/RouteStates";
import { Button } from "@/components/ui/button";
import { mq } from "@/lib/membership.functions";
import { PERIOD_LABEL, type Period } from "@/lib/membership-rules";
import { formatBdt } from "@/lib/format";
import { seoHead } from "@/lib/seo";

export const Route = createFileRoute("/membership/")({
  loader: ({ context }) => context.queryClient.ensureQueryData(mq.plans()),
  head: () => seoHead({ title: "Business support membership", description: "Monthly, six-monthly and yearly support plans from Hatmee IT Academy with fast, dedicated help.", path: "/membership" }),
  errorComponent: RouteError,
  component: MembershipPage,
});

function MembershipPage() {
  const { data } = useSuspenseQuery(mq.plans());
  return (
    <PublicLayout>
      <PageHero eyebrow="Membership" title="Business support, on call" text="Get ongoing expert help for your website, marketing and tech — with guaranteed response times." />
      <div className="mx-auto max-w-6xl px-4 py-10">
        {data.length ? (
          <div className="grid gap-6 md:grid-cols-3">
            {data.map((p) => (
              <div key={p.id} className="flex flex-col rounded-xl border border-border bg-card p-6">
                <p className="text-xs font-semibold uppercase tracking-wider text-primary">{PERIOD_LABEL[p.period as Period]}</p>
                <h2 className="mt-1 text-xl font-bold">{p.name}</h2>
                <p className="mt-2 text-3xl font-bold">{formatBdt(p.price)}</p>
                {p.summary && <p className="mt-3 text-sm text-muted-foreground">{p.summary}</p>}
                <ul className="mt-4 flex-1 space-y-2 text-sm">
                  <li className="flex gap-2"><Check className="h-4 w-4 text-primary" />Reply within {p.response_hours} hours</li>
                  <li className="flex gap-2"><Check className="h-4 w-4 text-primary" />{p.ticket_limit ? `${p.ticket_limit} support tickets per period` : "Unlimited support tickets"}</li>
                </ul>
                <Button asChild className="mt-6"><Link to="/membership/$slug" params={{ slug: p.slug }}>View plan</Link></Button>
              </div>
            ))}
          </div>
        ) : <EmptyState text="Membership plans are coming soon." />}
      </div>
    </PublicLayout>
  );
}
