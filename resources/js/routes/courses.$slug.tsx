import { createFileRoute, Link } from "@tanstack/react-router";
import { usePageEngagement } from "@/hooks/use-page-engagement";
import { useEffect } from "react";
import { useSuspenseQuery, useQuery } from "@tanstack/react-query";
import {
  Award, BarChart3, CalendarClock, Check, CheckCircle2, ChevronRight, Clock, Infinity as InfinityIcon,
  MessagesSquare, MonitorPlay, ShieldCheck, Smartphone, Sparkles, User, Users,
} from "lucide-react";
import { PublicLayout } from "@/components/site/PublicLayout";
import { lazy, Suspense } from "react";
// Only the plain (non-designed) course page needs Markdown; keep its ~160 KB out of the designed page's first load.
const Markdown = lazy(() => import("@/components/site/Markdown").then((m) => ({ default: m.Markdown })));
import { discountPct, offerDaysLeft, Price } from "@/components/site/cards";
import { RouteError, RouteNotFound } from "@/components/site/RouteStates";
import { EnrollBox } from "@/components/site/EnrollBox";
import { EnrollClosed } from "@/components/site/EnrollClosed";
import { CourseReviews } from "@/components/site/CourseReviews";
import { cq2 } from "@/lib/commerce.functions";
import { WishlistButton } from "@/components/student/WishlistButton";
import { Button } from "@/components/ui/button";
import { CourseOutline } from "@/components/site/CourseOutline";
import { CoursePreview } from "@/components/site/CoursePreview";
import { pq } from "@/lib/public.functions";
import { payq } from "@/lib/payments.functions";
import { formatBdt } from "@/lib/format";
import { redirectOrNotFound, seoHead } from "@/lib/seo";
import { track } from "@/components/site/Tracking";
import { CourseSalesPage } from "@/components/site/CourseSalesPage";
import type { PageDesign } from "@/lib/course-page";

export const Route = createFileRoute("/courses/$slug")({
  loader: async ({ context, params }) => {
    // Warm gateway availability while the visitor reads the course page, so the
    // checkout's payment methods are already cached when they click Enroll.
    context.queryClient.prefetchQuery(payq.gateways());
    const c = await context.queryClient.ensureQueryData(pq.course(params.slug));
    if (!c) return redirectOrNotFound(`/courses/${params.slug}`);
    return c;
  },
  head: ({ loaderData: c, params }) => {
    if (!c) return { meta: [{ title: "Course unavailable" }, { name: "robots", content: "noindex" }] };
    const h = seoHead({ title: c.seo_title || c.title, description: c.seo_description || c.subtitle || c.title, path: `/courses/${params.slug}`, type: "product", image: c.cover_url });
    return {
      ...h,
      scripts: [{
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org", "@type": "Course", name: c.title, description: c.subtitle || c.title,
          provider: { "@type": "Organization", name: "Hatmee IT Academy" },
          offers: { "@type": "Offer", price: c.sale_price ?? c.price, priceCurrency: "BDT", category: Number(c.price) === 0 ? "Free" : "Paid" },
        }),
      }],
    };
  },
  errorComponent: RouteError,
  notFoundComponent: () => <RouteNotFound what="course" />,
  component: CoursePage,
});

const lines = (t?: string | null) => (t ?? "").split("\n").map((x) => x.trim()).filter(Boolean);

