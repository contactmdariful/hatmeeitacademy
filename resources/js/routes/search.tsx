import { sp, type SearchRaw } from "@/lib/search-params";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { track } from "@/components/site/Tracking";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useState, useEffect } from "react";
import { Search } from "lucide-react";
import { PublicLayout } from "@/components/site/PublicLayout";
import { CourseCard, EmptyState, PostCard } from "@/components/site/cards";
import { RouteError, RouteNotFound } from "@/components/site/RouteStates";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { pq } from "@/lib/public.functions";
import { seoHead } from "@/lib/seo";

export const Route = createFileRoute("/search")({
  validateSearch: (s: SearchRaw) => ({ q: sp.str(s.q, 100) ?? "" }),
  loaderDeps: ({ search }) => ({ q: search.q }),
  loader: ({ context, deps }) => context.queryClient.ensureQueryData(pq.search(deps.q)),
  head: () => seoHead({ title: "Search", description: "Search courses and articles.", path: "/search", noindex: true }),
  errorComponent: RouteError,
  notFoundComponent: () => <RouteNotFound />,
  component: SearchPage,
});

function SearchPage() {
  const { q } = Route.useSearch();
  const navigate = useNavigate();
  const [term, setTerm] = useState(q);
  const { data } = useSuspenseQuery(pq.search(q));
  useEffect(() => { if (q.length >= 2) track("Search", { content_name: q.slice(0, 100) }); }, [q]);
  const none = q.length >= 2 && !data.courses.length && !data.posts.length;
  return (
    <PublicLayout>
      <div className="mx-auto max-w-6xl px-4 py-10">
        <h1 className="text-3xl font-bold">Search</h1>
        <form className="mt-6 flex max-w-xl gap-2" onSubmit={(e) => { e.preventDefault(); navigate({ to: "/search", search: { q: term.trim() } }); }}>
          <Input value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Search courses and articles" aria-label="Search" />
          <Button type="submit"><Search className="mr-1 h-4 w-4" />Search</Button>
        </form>
        {none && <div className="mt-8"><EmptyState text={`No results for "${q}".`} /></div>}
        {data.courses.length > 0 && (
          <section className="mt-10"><h2 className="text-xl font-semibold">Courses</h2>
            <div className="mt-4 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{data.courses.map((c) => <CourseCard key={c.id} c={c} />)}</div>
          </section>
        )}
        {data.posts.length > 0 && (
          <section className="mt-10"><h2 className="text-xl font-semibold">Articles</h2>
            <div className="mt-4 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{data.posts.map((p) => <PostCard key={p.id} p={p} />)}</div>
          </section>
        )}
      </div>
    </PublicLayout>
  );
}
