import { useEffect, useMemo, useState } from "react";
import { trackCustom } from "@/components/site/Tracking";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { SlidersHorizontal } from "lucide-react";
import { PublicLayout } from "@/components/site/PublicLayout";
import { CourseCard, discountPct, EmptyState } from "@/components/site/cards";
import { RouteError, RouteNotFound } from "@/components/site/RouteStates";
import { pq } from "@/lib/public.functions";
import { seoHead } from "@/lib/seo";

export const Route = createFileRoute("/courses/")({
  loader: ({ context }) =>
    Promise.all([context.queryClient.ensureQueryData(pq.courses()), context.queryClient.ensureQueryData(pq.categories())]),
  head: () => seoHead({ title: "All courses", description: "Browse practical business-growth courses from Hatmee IT Academy — e-commerce, marketing, design and more.", path: "/courses" }),
  errorComponent: RouteError,
  notFoundComponent: () => <RouteNotFound />,
  component: CoursesPage,
});

export function CategoryChips({ active }: { active?: string }) {
  const { data: cats } = useSuspenseQuery(pq.categories());
  if (!cats.length) return null;
  const base = "rounded-full border px-4 py-1.5 text-sm";
  return (
    <div className="flex flex-wrap gap-2">
      <Link to="/courses" className={`${base} ${!active ? "border-primary bg-primary text-primary-foreground" : "border-border hover:border-primary"}`}>All</Link>
      {cats.map((c) => (
        <Link key={c.id} to="/categories/$slug" params={{ slug: c.slug }}
          className={`${base} ${active === c.slug ? "border-primary bg-primary text-primary-foreground" : "border-border hover:border-primary"}`}>
          {c.name}
        </Link>
      ))}
    </div>
  );
}

const SORTS = { new: "Newest", low: "Price: low to high", high: "Price: high to low", offer: "Best offers" } as const;
const eff = (c: { price: number; sale_price: number | null }) => Number(c.sale_price ?? c.price);

function CoursesPage() {
  const { data } = useSuspenseQuery(pq.courses());
  const { data: cats } = useSuspenseQuery(pq.categories());
  const [cat, setCat] = useState("");
  const [price, setPrice] = useState<"" | "free" | "paid">("");
  const [sort, setSort] = useState<keyof typeof SORTS>("new");

  useEffect(() => { trackCustom("ViewCourseList", { item_count: data.courses.length }); }, [data.courses.length]);

  const list = useMemo(() => {
    let r = data.courses.filter((c: any) =>
      (!cat || c.category?.slug === cat) &&
      (!price || (price === "free" ? Number(c.price) === 0 : Number(c.price) > 0)));
    if (sort === "low") r = [...r].sort((a, b) => eff(a) - eff(b));
    if (sort === "high") r = [...r].sort((a, b) => eff(b) - eff(a));
    if (sort === "offer") r = [...r].sort((a: any, b: any) => discountPct(b.price, b.sale_price) - discountPct(a.price, a.sale_price) || Number(!!b.offer_label) - Number(!!a.offer_label));
    return r;
  }, [data.courses, cat, price, sort]);

  const chip = (on: boolean) => `shrink-0 rounded-full border px-4 py-1.5 text-sm transition-colors ${on ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card hover:border-primary"}`;

  return (
    <PublicLayout>
      <h1 className="sr-only">All courses</h1>

      <div className="scroll-surface sticky top-[88px] z-20 border-b border-border">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-3 md:flex-row md:items-center md:justify-between">
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:px-0 md:pb-0">
            <button type="button" className={chip(!cat)} onClick={() => setCat("")}>All</button>
            {cats.map((c) => <button key={c.id} type="button" className={chip(cat === c.slug)} onClick={() => setCat(c.slug)}>{c.name}</button>)}
          </div>
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4 shrink-0 text-muted-foreground" />
            <select value={price} onChange={(e) => setPrice(e.target.value as any)} aria-label="Price" className="rounded-full border border-border bg-card px-3 py-1.5 text-sm">
              <option value="">Any price</option><option value="free">Free</option><option value="paid">Paid</option>
            </select>
            <select value={sort} onChange={(e) => setSort(e.target.value as any)} aria-label="Sort" className="min-w-0 rounded-full border border-border bg-card px-3 py-1.5 text-sm">
              {Object.entries(SORTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-6xl px-4 py-10">
        {list.length ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{list.map((c) => <CourseCard key={c.id} c={c} />)}</div>
        ) : (
          <EmptyState text={data.courses.length ? "No course matches this filter. Try another category." : "New courses are coming soon."} />
        )}
      </div>
    </PublicLayout>
  );
}
