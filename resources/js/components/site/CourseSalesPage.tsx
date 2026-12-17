import { useEffect, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Check, ChevronDown, Gift, ShieldCheck, Timer, User } from "lucide-react";
import { PublicLayout } from "@/components/site/PublicLayout";
import { CoursePreview } from "@/components/site/CoursePreview";
import { CourseOutline } from "@/components/site/CourseOutline";
import { CourseReviews } from "@/components/site/CourseReviews";
import { EnrollBox } from "@/components/site/EnrollBox";
import { WishlistButton } from "@/components/student/WishlistButton";
import { discountPct, Price } from "@/components/site/cards";
import { Button } from "@/components/ui/button";
import { formatBdt } from "@/lib/format";
import { track } from "@/components/site/Tracking";
import { ICONS, type PageDesign, type PageItem, type PageSection } from "@/lib/course-page";

const bn = (n: number) => String(n).padStart(2, "0").replace(/\d/g, (d) => "০১২৩৪৫৬৭৮৯"[Number(d)]!);
const icon = (name: string) => ICONS[name as keyof typeof ICONS] ?? ICONS.check;

function Countdown({ until }: { until?: string | null }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    if (!until) return;
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [until]);
  if (!until || now == null) return null;
  const left = Math.floor((new Date(until).getTime() - now) / 1000);
  if (!(left > 0)) return null;
  const parts = [[Math.floor(left / 86400), "দিন"], [Math.floor(left / 3600) % 24, "ঘণ্টা"], [Math.floor(left / 60) % 60, "মিনিট"], [left % 60, "সেকেন্ড"]] as const;
  return (
    <div className="rounded-2xl border border-primary/30 bg-primary/10 p-3" role="timer">
      <p className="flex items-center justify-center gap-1.5 text-xs font-semibold text-primary"><Timer className="h-4 w-4" />অফার শেষ হতে বাকি</p>
      <div className="mt-2 grid grid-cols-4 gap-2 text-center">
        {parts.map(([v, l]) => <div key={l} className="rounded-xl bg-background/70 py-1.5"><span className="block text-xl font-bold tabular-nums text-foreground">{bn(v)}</span><span className="block text-[10px] text-muted-foreground">{l}</span></div>)}
      </div>
    </div>
  );
}

function Heading({ s }: { s: PageSection }) {
  if (s.type === "offer" || s.type === "guarantee") return null;
  return (
    <div className="mb-5">
      {s.title && <h2 className="text-2xl font-bold leading-snug sm:text-[28px]">{s.title}</h2>}
      {s.subtitle && s.type !== "mentor" && <p className="mt-2 whitespace-pre-line text-muted-foreground">{s.subtitle}</p>}
    </div>
  );
}

