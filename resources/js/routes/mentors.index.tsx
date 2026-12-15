import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { User } from "lucide-react";
import { PublicLayout } from "@/components/site/PublicLayout";
import { EmptyState, PageHero } from "@/components/site/cards";
import { RouteError, RouteNotFound } from "@/components/site/RouteStates";
import { pq } from "@/lib/public.functions";
import { seoHead } from "@/lib/seo";

export const Route = createFileRoute("/mentors/")({
  loader: ({ context }) => context.queryClient.ensureQueryData(pq.mentors()),
  head: () => seoHead({ title: "Our mentors", description: "Meet the experienced mentors who teach at Hatmee IT Academy.", path: "/mentors" }),
  errorComponent: RouteError,
  notFoundComponent: () => <RouteNotFound />,
  component: MentorsPage,
});

function MentorsPage() {
  const { data } = useSuspenseQuery(pq.mentors());
  return (
    <PublicLayout>
      <PageHero eyebrow="Mentors" title="Learn from practitioners" text="Our mentors teach the skills they use every day." />
      <div className="mx-auto max-w-6xl px-4 py-10">
        {data.length ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {data.map((m) => (
              <Link key={m.id} to="/mentors/$slug" params={{ slug: m.slug }} className="group rounded-xl border border-border bg-card p-5 text-center hover:border-primary">
                {m.photo_url ? <img src={m.photo_url} alt={m.name} loading="lazy" className="mx-auto h-28 w-28 rounded-full object-cover" /> : <div className="mx-auto flex h-28 w-28 items-center justify-center rounded-full bg-primary-soft text-primary"><User className="h-10 w-10" /></div>}
                <p className="mt-4 font-semibold group-hover:text-primary">{m.name}</p>
                <p className="text-sm text-muted-foreground">{m.headline}</p>
              </Link>
            ))}
          </div>
        ) : (
          <EmptyState text="Mentor profiles are coming soon." />
        )}
      </div>
    </PublicLayout>
  );
}
