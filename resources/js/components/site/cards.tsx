import { Link } from "@tanstack/react-router";
import { trackCustom } from "@/components/site/Tracking";
import { ArrowRight, BarChart3, BookOpen, CalendarClock, Clock, MonitorPlay, Sparkles, UserRound } from "lucide-react";
import { formatBdt, formatPublicationDate } from "@/lib/format";

export type CourseCardData = {
  id: string; title: string; slug: string; subtitle: string; cover_url: string | null;
  price: number; sale_price: number | null; delivery: string; duration_text: string;
  level?: string;
  category?: { name: string; slug: string } | null;
  access_days?: number | null;
  offer_label?: string | null;
  offer_ends_at?: string | null;
  enrollment_closed?: boolean;
  course_mentors?: { mentor: { name: string } | null }[];
};

/** Discount % when a lower sale price is set. */
export function discountPct(price: number, sale: number | null) {
  const p = Number(price), s = sale == null ? null : Number(sale);
  if (!p || s == null || s >= p) return 0;
  return Math.round(((p - s) / p) * 100);
}

/**
 * When an offer really ends. An admin who types just a date (stored as midnight UTC) means the end of
 * that day in Bangladesh (11:59 PM, UTC+6), not 6 AM of that morning.
 */
export function offerEndMs(endsAt?: string | null): number {
  if (!endsAt) return NaN;
  const t = Date.parse(endsAt);
  return t % 86_400_000 === 0 ? t + 18 * 3_600_000 - 1000 : t;
}

/** Whole days left on an offer, or null when there is no (future) end date. */
export function offerDaysLeft(endsAt?: string | null) {
  if (!endsAt) return null;
  const ms = offerEndMs(endsAt) - Date.now();
  if (Number.isNaN(ms) || ms <= 0) return null;
  return Math.ceil(ms / 86_400_000);
}

export function Price({ price, sale, size = "md" }: { price: number; sale: number | null; size?: "md" | "lg" }) {
  const big = size === "lg" ? "text-3xl" : "text-xl";
  if (Number(price) === 0) return <span className={`${big} font-bold text-primary`}>Free</span>;
  return sale != null && Number(sale) < Number(price) ? (
    <span className="flex flex-wrap items-baseline gap-2">
      <span className={`${big} font-bold text-primary`}>{formatBdt(sale)}</span>
      <span className="text-sm text-muted-foreground line-through">{formatBdt(price)}</span>
    </span>
  ) : (
    <span className={`${big} font-bold`}>{formatBdt(price)}</span>
  );
}