function CoursePage() {
  const { slug } = Route.useParams();
  const { data: c } = useSuspenseQuery(pq.course(slug));
  const reviews = useQuery({ ...cq2.reviews(c?.id ?? ""), enabled: !!c });
  const design = (c as { page_sections?: PageDesign | null } | null)?.page_sections;
  // Course detail view → ViewContent; every Enroll click → AddToCart (deduped per course per mount).
  // Hooks stay above every early return so the order never changes between renders.
  const plain = !!c && !design?.enabled;
  useEffect(() => {
    if (!c || !plain) return;
    track("ViewContent", { content_ids: [c.id], content_name: c.title, content_type: "product", value: Number(c.sale_price ?? c.price), currency: "BDT" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c?.id, plain]);
  usePageEngagement(plain ? c!.title : "", plain ? c!.id : "");
  if (c && design?.enabled) return <CourseSalesWithTracking c={c} design={design} />;
  if (!c) return null;
  const mentors = c.mentors as { name: string; slug: string; headline: string; photo_url: string | null }[];
  const outcomes = lines(c.outcomes), audience = lines(c.audience), reqs = lines(c.requirements);
  const pct = discountPct(c.price, c.sale_price);
  const days = offerDaysLeft(c.offer_ends_at);
  const lessons = c.outline.reduce((n: number, s: any) => n + s.lessons.length, 0);
  const free = Number(c.price) === 0;
  const access = c.access_days ? `${c.access_days} days access` : "Lifetime access";

  const addToCart = () => track("AddToCart", { content_ids: [c.id], content_name: c.title, content_type: "product", value: Number(c.sale_price ?? c.price), currency: "BDT" });

  const facts = [
    { icon: MonitorPlay, label: "Delivery", value: c.delivery },
    { icon: BarChart3, label: "Level", value: c.level === "all" ? "All levels" : c.level },
    { icon: Clock, label: "Duration", value: c.duration_text || "Self-paced" },
    { icon: InfinityIcon, label: "Access", value: c.access_days ? `${c.access_days} days` : "Lifetime" },
  ];
  const includes = [
    lessons ? { icon: MonitorPlay, t: `${lessons} lessons` } : null,
    { icon: InfinityIcon, t: access },
    { icon: Smartphone, t: "Mobile & computer-এ দেখা যাবে" },
    { icon: MessagesSquare, t: "Course discussion & mentor support" },
    { icon: Award, t: "Certificate of completion" },
  ].filter(Boolean) as { icon: typeof Award; t: string }[];
  const nav = [
    { id: "overview", label: "Overview" },
    { id: "curriculum", label: "Curriculum" },
    audience.length || reqs.length ? { id: "for-you", label: "Who it's for" } : null,
    mentors.length ? { id: "mentors", label: "Mentors" } : null,
    reviews.data?.count ? { id: "reviews", label: `Reviews (${reviews.data.count})` } : null,
  ].filter(Boolean) as { id: string; label: string }[];

  return (
    <PublicLayout>
      {/* Hero */}
      <section className="dark relative overflow-hidden bg-stage text-foreground">
        <div className="pointer-events-none absolute inset-0 bg-glow opacity-80" />
        <div className="relative mx-auto max-w-6xl px-4 pb-10 pt-8 md:pb-16 md:pt-10 lg:pr-[400px]">
          <nav className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground" aria-label="Breadcrumb">
            <Link to="/courses" className="hover:text-primary">Courses</Link>
            {c.category && <><ChevronRight className="h-3 w-3" /><Link to="/categories/$slug" params={{ slug: c.category.slug }} className="hover:text-primary">{c.category.name}</Link></>}
          </nav>
          <div className="mt-5 flex flex-wrap gap-2">
            {c.offer_label && <span className="inline-flex items-center gap-1 rounded-full bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground"><Sparkles className="h-3.5 w-3.5" />{c.offer_label}</span>}
            {pct > 0 && <span className="rounded-full border border-primary/50 px-3 py-1 text-xs font-semibold text-primary">{pct}% OFF</span>}
            {(c.tags ?? []).map((tag: string) => <span key={tag} className="rounded-full border border-border px-3 py-1 text-xs text-muted-foreground">{tag}</span>)}
          </div>
          <h1 className="mt-4 text-3xl font-bold leading-tight sm:text-4xl md:text-5xl">{c.title}</h1>
          {c.subtitle && <p className="mt-4 max-w-2xl text-lg text-muted-foreground">{c.subtitle}</p>}
          <div className="mt-6 grid max-w-2xl grid-cols-2 gap-3 sm:grid-cols-4">
            {facts.map((f) => (
              <div key={f.label} className="glass rounded-xl px-3 py-2.5">
                <f.icon className="h-4 w-4 text-primary" />
                <p className="mt-1.5 text-[11px] uppercase tracking-wider text-muted-foreground">{f.label}</p>
                <p className="text-sm font-semibold capitalize">{f.value}</p>
              </div>
            ))}
          </div>
          {mentors.length > 0 && (
            <div className="mt-6 flex items-center gap-3">
              <div className="flex -space-x-2">
                {mentors.slice(0, 3).map((m) => m.photo_url
                  ? <img key={m.slug} src={m.photo_url} alt="" className="h-9 w-9 rounded-full object-cover ring-2 ring-background" />
                  : <span key={m.slug} className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/20 text-primary ring-2 ring-background"><User className="h-4 w-4" /></span>)}
              </div>
              <p className="text-sm text-muted-foreground">Mentor: <span className="font-medium text-foreground">{mentors.map((m) => m.name).join(", ")}</span></p>
            </div>
          )}
        </div>
      </section>

      <div className="mx-auto grid max-w-6xl gap-10 px-4 lg:grid-cols-[1fr_360px]">
        {/* Buy card: on top for phones/tablets, floating sidebar on desktop */}
        <aside id="enroll" className="order-first -mt-4 scroll-mt-24 lg:order-last lg:-mt-[420px]">
          <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-glow lg:sticky lg:top-24">
            <CoursePreview title={c.title} cover={c.cover_url} video={c.preview_video_url} />
            <div className="space-y-4 p-6">
              <div>
                <Price price={c.price} sale={c.sale_price} size="lg" />
                {pct > 0 && <p className="mt-1 text-sm font-medium text-primary">You save {formatBdt(Number(c.price) - Number(c.sale_price))} ({pct}% off)</p>}
              </div>
              {days != null && (
                <p className="flex items-center gap-2 rounded-lg bg-primary/10 px-3 py-2 text-sm font-medium text-primary">
                  <CalendarClock className="h-4 w-4" />Offer ends in {days} {days === 1 ? "day" : "days"}
                </p>
              )}
              <EnrollBox course={c} />
              <WishlistButton courseId={(c as any).id} />
              <p className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground"><ShieldCheck className="h-3.5 w-3.5 text-primary" />Secure payment · Instant access</p>
              <div className="border-t border-border pt-4">
                <p className="text-sm font-semibold">This course includes</p>
                <ul className="mt-3 space-y-2.5 text-sm">
                  {includes.map((x) => <li key={x.t} className="flex items-center gap-2.5 text-muted-foreground"><x.icon className="h-4 w-4 shrink-0 text-primary" />{x.t}</li>)}
                </ul>
              </div>
            </div>
          </div>
        </aside>

        <div className="min-w-0 pb-24 lg:pb-16">
          <div className="scroll-surface sticky top-[88px] z-10 -mx-4 mt-2 flex gap-1 overflow-x-auto border-b border-border px-4 lg:mt-8">
            {nav.map((n) => <a key={n.id} href={`#${n.id}`} className="shrink-0 border-b-2 border-transparent px-3 py-3 text-sm font-medium text-muted-foreground hover:border-primary hover:text-foreground">{n.label}</a>)}
          </div>

          <section id="overview" className="scroll-mt-32 pt-8">
            {outcomes.length > 0 && (
              <div className="rounded-2xl border border-primary/30 bg-primary/5 p-6">
                <h2 className="text-xl font-bold">What you'll learn</h2>
                <ul className="mt-4 grid gap-3 sm:grid-cols-2">
                  {outcomes.map((o) => <li key={o} className="flex gap-2.5 text-sm"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />{o}</li>)}
                </ul>
              </div>
            )}
            <h2 className="mt-10 text-2xl font-bold">About this course</h2>
            <div className="mt-4">{c.description ? <Suspense fallback={<div className="h-24" />}><Markdown>{c.description}</Markdown></Suspense> : <p className="text-muted-foreground">Details coming soon.</p>}</div>
          </section>

          <section id="curriculum" className="scroll-mt-32 pt-12">
            <h2 className="text-2xl font-bold">Curriculum</h2>
            <div className="mt-2"><CourseOutline outline={c.outline} slug={slug} /></div>
          </section>

          {(audience.length > 0 || reqs.length > 0) && (
            <section id="for-you" className="grid scroll-mt-32 gap-6 pt-12 md:grid-cols-2">
              {audience.length > 0 && (
                <div className="rounded-2xl border border-border bg-card p-6">
                  <h2 className="flex items-center gap-2 text-lg font-bold"><Users className="h-5 w-5 text-primary" />Who this course is for</h2>
                  <ul className="mt-4 space-y-2.5 text-sm">{audience.map((a) => <li key={a} className="flex gap-2.5"><Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" />{a}</li>)}</ul>
                </div>
              )}
              {reqs.length > 0 && (
                <div className="rounded-2xl border border-border bg-card p-6">
                  <h2 className="flex items-center gap-2 text-lg font-bold"><ShieldCheck className="h-5 w-5 text-primary" />Requirements</h2>
                  <ul className="mt-4 space-y-2.5 text-sm">{reqs.map((a) => <li key={a} className="flex gap-2.5"><Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" />{a}</li>)}</ul>
                </div>
              )}
            </section>
          )}

          {mentors.length > 0 && (
            <section id="mentors" className="scroll-mt-32 pt-12">
              <h2 className="text-2xl font-bold">Your mentors</h2>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                {mentors.map((m) => (
                  <Link key={m.slug} to="/mentors/$slug" params={{ slug: m.slug }} className="flex items-center gap-4 rounded-2xl border border-border bg-card p-4 transition-colors hover:border-primary">
                    {m.photo_url ? <img src={m.photo_url} alt={m.name} loading="lazy" className="h-14 w-14 rounded-full object-cover" /> : <div className="flex h-14 w-14 items-center justify-center rounded-full bg-primary/10 text-primary"><User className="h-6 w-6" /></div>}
                    <div className="min-w-0"><p className="font-semibold">{m.name}</p><p className="text-sm text-muted-foreground">{m.headline}</p></div>
                  </Link>
                ))}
              </div>
            </section>
          )}

          <CourseReviews courseId={c.id} />

          <section className="dark relative mt-14 overflow-hidden rounded-3xl bg-background p-8 text-foreground sm:p-10">
            <div className="pointer-events-none absolute inset-0 bg-glow" />
            <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-2xl font-bold">আজই শুরু করুন আপনার growth journey</h2>
                <p className="mt-2 text-sm text-muted-foreground">{c.title}{c.offer_label ? ` · ${c.offer_label}` : ""}</p>
              </div>
              {(c as any).enrollment_closed ? <EnrollClosed compact note={(c as any).enrollment_closed_note} /> : <Button asChild size="lg" className="cta-pulse shrink-0 rounded-full px-6 shadow-glow"><Link to="/checkout/$slug" params={{ slug }} onClick={addToCart}>{free ? "ফ্রি এনরোল করুন" : "এখনই এনরোল করুন"}</Link></Button>}
            </div>
          </section>
        </div>
      </div>

      {/* Mobile sticky enroll bar */}
      <div data-mobile-enroll-bar className="scroll-surface fixed inset-x-0 bottom-0 z-30 border-t border-border px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:hidden">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
          <div className="min-w-0"><Price price={c.price} sale={c.sale_price} />{days != null && <p className="text-xs text-primary">Ends in {days}d</p>}</div>
          {(c as any).enrollment_closed ? <EnrollClosed compact note={(c as any).enrollment_closed_note} /> : <Button asChild className="cta-pulse shrink-0 rounded-full px-5"><Link to="/checkout/$slug" params={{ slug }} onClick={addToCart}>{free ? "ফ্রি এনরোল করুন" : "এখনই এনরোল করুন"}</Link></Button>}
        </div>
      </div>
    </PublicLayout>
  );
}

function CourseSalesWithTracking({ c, design }: { c: any; design: PageDesign }) {
  useEffect(() => {
    track("ViewContent", { content_ids: [c.id], content_name: c.title, content_type: "product", value: Number(c.sale_price ?? c.price), currency: "BDT" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c.id]);
  usePageEngagement(c.title, c.id);
  return <CourseSalesPage c={c} design={design} />;
}
