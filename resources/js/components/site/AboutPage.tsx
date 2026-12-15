import { ArrowRight, ArrowUpRight, BookOpen, Compass, TrendingUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Markdown } from "./Markdown";
import { type AboutContent } from "@/lib/about-page";
import founderImage from "@/assets/hero-founder-laptop.webp";

export function AboutPage({ title, body, content: c }: { title: string; body: string; content: AboutContent }) {
  const values = [
    { icon: BookOpen, title: c.value1_title, text: c.value1_text },
    { icon: TrendingUp, title: c.value2_title, text: c.value2_text },
    { icon: Compass, title: c.value3_title, text: c.value3_text },
  ].filter((item) => item.title || item.text);
  return <>
    <section className="relative isolate overflow-hidden border-b border-border bg-stage">
      <div className="relative mx-auto max-w-6xl px-5 sm:px-6">
        <div className="relative z-20 pb-6 pt-12 sm:pt-16 md:max-w-[58%] md:py-24 lg:py-28">
          {c.eyebrow && <p className="flex items-center gap-3 text-xs font-semibold uppercase tracking-widest text-primary"><span className="h-px w-8 bg-primary" />{c.eyebrow}</p>}
          <h1 className="mt-6 max-w-xl break-words text-4xl font-extrabold leading-[1.15] sm:text-5xl lg:text-6xl">{title}</h1>
          {c.intro && <p className="mt-6 max-w-md whitespace-pre-line break-words text-lg leading-relaxed text-muted-foreground">{c.intro}</p>}
          {c.cta_label && c.cta_url && <Button asChild size="lg" className="mt-8 h-auto min-h-12 max-w-full whitespace-normal py-3"><a href={c.cta_url}>{c.cta_label}<ArrowUpRight /></a></Button>}
        </div>
        <div className="relative mx-auto h-80 max-w-md md:absolute md:inset-y-0 md:right-4 md:h-auto md:w-[45%] md:max-w-none">
          <div aria-hidden className="hero-visual absolute inset-0 -z-10" />
          <img src={c.image_url || founderImage} alt={c.image_alt} width={611} height={778} fetchPriority="high" className="h-full w-full object-contain object-bottom" />
        </div>
      </div>
      {(c.founder_name || c.founder_caption) && <div className="relative z-20 border-t border-border bg-background/90">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-5 py-5 sm:px-6">
          <p className="min-w-0 break-words font-semibold">{c.founder_name}</p>
          <p className="min-w-0 break-words text-sm text-muted-foreground">{c.founder_caption}</p>
        </div>
      </div>}
    </section>
    {(c.story_title || body) && <section className="bg-background">
      <div className="mx-auto grid max-w-6xl gap-8 px-5 py-14 sm:px-6 md:grid-cols-2 md:gap-16 lg:py-20">
        <div className="min-w-0">
          {c.story_eyebrow && <p className="text-xs font-semibold uppercase tracking-widest text-primary">{c.story_eyebrow}</p>}
          {c.story_title && <h2 className="mt-5 max-w-md whitespace-pre-line break-words text-3xl font-bold leading-tight sm:text-4xl">{c.story_title}</h2>}
        </div>
        {body && <div className="min-w-0 border-l-2 border-primary/60 pl-6 text-muted-foreground [&_.md-content]:text-muted-foreground [&_.md-content_h2]:mt-0 [&_.md-content_h2]:text-foreground"><Markdown>{body}</Markdown></div>}
      </div>
    </section>}
    {(values.length > 0 || c.values_title) && <section className="relative isolate overflow-hidden border-y border-border bg-section">
      <div className="mx-auto max-w-6xl px-5 py-14 sm:px-6 lg:py-20">
        <div className="max-w-2xl">
          {c.values_eyebrow && <p className="text-xs font-semibold uppercase tracking-widest text-primary">{c.values_eyebrow}</p>}
          {c.values_title && <h2 className="mt-5 break-words text-3xl font-bold leading-tight sm:text-4xl">{c.values_title}</h2>}
        </div>
        <div className="mt-10 grid gap-8 md:grid-cols-3 md:gap-10">
          {values.map(({ icon: Icon, title: itemTitle, text }, index) => <article key={index} className="min-w-0 border-t border-border pt-6">
            <div className="flex items-center justify-between"><span aria-hidden className="text-3xl font-light text-muted-foreground/60">0{index + 1}</span><Icon aria-hidden className="h-6 w-6 text-primary" /></div>
            {itemTitle && <h3 className="mt-6 break-words text-xl font-semibold">{itemTitle}</h3>}
            {text && <p className="mt-3 whitespace-pre-line break-words text-sm leading-relaxed text-muted-foreground">{text}</p>}
          </article>)}
        </div>
      </div>
    </section>}
    {(c.cta_title || c.cta_text) && <section className="bg-background">
      <div className="mx-auto max-w-6xl px-5 py-16 sm:px-6 lg:py-24">
        <div className="grid gap-8 border-l-2 border-primary pl-6 sm:pl-10 lg:grid-cols-[1fr_auto] lg:items-end lg:gap-12">
          <div className="min-w-0 max-w-2xl">
            {c.cta_eyebrow && <p className="text-xs font-semibold uppercase tracking-widest text-primary">{c.cta_eyebrow}</p>}
            {c.cta_title && <h2 className="mt-5 break-words text-3xl font-bold leading-tight sm:text-4xl lg:text-5xl">{c.cta_title}</h2>}
            {c.cta_text && <p className="mt-5 max-w-xl whitespace-pre-line break-words leading-relaxed text-muted-foreground">{c.cta_text}</p>}
          </div>
          <div className="flex min-w-0 flex-wrap gap-3 lg:max-w-72">
            {c.cta_label && c.cta_url && <Button asChild className="h-auto min-h-12 max-w-full whitespace-normal py-3"><a href={c.cta_url}>{c.cta_label}<ArrowRight /></a></Button>}
            {c.cta2_label && c.cta2_url && <Button asChild variant="outline" className="h-auto min-h-12 max-w-full whitespace-normal py-3"><a href={c.cta2_url}>{c.cta2_label}<ArrowUpRight /></a></Button>}
          </div>
        </div>
      </div>
    </section>}
  </>;
}