export function CourseCard({ c }: { c: CourseCardData }) {
  const pct = discountPct(c.price, c.sale_price);
  const days = offerDaysLeft(c.offer_ends_at);
  const free = Number(c.price) === 0;
  const mentors = (c.course_mentors ?? []).map((m) => m.mentor?.name).filter(Boolean).join(", ");
  return (
    <Link to="/courses/$slug" params={{ slug: c.slug }} onClick={() => trackCustom("SelectCourse", { content_id: c.id, content_name: c.title })}
      className="group relative flex flex-col overflow-hidden rounded-lg border border-border bg-card surface-glass shadow-surface transition-all duration-300 hover:-translate-y-1 hover:border-primary/60 hover:shadow-glow">
      <div className="relative aspect-[16/9] overflow-hidden bg-muted">
        {c.cover_url ? (
          <img src={c.cover_url} alt={c.title} loading="lazy" decoding="async" width={960} height={540} className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />
        ) : (
          <div className="flex h-full items-center justify-center text-primary"><BookOpen className="h-8 w-8" /></div>
        )}
        <div className="absolute inset-x-3 top-3 flex items-start justify-between gap-2">
          {c.enrollment_closed ? (
            <span className="inline-flex items-center rounded-full bg-foreground px-2.5 py-1 text-[11px] font-semibold text-background">ভর্তি বন্ধ</span>
          ) : c.offer_label ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-primary bg-gradient-cta px-2.5 py-1 text-[11px] font-semibold text-primary-foreground shadow-glow">
              <Sparkles className="h-3 w-3" />{c.offer_label}
            </span>
          ) : <span />}
          {pct > 0 && <span className="rounded-full bg-foreground px-2.5 py-1 text-[11px] font-bold text-background">-{pct}%</span>}
        </div>
        {c.category && (
          <span className="glass absolute bottom-3 left-3 rounded-full px-2.5 py-1 text-[11px] font-medium">{c.category.name}</span>
        )}
      </div>
      <div className="flex flex-1 flex-col p-5">
        <h3 className="text-lg font-bold leading-snug transition-colors group-hover:text-primary">{c.title}</h3>
        {c.subtitle && <p className="mt-1.5 line-clamp-2 text-sm text-muted-foreground">{c.subtitle}</p>}
        <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
          {c.duration_text && <li className="flex items-center gap-1"><Clock className="h-3.5 w-3.5 text-primary" />{c.duration_text}</li>}
          <li className="flex items-center gap-1 capitalize"><MonitorPlay className="h-3.5 w-3.5 text-primary" />{c.delivery}</li>
          {c.level && <li className="flex items-center gap-1 capitalize"><BarChart3 className="h-3.5 w-3.5 text-primary" />{c.level === "all" ? "All levels" : c.level}</li>}
        </ul>
        {mentors && <p className="mt-3 flex items-center gap-1.5 truncate text-xs text-muted-foreground"><UserRound className="h-3.5 w-3.5 shrink-0" />{mentors}</p>}
        <div className="mt-auto pt-5">
          {days != null && (
            <p className="mb-3 flex items-center gap-1.5 rounded-lg bg-primary/10 px-3 py-1.5 text-xs font-medium text-primary">
              <CalendarClock className="h-3.5 w-3.5" />Offer ends in {days} {days === 1 ? "day" : "days"}
            </p>
          )}
          <div className="flex items-end justify-between gap-3 border-t border-border pt-4">
            <div className="min-w-0">
              <Price price={c.price} sale={c.sale_price} />
              {pct > 0 && <p className="mt-0.5 text-xs font-medium text-primary">Save {formatBdt(Number(c.price) - Number(c.sale_price))}</p>}
            </div>
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-primary bg-gradient-cta px-3.5 py-2 text-xs font-semibold text-primary-foreground transition-transform group-hover:translate-x-0.5">
              {free ? "Enroll free" : "View course"}<ArrowRight className="h-3.5 w-3.5" />
            </span>
          </div>
        </div>
      </div>
    </Link>
  );
}

export type PostCardData = {
  id: string; title: string; slug: string; excerpt: string; cover_url: string | null;
  author_name: string; published_at: string | null; category?: { name: string; slug: string } | null;
};

export function PostCard({ p }: { p: PostCardData }) {
  return (
    <Link to="/blog/$slug" params={{ slug: p.slug }} className="group block overflow-hidden rounded-xl border border-border bg-card surface-glass transition-all duration-300 hover:-translate-y-1 hover:border-primary/40">
      {p.cover_url && <img src={p.cover_url} alt={p.title} loading="lazy" className="aspect-[16/9] w-full object-cover" />}
      <div className="p-5">
        {p.category && <p className="text-xs font-semibold uppercase tracking-wider text-primary">{p.category.name}</p>}
        <h3 className="mt-2 font-semibold group-hover:text-primary">{p.title}</h3>
        <p className="mt-2 line-clamp-3 text-sm text-muted-foreground">{p.excerpt}</p>
        <p className="mt-3 text-xs text-muted-foreground">
          {p.author_name}{p.author_name && p.published_at ? " · " : ""}{p.published_at ? formatPublicationDate(p.published_at) : ""}
        </p>
      </div>
    </Link>
  );
}

export function PageHero({ eyebrow, title, text }: { eyebrow?: string; title: string; text?: string }) {
  return (
    <section className="border-b border-border bg-stage">
      <div className="mx-auto max-w-6xl px-4 py-12 md:py-16">
        {eyebrow && <p className="text-sm font-semibold uppercase tracking-widest text-primary">{eyebrow}</p>}
        <h1 className="mt-2 text-3xl font-bold md:text-5xl">{title}</h1>
        {text && <p className="mt-4 max-w-2xl text-muted-foreground">{text}</p>}
      </div>
    </section>
  );
}

export function EmptyState({ text }: { text: string }) {
  return <div className="rounded-xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground">{text}</div>;
}
