import { Link } from "@tanstack/react-router";
import { ArrowRight, CalendarDays, ChevronRight, FileText, ShieldCheck } from "lucide-react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { Button } from "@/components/ui/button";
import { siteSettingsQuery } from "@/lib/site.functions";
import { policyOutline } from "@/lib/policy-outline";
import { Markdown } from "./Markdown";

function displayDate(value: string) {
  const date = new Date(value.length === 10 ? `${value}T00:00:00Z` : value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

export function PolicyPage({ slug, title, body, description, updatedAt, effectiveDate }: {
  slug: "privacy" | "terms" | "refund-policy"; title: string; body: string; description?: string | null; updatedAt: string; effectiveDate?: string | null;
}) {
  const { data: settings } = useSuspenseQuery(siteSettingsQuery());
  const sections = useMemo(() => policyOutline(body), [body]);
  return <>
    <section className="relative overflow-hidden border-b border-border bg-stage">
      {settings?.logo_url && <img src={settings.logo_url} alt="" aria-hidden="true" className="pointer-events-none absolute right-0 top-8 h-52 max-w-[70%] object-contain opacity-[0.04] sm:right-10 sm:h-64" />}
      <div className="relative mx-auto max-w-6xl px-5 py-12 sm:px-6 sm:py-16">
        <p className="flex items-center gap-2 text-xs font-semibold text-primary"><ShieldCheck className="h-4 w-4" />{settings?.site_name || "Hatmee IT Academy"}</p>
        <h1 className="mt-5 max-w-4xl break-words text-4xl font-extrabold leading-tight sm:text-5xl">{title}</h1>
        {description && <p className="mt-5 max-w-2xl whitespace-pre-line break-words text-lg leading-relaxed text-muted-foreground">{description}</p>}
        <dl className="mt-8 flex flex-wrap gap-x-9 gap-y-4 border-t border-border pt-5 text-sm">
          <div><dt className="mb-1 flex items-center gap-2 text-xs text-muted-foreground"><CalendarDays className="h-3.5 w-3.5" />Last updated</dt><dd className="font-medium"><time dateTime={updatedAt}>{displayDate(updatedAt)}</time></dd></div>
          <div><dt className="mb-1 text-xs text-muted-foreground">Effective date</dt><dd className="font-medium">{effectiveDate ? <time dateTime={effectiveDate}>{displayDate(effectiveDate)}</time> : "Not set"}</dd></div>
        </dl>
      </div>
    </section>
    <section className="bg-section">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-10 sm:px-6 lg:grid-cols-[260px_minmax(0,1fr)] lg:gap-16 lg:py-14">
        <aside className="min-w-0">
          <div className="lg:sticky lg:top-28">
            {sections.length > 0 && <nav aria-label="On this page">
              <p className="mb-4 flex items-center gap-2 text-xs font-semibold uppercase text-muted-foreground"><FileText className="h-4 w-4 text-primary" />On this page</p>
              <ol className="border-l border-primary/30">
                {sections.map((section, index) => <li key={section.id}><Button asChild variant="ghost" className="h-auto min-h-11 w-full justify-start rounded-none px-3 py-2 text-left font-medium whitespace-normal"><a href={`#${section.id}`}><span className="shrink-0 text-xs text-primary">{String(index + 1).padStart(2, "0")}</span><span className="min-w-0 break-words text-sm">{section.title}</span></a></Button></li>)}
              </ol>
            </nav>}
            <nav aria-label="Policies" className="mt-7 border-t border-border pt-5">
              {[{ slug: "privacy", title: "Privacy Policy" }, { slug: "terms", title: "Terms & Conditions" }, { slug: "refund-policy", title: "Refund Policy" }, { slug: "cookies", title: "Cookie Policy" }].map((page) => <Button key={page.slug} asChild variant="ghost" className={`w-full justify-between whitespace-normal text-left ${page.slug === slug ? "text-primary" : "text-muted-foreground"}`}><Link to="/$slug" params={{ slug: page.slug }} aria-current={page.slug === slug ? "page" : undefined}>{page.title}<ChevronRight /></Link></Button>)}
            </nav>
          </div>
        </aside>
        <article aria-label={title} className="min-w-0 [&_.md-content>h2:first-child]:mt-0 [&_.md-content_h2]:border-b [&_.md-content_h2]:border-border [&_.md-content_h2]:pb-4 [&_.md-content_h2]:text-xl [&_.md-content_p]:text-muted-foreground [&_.md-content_li]:text-muted-foreground [&_.md-content_table]:block [&_.md-content_table]:overflow-x-auto">
          <Markdown sectionIds={sections.map((s) => s.id)}>{body}</Markdown>
          <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-border pt-6">
            <Button asChild variant="outline"><Link to="/contact">Contact the Academy<ArrowRight /></Link></Button>
            <Button asChild variant="link"><Link to="/$slug" params={{ slug: "cookies" }}>Cookie Policy<ChevronRight /></Link></Button>
          </div>
        </article>
      </div>
    </section>
  </>;
}