function Faq({ items, numbered }: { items: PageItem[]; numbered?: boolean }) {
  return (
    <div className="space-y-2.5">
      {items.map((x, i) => (
        <details key={i} className="group rounded-2xl border border-border bg-card open:border-primary/40" open={i === 0}>
          <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 py-3 font-semibold [&::-webkit-details-marker]:hidden">
            {numbered && <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gradient-cta text-sm text-primary-foreground">{bn(i + 1)}</span>}
            <span className="min-w-0 flex-1">{x.title}</span>
            <ChevronDown className="h-5 w-5 shrink-0 text-primary transition-transform group-open:rotate-180" />
          </summary>
          {x.text && <p className={`whitespace-pre-line pb-4 pr-4 text-sm leading-relaxed text-muted-foreground ${numbered ? "pl-16" : "pl-4"}`}>{x.text}</p>}
        </details>
      ))}
    </div>
  );
}

function Body({ s, c, slug, buy }: { s: PageSection; c: any; slug: string; buy: ReactNode }) {
  const note = s.text && <p className="mt-5 whitespace-pre-line rounded-2xl border border-primary/30 bg-primary/10 p-4 text-sm font-medium leading-relaxed">{s.text}</p>;
  switch (s.type) {
    case "cards":
      return <>
        <ul className="grid gap-3 sm:grid-cols-2">
          {s.items.map((x, i) => { const I = icon(x.icon); return (
            <li key={i} className="rounded-2xl border border-border bg-card p-4 transition-colors hover:border-primary/50">
              <span className="grid h-11 w-11 place-items-center rounded-xl bg-primary/15 text-primary"><I className="h-5 w-5" strokeWidth={1.7} /></span>
              <p className="mt-3 font-semibold leading-snug">{x.title}</p>
              {x.text && <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-muted-foreground">{x.text}</p>}
            </li>); })}
        </ul>{note}
      </>;
    case "steps":
      return <>
        <ol className="relative space-y-3">
          {s.items.map((x, i) => (
            <li key={i} className="flex items-center gap-4 rounded-2xl border border-border bg-card p-3.5">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-gradient-cta text-lg font-bold text-primary-foreground shadow-glow">{bn(i + 1).replace(/^০/, "")}</span>
              <span className="min-w-0"><span className="block font-semibold">{x.title}</span>{x.text && <span className="mt-0.5 block text-sm text-muted-foreground">{x.text}</span>}</span>
            </li>
          ))}
        </ol>{note}
      </>;
    case "checklist":
      return <>
        <ul className="space-y-3 rounded-2xl border border-border bg-card p-5">
          {s.items.map((x, i) => <li key={i} className="flex gap-3 text-[15px] leading-relaxed"><span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-primary/15 text-primary"><Check className="h-4 w-4" /></span>{x.title}</li>)}
        </ul>{note}
      </>;
    case "pains":
      return <>
        <ul className="divide-y divide-border overflow-hidden rounded-3xl border border-border bg-card">
          {s.items.map((x, i) => { const I = icon(x.icon); return (
            <li key={i} className="flex gap-4 p-4 sm:px-5">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-destructive/10 text-destructive"><I className="h-5 w-5" strokeWidth={1.7} /></span>
              <span className="min-w-0"><span className="block font-semibold leading-snug">{x.title}</span>{x.text && <span className="mt-1 block text-sm leading-relaxed text-muted-foreground">{x.text}</span>}</span>
            </li>); })}
        </ul>
        {s.text && <p className="mt-4 whitespace-pre-line rounded-2xl bg-gradient-cta p-5 font-semibold leading-relaxed text-primary-foreground shadow-glow">{s.text}</p>}
      </>;
    case "outcomes":
      return <>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {s.items.map((x, i) => { const I = icon(x.icon); return (
            <li key={i} className="relative overflow-hidden rounded-3xl border border-border bg-gradient-to-b from-primary/10 to-card p-4 sm:p-5">
              <I aria-hidden className="pointer-events-none absolute -right-4 -top-4 h-24 w-24 text-primary/[0.07]" strokeWidth={1.2} />
              <span className="grid h-12 w-12 place-items-center rounded-2xl bg-gradient-cta text-primary-foreground shadow-glow"><I className="h-6 w-6" strokeWidth={1.7} /></span>
              <p className="mt-4 font-bold leading-snug">{x.title}</p>
              {x.text && <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">{x.text}</p>}
            </li>); })}
        </ul>{note}
      </>;
    case "method":
      return (
        <div className="dark relative overflow-hidden rounded-3xl border border-primary/30 bg-stage p-6 text-foreground sm:p-8">
          <div className="pointer-events-none absolute inset-0 bg-glow opacity-70" />
          <ol className="relative grid gap-7 sm:grid-cols-3 sm:gap-4">
            {s.items.map((x, i) => { const I = icon(x.icon); return (
              <li key={i} className="relative flex gap-4 sm:flex-col sm:items-center sm:gap-3 sm:text-center">
                {i < s.items.length - 1 && <span aria-hidden className="absolute left-7 top-14 h-7 border-l border-dashed border-primary/50 sm:left-[calc(50%+2.5rem)] sm:top-7 sm:h-0 sm:w-[calc(100%-4rem)] sm:border-l-0 sm:border-t" />}
                <span className="relative grid h-14 w-14 shrink-0 place-items-center rounded-full border border-primary/50 bg-primary/15 text-primary"><I className="h-6 w-6" strokeWidth={1.7} /><span className="absolute -right-1 -top-1 grid h-6 w-6 place-items-center rounded-full bg-primary text-xs font-bold text-primary-foreground">{bn(i + 1).replace(/^০/, "")}</span></span>
                <span className="min-w-0"><span className="block text-lg font-bold">{x.title}</span>{x.text && <span className="mt-1 block text-sm leading-relaxed text-muted-foreground">{x.text}</span>}</span>
              </li>); })}
          </ol>
        </div>
      );
    case "guarantee":
      return (
        <div className="relative overflow-hidden rounded-3xl border-2 border-primary/50 bg-gradient-to-br from-primary/15 via-card to-card p-6 text-center sm:p-9">
          <span className="mx-auto grid h-20 w-20 place-items-center rounded-full bg-gradient-cta text-primary-foreground shadow-glow ring-8 ring-primary/15"><ShieldCheck className="h-10 w-10" strokeWidth={1.6} /></span>
          {s.title && <h2 className="mt-6 text-2xl font-bold leading-snug sm:text-3xl">{s.title}</h2>}
          {s.subtitle && <p className="mx-auto mt-3 max-w-lg whitespace-pre-line leading-relaxed text-muted-foreground">{s.subtitle}</p>}
          {s.items.length > 0 && (
            <div className="mx-auto mt-6 max-w-lg rounded-2xl border border-border bg-background/60 p-4 text-left">
              <p className="text-xs font-semibold text-primary">শর্তগুলো</p>
              <ul className="mt-2.5 space-y-2 text-[13px] leading-relaxed text-muted-foreground">{s.items.map((x, i) => <li key={i} className="flex gap-2.5"><Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" />{x.title}</li>)}</ul>
            </div>
          )}
        </div>
      );
    case "modules": return <Faq items={s.items} numbered />;
    case "faq": return <Faq items={s.items} />;
    case "curriculum": return <CourseOutline outline={c.outline} slug={slug} />;
    case "mentor": {
      const m = c.mentors[0];
      const name = s.subtitle || m?.name, photo = s.image || m?.photo_url;
      return (
        <div className="flex flex-col items-center gap-5 rounded-3xl border border-border bg-card p-6 text-center sm:flex-row sm:text-left">
          {photo ? <img src={photo} alt={name ?? ""} loading="lazy" className="h-32 w-32 shrink-0 rounded-full object-cover ring-4 ring-primary/30" />
            : <span className="grid h-32 w-32 shrink-0 place-items-center rounded-full bg-primary/15 text-primary ring-4 ring-primary/30"><User className="h-12 w-12" /></span>}
          <div className="min-w-0">
            {name && <p className="text-xl font-bold">{name}</p>}
            {s.text && <p className="mt-2 whitespace-pre-line leading-relaxed text-muted-foreground">{s.text}</p>}
          </div>
        </div>
      );
    }
    case "text":
      return (
        <div className="rounded-3xl border border-border bg-card p-6">
          {s.image && <img src={s.image} alt="" loading="lazy" className="mb-5 w-full rounded-2xl" />}
          {s.text && <p className="whitespace-pre-line leading-relaxed text-muted-foreground">{s.text}</p>}
        </div>
      );
    case "offer": {
      const pct = discountPct(c.price, c.sale_price);
      return (
        <div className="rounded-[28px] bg-gradient-to-br from-primary via-primary/25 to-primary p-px shadow-glow">
          <div className="dark relative overflow-hidden rounded-[27px] bg-stage text-foreground">
            <div className="pointer-events-none absolute inset-0 bg-glow" />
            <div className="relative px-5 py-9 text-center sm:px-10 sm:py-11">
              {pct > 0 && <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/50 bg-primary/15 px-4 py-1.5 text-xs font-bold text-primary"><Gift className="h-4 w-4" />{bn(pct)}% ছাড়</span>}
              {s.title && <h2 className="mt-4 text-2xl font-bold leading-snug sm:text-[32px]">{s.title}</h2>}
              {s.subtitle && <p className="mx-auto mt-3 max-w-md whitespace-pre-line leading-relaxed text-muted-foreground">{s.subtitle}</p>}
              <div className="mx-auto mt-7 max-w-md rounded-3xl border border-primary/30 bg-background/60 p-5 sm:p-6">
                {pct > 0 && <p className="text-sm text-muted-foreground">নিয়মিত মূল্য <s>{formatBdt(Number(c.price))}</s></p>}
                <p className="mt-1 bg-gradient-cta bg-clip-text text-6xl font-extrabold leading-tight text-transparent sm:text-7xl">{formatBdt(Number(c.sale_price ?? c.price))}</p>
                {pct > 0 && <p className="mx-auto mt-2 w-fit rounded-full bg-primary/15 px-3 py-1 text-xs font-semibold text-primary">আপনার বাঁচছে {formatBdt(Number(c.price) - Number(c.sale_price))}</p>}
                {s.items.length > 0 && <ul className="mt-6 space-y-3 border-t border-border pt-5 text-left text-sm">{s.items.map((x, i) => <li key={i} className="flex items-center gap-3"><span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-primary/20 text-primary"><Check className="h-3.5 w-3.5" strokeWidth={3} /></span>{x.title}</li>)}</ul>}
                <div className="mt-6">{buy}</div>
                {s.text && <p className="mt-3 flex items-center justify-center gap-1.5 text-xs text-muted-foreground"><ShieldCheck className="h-4 w-4 shrink-0 text-primary" />{s.text}</p>}
              </div>
            </div>
          </div>
        </div>
      );
    }
  }
}

/** Course details page built from the sections an admin arranged in Course → Page Design. */
export function CourseSalesPage({ c, design }: { c: any; design: PageDesign }) {
  const slug: string = c.slug;
  const pct = discountPct(c.price, c.sale_price);
  const free = Number(c.price) === 0;
  const h = design.hero;
  const cta = free ? "Enroll free" : h.cta || "Enroll now";
  const addToCart = () => track("AddToCart", { content_ids: [c.id], content_name: c.title, content_type: "product", value: Number(c.sale_price ?? c.price), currency: "BDT" });
  const button = (cls: string, label = cta) => <Button asChild size="lg" className={`h-12 rounded-full text-base font-semibold shadow-glow ${cls}`}><Link to="/checkout/$slug" params={{ slug }} onClick={addToCart}>{label}</Link></Button>;
  const buy = button("w-full !h-14 text-lg");

  return (
    <PublicLayout>
      <div className="relative">
        <div className="dark pointer-events-none absolute inset-x-0 top-0 h-[430px] bg-stage"><div className="absolute inset-0 bg-glow opacity-80" /></div>
        <div className="relative mx-auto grid max-w-6xl gap-x-10 gap-y-6 px-4 pt-8 lg:grid-cols-[minmax(0,1fr)_360px] lg:grid-rows-[auto_1fr] lg:pt-12">
          <header className="dark min-w-0 text-foreground lg:col-start-1">
            <div className="flex flex-wrap gap-2">
              {c.offer_label && <span className="rounded-full bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground">{c.offer_label}</span>}
              {pct > 0 && <span className="rounded-full border border-primary/50 px-3 py-1 text-xs font-semibold text-primary">{pct}% OFF</span>}
            </div>
            <h1 className="mt-4 text-[28px] font-bold leading-tight sm:text-4xl lg:text-[42px]">{h.headline || c.title}</h1>
            {(h.subheadline || c.subtitle) && <p className="mt-4 whitespace-pre-line text-base leading-relaxed text-muted-foreground sm:text-lg">{h.subheadline || c.subtitle}</p>}
            <div className="mt-6 overflow-hidden rounded-2xl border border-primary/30 shadow-glow"><CoursePreview title={c.title} cover={c.cover_url} video={c.preview_video_url} /></div>
            {h.stats.length > 0 && (
              <ul className="mt-4 grid grid-cols-3 gap-2 rounded-2xl border border-border bg-card p-3 text-center sm:gap-3 sm:p-4">
                {h.stats.map((x, i) => { const I = icon(x.icon); return (
                  <li key={i} className="min-w-0 py-1"><I className="mx-auto h-5 w-5 text-primary" strokeWidth={1.7} /><span className="mt-1.5 block text-sm font-bold leading-tight sm:text-base">{x.title}</span>{x.text && <span className="mt-0.5 block text-[11px] leading-tight text-muted-foreground sm:text-xs">{x.text}</span>}</li>); })}
              </ul>
            )}
          </header>

          <aside id="enroll" className="scroll-mt-24 lg:col-start-2 lg:row-span-2 lg:row-start-1">
            <div className="space-y-4 rounded-3xl border border-border bg-card p-6 shadow-glow lg:sticky lg:top-24">
              <div>
                <div className="flex items-center justify-between gap-2"><span className="text-sm text-muted-foreground">Course fee</span>{pct > 0 && <span className="rounded-full bg-primary/15 px-3 py-1 text-xs font-bold text-primary">{pct}% ছাড়</span>}</div>
                <div className="mt-2"><Price price={c.price} sale={c.sale_price} size="lg" /></div>
                {pct > 0 && <p className="mt-2 text-sm font-medium text-primary">আপনি সাশ্রয় করছেন {formatBdt(Number(c.price) - Number(c.sale_price))}</p>}
              </div>
              <Countdown until={c.offer_ends_at} />
              <EnrollBox course={c} />
              <WishlistButton courseId={c.id} />
              {h.includes.length > 0 && (
                <div className="rounded-2xl bg-muted/50 p-4">
                  <p className="text-sm font-semibold">এই course-এ যা পাচ্ছেন</p>
                  <ul className="mt-3 space-y-2.5 text-sm">{h.includes.map((x, i) => { const I = icon(x.icon); return <li key={i} className="flex gap-2.5 text-muted-foreground"><I className="mt-0.5 h-4 w-4 shrink-0 text-primary" />{x.title}</li>; })}</ul>
                </div>
              )}
              <p className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground"><ShieldCheck className="h-3.5 w-3.5 text-primary" />bKash, Nagad সহ নিরাপদ payment</p>
            </div>
          </aside>

          <div className="min-w-0 space-y-14 pb-28 pt-6 lg:col-start-1 lg:pb-16">
            {design.sections.filter((s) => s.enabled).map((s) => (
              <section key={s.id} className="scroll-mt-28">
                <Heading s={s} />
                <Body s={s} c={c} slug={slug} buy={buy} />
              </section>
            ))}
            <CourseReviews courseId={c.id} />
          </div>
        </div>
      </div>

      <div data-mobile-enroll-bar className="scroll-surface fixed inset-x-0 bottom-0 z-30 border-t border-border px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:hidden">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
          <div className="min-w-0"><Price price={c.price} sale={c.sale_price} /></div>
          {button("h-11 shrink-0 px-5 text-sm", free ? "Enroll free" : "এনরোল করুন")}
        </div>
      </div>
    </PublicLayout>
  );
}
