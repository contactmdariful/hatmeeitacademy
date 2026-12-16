import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react";
import { PublicLayout } from "@/components/site/PublicLayout";
import { PageHero } from "@/components/site/cards";
import { pq } from "@/lib/public.functions";

export const Route = createFileRoute("/categories/")({
  head: () => ({
    meta: [
      { title: "Learning Paths — Hatmee IT Academy" },
      { name: "description", content: "Browse learning categories: Website & E-commerce, Digital Marketing, Design, Business Technology and more." },
      { property: "og:title", content: "Learning Paths — Hatmee IT Academy" },
      { property: "og:description", content: "Pick the learning path that fits your business goals." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
    links: [{ rel: "canonical", href: "https://hatmeeitacademy.com/categories" }],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(pq.categories()),
  component: CategoriesPage,
});

function CategoriesPage() {
  const { data } = useSuspenseQuery(pq.categories());
  return (
    <PublicLayout>
      <PageHero eyebrow="Learning paths" title="আপনার প্রয়োজনীয় Skills, এক জায়গায়।" text="নিজের লক্ষ্য অনুযায়ী learning category বেছে নিন।" />
      <div className="mx-auto grid max-w-6xl gap-4 px-4 py-12 sm:grid-cols-2 lg:grid-cols-3">
        {data.length === 0 && <p className="text-muted-foreground">Categories will appear here soon. <Link to="/courses" className="text-primary underline">Browse all courses</Link></p>}
        {data.map((c) => (
          <Link key={c.id} to="/categories/$slug" params={{ slug: c.slug }} className="group rounded-2xl border border-border bg-card p-6 hover:border-primary/50">
            <h2 className="flex items-center gap-2 font-semibold group-hover:text-primary">{c.name}<ArrowRight className="h-4 w-4" /></h2>
            {c.description && <p className="mt-2 text-sm text-muted-foreground">{c.description}</p>}
          </Link>
        ))}
      </div>
    </PublicLayout>
  );
}
